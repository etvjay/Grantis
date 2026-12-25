#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env,
};

pub const SECONDS_PER_DAY: u64 = 86_400;
pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutRule {
    pub merchant: Address,
    pub token: Address,
    pub recipient: Address,
    pub amount_per_order: i128,
    pub daily_cap: i128,
    pub expires_at: u64,
    pub revoked: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Paused,
    Rule(BytesN<32>),
    DailySpent(BytesN<32>, u64),
    Executed(BytesN<32>, BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum PolicyError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Paused = 3,
    RuleAlreadyExists = 4,
    RuleNotFound = 5,
    RuleRevoked = 6,
    RuleExpired = 7,
    InvalidAmount = 8,
    InvalidDailyCap = 9,
    AmountMismatch = 10,
    DailyCapExceeded = 11,
    AlreadyExecuted = 12,
    InvalidExpiry = 13,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RuleCreated {
    #[topic]
    pub rule_id: BytesN<32>,
    pub recipient: Address,
    pub amount_per_order: i128,
    pub daily_cap: i128,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RuleRevoked {
    #[topic]
    pub rule_id: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutEnforced {
    #[topic]
    pub rule_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub amount: i128,
    pub day_bucket: u64,
    pub spent_today: i128,
    pub transferred: bool,
}

fn require_admin(env: &Env) -> Result<Address, PolicyError> {
    let admin: Address = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(PolicyError::NotInitialized)?;
    admin.require_auth();
    Ok(admin)
}

fn enforce_and_record(
    env: &Env,
    rule_id: &BytesN<32>,
    order_key: &BytesN<32>,
    amount: i128,
    transferred: bool,
) -> Result<(PayoutRule, i128), PolicyError> {
    if env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false)
    {
        return Err(PolicyError::Paused);
    }

    let rule_key = DataKey::Rule(rule_id.clone());
    let rule: PayoutRule = env
        .storage()
        .persistent()
        .get(&rule_key)
        .ok_or(PolicyError::RuleNotFound)?;

    if rule.revoked {
        return Err(PolicyError::RuleRevoked);
    }

    let now = env.ledger().timestamp();
    if now > rule.expires_at {
        return Err(PolicyError::RuleExpired);
    }

    if amount != rule.amount_per_order {
        return Err(PolicyError::AmountMismatch);
    }

    let exec_key = DataKey::Executed(rule_id.clone(), order_key.clone());
    if env.storage().persistent().has(&exec_key) {
        return Err(PolicyError::AlreadyExecuted);
    }

    let day_bucket = now / SECONDS_PER_DAY;
    let spent_key = DataKey::DailySpent(rule_id.clone(), day_bucket);
    let spent: i128 = env.storage().persistent().get(&spent_key).unwrap_or(0);

    let new_spent = spent
        .checked_add(amount)
        .ok_or(PolicyError::DailyCapExceeded)?;
    if new_spent > rule.daily_cap {
        return Err(PolicyError::DailyCapExceeded);
    }

    env.storage().persistent().set(&exec_key, &true);
    env.storage().persistent().set(&spent_key, &new_spent);
    env.storage()
        .persistent()
        .extend_ttl(&exec_key, TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage()
        .persistent()
        .extend_ttl(&spent_key, TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage()
        .persistent()
        .extend_ttl(&rule_key, TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

    PayoutEnforced {
        rule_id: rule_id.clone(),
        order_key: order_key.clone(),
        amount,
        day_bucket,
        spent_today: new_spent,
        transferred,
    }
    .publish(env);

    Ok((rule, new_spent))
}

#[contract]
pub struct GrantisPayoutPolicy;

#[contractimpl]
impl GrantisPayoutPolicy {
    pub fn initialize(env: Env, admin: Address) -> Result<(), PolicyError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(PolicyError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn set_paused(env: Env, paused: bool) -> Result<(), PolicyError> {
        require_admin(&env)?;
        env.storage().instance().set(&DataKey::Paused, &paused);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn is_paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
    }

    pub fn create_rule(
        env: Env,
        rule_id: BytesN<32>,
        merchant: Address,
        token: Address,
        recipient: Address,
        amount_per_order: i128,
        daily_cap: i128,
        expires_at: u64,
    ) -> Result<(), PolicyError> {
        require_admin(&env)?;

        if amount_per_order <= 0 {
            return Err(PolicyError::InvalidAmount);
        }
        if daily_cap < amount_per_order {
            return Err(PolicyError::InvalidDailyCap);
        }
        if expires_at <= env.ledger().timestamp() {
            return Err(PolicyError::InvalidExpiry);
        }

        let key = DataKey::Rule(rule_id.clone());
        if env.storage().persistent().has(&key) {
            return Err(PolicyError::RuleAlreadyExists);
        }

        let rule = PayoutRule {
            merchant,
            token,
            recipient: recipient.clone(),
            amount_per_order,
            daily_cap,
            expires_at,
            revoked: false,
        };
        env.storage().persistent().set(&key, &rule);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        RuleCreated {
            rule_id,
            recipient,
            amount_per_order,
            daily_cap,
            expires_at,
        }
        .publish(&env);

        Ok(())
    }

    pub fn revoke_rule(env: Env, rule_id: BytesN<32>) -> Result<(), PolicyError> {
        require_admin(&env)?;

        let key = DataKey::Rule(rule_id.clone());
        let mut rule: PayoutRule = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(PolicyError::RuleNotFound)?;
        rule.revoked = true;
        env.storage().persistent().set(&key, &rule);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        RuleRevoked { rule_id }.publish(&env);
        Ok(())
    }

    /// Enforce rule invariants on-chain and record the execution without moving vault custody.
    pub fn reserve_payout(
        env: Env,
        rule_id: BytesN<32>,
        order_key: BytesN<32>,
        amount: i128,
    ) -> Result<i128, PolicyError> {
        require_admin(&env)?;
        let (_rule, new_spent) = enforce_and_record(&env, &rule_id, &order_key, amount, false)?;
        Ok(new_spent)
    }

    /// Enforce rule invariants on-chain AND transfer `amount` of `rule.token`
    /// from this contract's balance to `rule.recipient`.
    pub fn execute_payout(
        env: Env,
        rule_id: BytesN<32>,
        order_key: BytesN<32>,
        amount: i128,
    ) -> Result<i128, PolicyError> {
        require_admin(&env)?;
        let (rule, new_spent) = enforce_and_record(&env, &rule_id, &order_key, amount, true)?;
        let token_client = token::Client::new(&env, &rule.token);
        token_client.transfer(&env.current_contract_address(), &rule.recipient, &amount);
        Ok(new_spent)
    }

    pub fn get_rule(env: Env, rule_id: BytesN<32>) -> Option<PayoutRule> {
        env.storage().persistent().get(&DataKey::Rule(rule_id))
    }

    pub fn get_daily_spent(env: Env, rule_id: BytesN<32>, day_bucket: u64) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::DailySpent(rule_id, day_bucket))
            .unwrap_or(0)
    }

    pub fn is_executed(env: Env, rule_id: BytesN<32>, order_key: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Executed(rule_id, order_key))
    }

    pub fn extend_ttl(env: Env, threshold: u32, extend_to: u32) {
        env.storage().instance().extend_ttl(threshold, extend_to);
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, Ledger as _},
        token::{Client as TokenClient, StellarAssetClient},
        Env,
    };

    fn setup() -> (Env, GrantisPayoutPolicyClient<'static>, Address, Address, Address, Address) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|li| {
            li.timestamp = 1_798_000_000;
        });

        let admin = Address::generate(&env);
        let merchant = Address::generate(&env);
        let recipient = Address::generate(&env);
        let sac_admin = Address::generate(&env);
        let token_addr = env
            .register_stellar_asset_contract_v2(sac_admin)
            .address();

        let contract_id = env.register(GrantisPayoutPolicy, ());
        let client = GrantisPayoutPolicyClient::new(&env, &contract_id);
        client.initialize(&admin);

        // Fund vault with 100 USDC (7 decimals)
        StellarAssetClient::new(&env, &token_addr).mint(&contract_id, &1_000_000_000);

        (env, client, admin, merchant, recipient, token_addr)
    }

    #[test]
    fn enforces_ten_payouts_and_blocks_eleventh_on_chain() {
        let (env, client, _admin, merchant, recipient, token_addr) = setup();
        let rule_id = BytesN::from_array(&env, &[1u8; 32]);
        let per_order: i128 = 30_000_000; // 3 USDC
        let daily_cap: i128 = 300_000_000; // 30 USDC
        let expires_at = env.ledger().timestamp() + 7 * SECONDS_PER_DAY;

        client.create_rule(
            &rule_id,
            &merchant,
            &token_addr,
            &recipient,
            &per_order,
            &daily_cap,
            &expires_at,
        );

        for i in 1u8..=10 {
            let mut key = [0u8; 32];
            key[31] = i;
            let spent = client.execute_payout(&rule_id, &BytesN::from_array(&env, &key), &per_order);
            assert_eq!(spent, per_order * (i as i128));
        }

        // Exact 30 USDC transferred to recipient on-chain
        assert_eq!(TokenClient::new(&env, &token_addr).balance(&recipient), 300_000_000);

        // 11th sale MUST revert DailyCapExceeded (#11)
        let key11 = BytesN::from_array(&env, &[11u8; 32]);
        let err11 = client.try_execute_payout(&rule_id, &key11, &per_order);
        assert_eq!(err11, Err(Ok(PolicyError::DailyCapExceeded)));

        // Duplicate order #10 MUST revert AlreadyExecuted (#12)
        let mut key10 = [0u8; 32];
        key10[31] = 10;
        let dup = client.try_execute_payout(&rule_id, &BytesN::from_array(&env, &key10), &per_order);
        assert_eq!(dup, Err(Ok(PolicyError::AlreadyExecuted)));

        // Next day resets bucket -> sale #11 succeeds on day + 1
        env.ledger().with_mut(|li| {
            li.timestamp += SECONDS_PER_DAY;
        });
        let spent_day2 = client.execute_payout(&rule_id, &key11, &per_order);
        assert_eq!(spent_day2, per_order);
    }

    #[test]
    fn enforces_amount_mismatch_revoke_expiry_and_pause() {
        let (env, client, _admin, merchant, recipient, token_addr) = setup();
        let rule_id = BytesN::from_array(&env, &[2u8; 32]);
        let per_order: i128 = 30_000_000;
        let expires_at = env.ledger().timestamp() + SECONDS_PER_DAY;

        client.create_rule(
            &rule_id,
            &merchant,
            &token_addr,
            &recipient,
            &per_order,
            &300_000_000,
            &expires_at,
        );

        let k1 = BytesN::from_array(&env, &[0x11u8; 32]);
        assert_eq!(
            client.try_reserve_payout(&rule_id, &k1, &40_000_000),
            Err(Ok(PolicyError::AmountMismatch))
        );

        client.set_paused(&true);
        assert_eq!(
            client.try_reserve_payout(&rule_id, &k1, &per_order),
            Err(Ok(PolicyError::Paused))
        );
        client.set_paused(&false);

        client.revoke_rule(&rule_id);
        assert_eq!(
            client.try_reserve_payout(&rule_id, &k1, &per_order),
            Err(Ok(PolicyError::RuleRevoked))
        );

        // Fresh rule tested for expiry
        let rule2 = BytesN::from_array(&env, &[3u8; 32]);
        client.create_rule(
            &rule2,
            &merchant,
            &token_addr,
            &recipient,
            &per_order,
            &300_000_000,
            &expires_at,
        );
        env.ledger().with_mut(|li| {
            li.timestamp = expires_at + 1;
        });
        assert_eq!(
            client.try_reserve_payout(&rule2, &k1, &per_order),
            Err(Ok(PolicyError::RuleExpired))
        );
    }
}
