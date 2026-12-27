#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Bytes, BytesN,
    Env, String,
};
use stellar_axelar_gas_service::AxelarGasServiceClient;
use stellar_axelar_gateway::AxelarGatewayMessagingClient;
use stellar_axelar_std::types::Token;

pub const GRANT_PAYLOAD_VERSION: u32 = 1;
pub const PASS_DURATION_30_DAYS_SECONDS: u64 = 2_592_000;
pub const GRANT_PAYLOAD_LEN: u32 = 192;
pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RouterConfig {
    pub operator: Address,
    pub gateway: Address,
    pub gas_service: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DestinationConfig {
    pub destination_pass: String,
    pub route_hash: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderDispatchRecord {
    pub destination_chain: String,
    pub settlement_ref: BytesN<32>,
    pub beneficiary: BytesN<20>,
    pub duration_seconds: u64,
    pub payload_hash: BytesN<32>,
    pub dispatched_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StellarOrderGrant {
    pub beneficiary: Address,
    pub settlement_ref: BytesN<32>,
    pub duration_seconds: u64,
    pub granted_at: u64,
    pub expires_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PassStatus {
    pub active: bool,
    pub expires_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Config,
    Paused,
    Destination(String),
    Dispatched(BytesN<32>),
    StellarGrant(BytesN<32>),
    StellarPassExpiry(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum MultiRouterError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidDuration = 3,
    InvalidGasAmount = 4,
    OrderAlreadyFulfilled = 5,
    InvalidBeneficiary = 6,
    InvalidPayloadLength = 7,
    Paused = 8,
    UnknownDestination = 9,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GrantDispatched {
    #[topic]
    pub order_key: BytesN<32>,
    pub destination_chain: String,
    pub settlement_ref: BytesN<32>,
    pub payload_hash: BytesN<32>,
    pub duration_seconds: u64,
    pub gas_amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StellarPassGranted {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub beneficiary: Address,
    pub settlement_ref: BytesN<32>,
    pub granted_at: u64,
    pub expires_at: u64,
}

/// Exact 192-byte Solidity ABI tuple shared with PaidGrantedPass.sol:
/// abi.encode(uint32 version, bytes32 routeHash, bytes32 orderKey, bytes32 settlementRef, address beneficiary, uint64 durationSeconds)
pub fn encode_grant_payload(
    env: &Env,
    version: u32,
    route_hash: &BytesN<32>,
    order_key: &BytesN<32>,
    settlement_ref: &BytesN<32>,
    beneficiary: &BytesN<20>,
    duration_seconds: u64,
) -> Bytes {
    let mut out = Bytes::new(env);

    let mut slot0 = [0u8; 32];
    slot0[28..32].copy_from_slice(&version.to_be_bytes());
    out.append(&Bytes::from_slice(env, &slot0));

    out.append(&Bytes::from_slice(env, &route_hash.to_array()));
    out.append(&Bytes::from_slice(env, &order_key.to_array()));
    out.append(&Bytes::from_slice(env, &settlement_ref.to_array()));

    let mut slot4 = [0u8; 32];
    slot4[12..32].copy_from_slice(&beneficiary.to_array());
    out.append(&Bytes::from_slice(env, &slot4));

    let mut slot5 = [0u8; 32];
    slot5[24..32].copy_from_slice(&duration_seconds.to_be_bytes());
    out.append(&Bytes::from_slice(env, &slot5));

    out
}

fn is_zero_address(addr: &BytesN<20>) -> bool {
    addr.to_array().iter().all(|&b| b == 0)
}

#[contract]
pub struct GrantisMultiChainRouter;

#[contractimpl]
impl GrantisMultiChainRouter {
    pub fn initialize(env: Env, config: RouterConfig) -> Result<(), MultiRouterError> {
        if env.storage().instance().has(&DataKey::Config) {
            return Err(MultiRouterError::AlreadyInitialized);
        }
        config.operator.require_auth();
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn get_config(env: Env) -> Result<RouterConfig, MultiRouterError> {
        env.storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(MultiRouterError::NotInitialized)
    }

    pub fn set_paused(env: Env, paused: bool) -> Result<(), MultiRouterError> {
        let config = Self::get_config(env.clone())?;
        config.operator.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
        Ok(())
    }

    pub fn is_paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
    }

    /// Register or update an EVM destination chain ("Avalanche", "base-sepolia", "ethereum-sepolia").
    pub fn set_destination(
        env: Env,
        destination_chain: String,
        destination_pass: String,
        route_hash: BytesN<32>,
    ) -> Result<(), MultiRouterError> {
        let config = Self::get_config(env.clone())?;
        config.operator.require_auth();
        if destination_chain.is_empty() || destination_pass.is_empty() {
            return Err(MultiRouterError::UnknownDestination);
        }
        let key = DataKey::Destination(destination_chain);
        let value = DestinationConfig {
            destination_pass,
            route_hash,
        };
        env.storage().persistent().set(&key, &value);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn get_destination(env: Env, destination_chain: String) -> Option<DestinationConfig> {
        env.storage()
            .persistent()
            .get(&DataKey::Destination(destination_chain))
    }

    pub fn get_dispatched(env: Env, order_key: BytesN<32>) -> Option<OrderDispatchRecord> {
        env.storage()
            .persistent()
            .get(&DataKey::Dispatched(order_key))
    }

    pub fn get_stellar_grant(env: Env, order_key: BytesN<32>) -> Option<StellarOrderGrant> {
        env.storage()
            .persistent()
            .get(&DataKey::StellarGrant(order_key))
    }

    pub fn get_pass(env: Env, wallet: Address) -> PassStatus {
        let expires_at = env
            .storage()
            .persistent()
            .get(&DataKey::StellarPassExpiry(wallet))
            .unwrap_or(0u64);
        let now = env.ledger().timestamp();
        PassStatus {
            active: expires_at > now,
            expires_at,
        }
    }

    /// Dispatch a 30-day pass via Axelar GMP to the exact EVM chain the buyer paid from.
    #[allow(clippy::too_many_arguments)]
    pub fn approve_and_dispatch_to(
        env: Env,
        destination_chain: String,
        order_key: BytesN<32>,
        settlement_ref: BytesN<32>,
        beneficiary: BytesN<20>,
        duration_seconds: u64,
        gas_token: Address,
        gas_amount: i128,
        refund_address: Address,
    ) -> Result<BytesN<32>, MultiRouterError> {
        if Self::is_paused(env.clone()) {
            return Err(MultiRouterError::Paused);
        }
        let config = Self::get_config(env.clone())?;
        config.operator.require_auth();

        let dest = Self::get_destination(env.clone(), destination_chain.clone())
            .ok_or(MultiRouterError::UnknownDestination)?;

        if is_zero_address(&beneficiary) {
            return Err(MultiRouterError::InvalidBeneficiary);
        }
        if duration_seconds != PASS_DURATION_30_DAYS_SECONDS {
            return Err(MultiRouterError::InvalidDuration);
        }
        if gas_amount <= 0 {
            return Err(MultiRouterError::InvalidGasAmount);
        }

        let dispatch_key = DataKey::Dispatched(order_key.clone());
        let stellar_key = DataKey::StellarGrant(order_key.clone());
        if env.storage().persistent().has(&dispatch_key)
            || env.storage().persistent().has(&stellar_key)
        {
            return Err(MultiRouterError::OrderAlreadyFulfilled);
        }

        let payload = encode_grant_payload(
            &env,
            GRANT_PAYLOAD_VERSION,
            &dest.route_hash,
            &order_key,
            &settlement_ref,
            &beneficiary,
            duration_seconds,
        );
        if payload.len() != GRANT_PAYLOAD_LEN {
            return Err(MultiRouterError::InvalidPayloadLength);
        }

        let payload_hash: BytesN<32> = env.crypto().keccak256(&payload).into();
        let caller = env.current_contract_address();

        let gas_client = AxelarGasServiceClient::new(&env, &config.gas_service);
        let token = Token {
            address: gas_token,
            amount: gas_amount,
        };
        gas_client.pay_gas(
            &caller,
            &destination_chain,
            &dest.destination_pass,
            &payload,
            &refund_address,
            &token,
            &Bytes::new(&env),
        );

        let gateway_client = AxelarGatewayMessagingClient::new(&env, &config.gateway);
        gateway_client.call_contract(
            &caller,
            &destination_chain,
            &dest.destination_pass,
            &payload,
        );

        let record = OrderDispatchRecord {
            destination_chain: destination_chain.clone(),
            settlement_ref: settlement_ref.clone(),
            beneficiary,
            duration_seconds,
            payload_hash: payload_hash.clone(),
            dispatched_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&dispatch_key, &record);
        env.storage()
            .persistent()
            .extend_ttl(&dispatch_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        GrantDispatched {
            order_key,
            destination_chain,
            settlement_ref,
            payload_hash: payload_hash.clone(),
            duration_seconds,
            gas_amount,
        }
        .publish(&env);

        Ok(payload_hash)
    }

    /// Grant a native 30-day pass directly on Stellar Testnet (no Axelar hop needed).
    pub fn approve_and_grant_stellar(
        env: Env,
        order_key: BytesN<32>,
        settlement_ref: BytesN<32>,
        beneficiary: Address,
        duration_seconds: u64,
    ) -> Result<u64, MultiRouterError> {
        if Self::is_paused(env.clone()) {
            return Err(MultiRouterError::Paused);
        }
        let config = Self::get_config(env.clone())?;
        config.operator.require_auth();

        if duration_seconds != PASS_DURATION_30_DAYS_SECONDS {
            return Err(MultiRouterError::InvalidDuration);
        }

        let dispatch_key = DataKey::Dispatched(order_key.clone());
        let stellar_key = DataKey::StellarGrant(order_key.clone());
        if env.storage().persistent().has(&dispatch_key)
            || env.storage().persistent().has(&stellar_key)
        {
            return Err(MultiRouterError::OrderAlreadyFulfilled);
        }

        let now = env.ledger().timestamp();
        let expiry_key = DataKey::StellarPassExpiry(beneficiary.clone());
        let current_expiry = env
            .storage()
            .persistent()
            .get(&expiry_key)
            .unwrap_or(0u64);
        let start_from = if current_expiry > now {
            current_expiry
        } else {
            now
        };
        let new_expiry = start_from + duration_seconds;

        let grant = StellarOrderGrant {
            beneficiary: beneficiary.clone(),
            settlement_ref: settlement_ref.clone(),
            duration_seconds,
            granted_at: now,
            expires_at: new_expiry,
        };
        env.storage().persistent().set(&stellar_key, &grant);
        env.storage()
            .persistent()
            .extend_ttl(&stellar_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        env.storage().persistent().set(&expiry_key, &new_expiry);
        env.storage()
            .persistent()
            .extend_ttl(&expiry_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        StellarPassGranted {
            order_key,
            beneficiary,
            settlement_ref,
            granted_at: now,
            expires_at: new_expiry,
        }
        .publish(&env);

        Ok(new_expiry)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger};

    #[test]
    fn registers_multiple_destinations_and_grants_stellar_pass_once() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_700_000_000);

        let contract_id = env.register(GrantisMultiChainRouter, ());
        let client = GrantisMultiChainRouterClient::new(&env, &contract_id);

        let operator = Address::generate(&env);
        let gateway = Address::generate(&env);
        let gas_service = Address::generate(&env);
        let student = Address::generate(&env);

        client.initialize(&RouterConfig {
            operator: operator.clone(),
            gateway,
            gas_service,
        });

        let base = String::from_str(&env, "base-sepolia");
        let eth = String::from_str(&env, "ethereum-sepolia");
        let avax = String::from_str(&env, "Avalanche");

        client.set_destination(
            &base,
            &String::from_str(&env, "0x1111111111111111111111111111111111111111"),
            &BytesN::from_array(&env, &[1u8; 32]),
        );
        client.set_destination(
            &eth,
            &String::from_str(&env, "0x2222222222222222222222222222222222222222"),
            &BytesN::from_array(&env, &[2u8; 32]),
        );
        client.set_destination(
            &avax,
            &String::from_str(&env, "0x3333333333333333333333333333333333333333"),
            &BytesN::from_array(&env, &[3u8; 32]),
        );

        assert!(client.get_destination(&base).is_some());
        assert!(client.get_destination(&eth).is_some());
        assert!(client.get_destination(&avax).is_some());

        let order_key = BytesN::from_array(&env, &[9u8; 32]);
        let settlement_ref = BytesN::from_array(&env, &[8u8; 32]);

        let expires_at = client.approve_and_grant_stellar(
            &order_key,
            &settlement_ref,
            &student,
            &PASS_DURATION_30_DAYS_SECONDS,
        );
        assert_eq!(expires_at, 1_700_000_000 + PASS_DURATION_30_DAYS_SECONDS);
        let status = client.get_pass(&student);
        assert!(status.active);
        assert_eq!(status.expires_at, expires_at);

        // Duplicate order key must fail
        let dup = client.try_approve_and_grant_stellar(
            &order_key,
            &settlement_ref,
            &student,
            &PASS_DURATION_30_DAYS_SECONDS,
        );
        assert_eq!(dup, Err(Ok(MultiRouterError::OrderAlreadyFulfilled)));

        // Second distinct order extends by another 30 days
        let order_key_2 = BytesN::from_array(&env, &[10u8; 32]);
        let expires_at_2 = client.approve_and_grant_stellar(
            &order_key_2,
            &settlement_ref,
            &student,
            &PASS_DURATION_30_DAYS_SECONDS,
        );
        assert_eq!(expires_at_2, expires_at + PASS_DURATION_30_DAYS_SECONDS);
    }

    #[test]
    fn rejects_unknown_destination_on_dispatch() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register(GrantisMultiChainRouter, ());
        let client = GrantisMultiChainRouterClient::new(&env, &contract_id);

        client.initialize(&RouterConfig {
            operator: Address::generate(&env),
            gateway: Address::generate(&env),
            gas_service: Address::generate(&env),
        });

        let res = client.try_approve_and_dispatch_to(
            &String::from_str(&env, "unknown-chain"),
            &BytesN::from_array(&env, &[1u8; 32]),
            &BytesN::from_array(&env, &[2u8; 32]),
            &BytesN::from_array(&env, &[3u8; 20]),
            &PASS_DURATION_30_DAYS_SECONDS,
            &Address::generate(&env),
            &1_000_000,
            &Address::generate(&env),
        );
        assert_eq!(res, Err(Ok(MultiRouterError::UnknownDestination)));
    }
}
