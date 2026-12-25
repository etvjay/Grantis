#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Env, String,
};

pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;
pub const MAX_HANDLE_LEN: u32 = 32;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HandleRecord {
    pub owner: Address,
    pub payout_account: Address,
    pub router_contract: String,
    pub pass_contract: String,
    pub updated_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Handle(String),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RegistryError {
    InvalidHandle = 1,
    HandleAlreadyTaken = 2,
    HandleNotFound = 3,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HandleClaimed {
    #[topic]
    pub handle: String,
    pub owner: Address,
    pub payout_account: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HandleUpdated {
    #[topic]
    pub handle: String,
    pub owner: Address,
    pub payout_account: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HandleTransferred {
    #[topic]
    pub handle: String,
    pub previous_owner: Address,
    pub new_owner: Address,
}

fn validate_handle(handle: &String) -> Result<(), RegistryError> {
    let len = handle.len();
    if len == 0 || len > MAX_HANDLE_LEN {
        return Err(RegistryError::InvalidHandle);
    }
    Ok(())
}

#[contract]
pub struct GrantisHandleRegistry;

#[contractimpl]
impl GrantisHandleRegistry {
    /// Permissionless self-serve claim: anyone may claim an unused handle by proving
    /// control of `owner` via native Stellar auth (`owner.require_auth()`).
    pub fn claim_handle(
        env: Env,
        handle: String,
        owner: Address,
        payout_account: Address,
        router_contract: String,
        pass_contract: String,
    ) -> Result<(), RegistryError> {
        validate_handle(&handle)?;
        owner.require_auth();

        let key = DataKey::Handle(handle.clone());
        if env.storage().persistent().has(&key) {
            return Err(RegistryError::HandleAlreadyTaken);
        }

        let record = HandleRecord {
            owner: owner.clone(),
            payout_account: payout_account.clone(),
            router_contract,
            pass_contract,
            updated_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&key, &record);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        HandleClaimed {
            handle,
            owner,
            payout_account,
        }
        .publish(&env);
        Ok(())
    }

    pub fn update_handle(
        env: Env,
        handle: String,
        payout_account: Address,
        router_contract: String,
        pass_contract: String,
    ) -> Result<(), RegistryError> {
        let key = DataKey::Handle(handle.clone());
        let mut record: HandleRecord = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(RegistryError::HandleNotFound)?;
        record.owner.require_auth();

        record.payout_account = payout_account.clone();
        record.router_contract = router_contract;
        record.pass_contract = pass_contract;
        record.updated_at = env.ledger().timestamp();

        env.storage().persistent().set(&key, &record);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        HandleUpdated {
            handle,
            owner: record.owner,
            payout_account,
        }
        .publish(&env);
        Ok(())
    }

    /// Two-party ownership transfer: requires auth from BOTH current owner and new owner.
    pub fn transfer_handle(
        env: Env,
        handle: String,
        new_owner: Address,
    ) -> Result<(), RegistryError> {
        let key = DataKey::Handle(handle.clone());
        let mut record: HandleRecord = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(RegistryError::HandleNotFound)?;
        let previous_owner = record.owner.clone();
        previous_owner.require_auth();
        new_owner.require_auth();

        record.owner = new_owner.clone();
        record.updated_at = env.ledger().timestamp();

        env.storage().persistent().set(&key, &record);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        HandleTransferred {
            handle,
            previous_owner,
            new_owner,
        }
        .publish(&env);
        Ok(())
    }

    pub fn resolve_handle(env: Env, handle: String) -> Option<HandleRecord> {
        env.storage().persistent().get(&DataKey::Handle(handle))
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env, String};

    #[test]
    fn claim_blocks_squatting_and_supports_update_and_transfer() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(GrantisHandleRegistry, ());
        let client = GrantisHandleRegistryClient::new(&env, &contract_id);

        let owner1 = Address::generate(&env);
        let owner2 = Address::generate(&env);
        let handle = String::from_str(&env, "pottery");
        let router = String::from_str(&env, "CBBAYNYDAJAYON2YV5DYBV7MEEUPU5WTPZWMY2GKWUZZN4YCUSBS4TZD");
        let pass = String::from_str(&env, "0x580347826406e936213645e79E71434EF7C0593e");

        // Empty handle rejected
        assert_eq!(
            client.try_claim_handle(&String::from_str(&env, ""), &owner1, &owner1, &router, &pass),
            Err(Ok(RegistryError::InvalidHandle))
        );

        // Self-serve claim succeeds
        client.claim_handle(&handle, &owner1, &owner1, &router, &pass);
        let rec = client.resolve_handle(&handle).unwrap();
        assert_eq!(rec.owner, owner1);
        assert_eq!(rec.payout_account, owner1);

        // Duplicate / squatting claim rejected
        assert_eq!(
            client.try_claim_handle(&handle, &owner2, &owner2, &router, &pass),
            Err(Ok(RegistryError::HandleAlreadyTaken))
        );

        // Update payout account
        client.update_handle(&handle, &owner2, &router, &pass);
        assert_eq!(client.resolve_handle(&handle).unwrap().payout_account, owner2);

        // Transfer ownership
        client.transfer_handle(&handle, &owner2);
        assert_eq!(client.resolve_handle(&handle).unwrap().owner, owner2);
    }
}
