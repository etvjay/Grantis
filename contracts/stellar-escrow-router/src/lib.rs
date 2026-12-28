#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env,
};

pub const PASS_DURATION_30_DAYS_SECONDS: u64 = 2_592_000;
pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum EscrowStatus {
    Escrowed = 0,
    Approved = 1,
    Refunded = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EscrowOrder {
    pub token: Address,
    pub payer: Address,
    pub refund_address: Address,
    pub beneficiary: Address,
    pub studio: Address,
    pub instructor: Address,
    pub amount: i128,
    pub instructor_share: i128,
    pub opened_at: u64,
    pub approval_deadline: u64,
    pub resolved_at: u64,
    pub status: EscrowStatus,
    pub settlement_ref: BytesN<32>,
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
    Operator,
    TotalEscrowed(Address),
    Order(BytesN<32>),
    PassExpiry(Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum EscrowRouterError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    OrderNotFound = 3,
    OrderAlreadyExists = 4,
    InvalidAmount = 5,
    InvalidSplit = 6,
    OrderNotEscrowed = 7,
    BeforeDeadline = 8,
    PastDeadline = 9,
    InvalidDeadline = 10,
    InvalidDuration = 11,
    ArithmeticOverflow = 12,
    Unauthorized = 13,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderEscrowed {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub studio: Address,
    pub refund_address: Address,
    pub beneficiary: Address,
    pub amount: i128,
    pub instructor_share: i128,
    pub approval_deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderApproved {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub beneficiary: Address,
    pub studio_payout: i128,
    pub instructor_payout: i128,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderRefunded {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub refund_address: Address,
    pub amount: i128,
    pub reason: u32, // 1 = declined by studio/operator, 2 = expired (permissionless)
}

fn read_operator(env: &Env) -> Result<Address, EscrowRouterError> {
    env.storage()
        .instance()
        .get(&DataKey::Operator)
        .ok_or(EscrowRouterError::NotInitialized)
}

fn add_escrowed(env: &Env, token: &Address, delta: i128) -> Result<(), EscrowRouterError> {
    let key = DataKey::TotalEscrowed(token.clone());
    let current: i128 = env.storage().persistent().get(&key).unwrap_or(0);
    let next = current
        .checked_add(delta)
        .ok_or(EscrowRouterError::ArithmeticOverflow)?;
    env.storage().persistent().set(&key, &next);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    Ok(())
}

fn sub_escrowed(env: &Env, token: &Address, delta: i128) -> Result<(), EscrowRouterError> {
    let key = DataKey::TotalEscrowed(token.clone());
    let current: i128 = env.storage().persistent().get(&key).unwrap_or(0);
    let next = current
        .checked_sub(delta)
        .ok_or(EscrowRouterError::ArithmeticOverflow)?;
    env.storage().persistent().set(&key, &next);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
    Ok(())
}

fn require_operator_or_studio(env: &Env, studio: &Address, caller: &Address) -> Result<(), EscrowRouterError> {
    let operator = read_operator(env)?;
    if caller != &operator && caller != studio {
        return Err(EscrowRouterError::Unauthorized);
    }
    caller.require_auth();
    Ok(())
}

#[contract]
pub struct GrantisEscrowRouter;

#[contractimpl]
impl GrantisEscrowRouter {
    /// Initialize with the protocol operator address.
    pub fn initialize(env: Env, operator: Address) -> Result<(), EscrowRouterError> {
        if env.storage().instance().has(&DataKey::Operator) {
            return Err(EscrowRouterError::AlreadyInitialized);
        }
        operator.require_auth();
        env.storage().instance().set(&DataKey::Operator, &operator);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn get_operator(env: Env) -> Result<Address, EscrowRouterError> {
        read_operator(&env)
    }

    pub fn get_total_escrowed(env: Env, token: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::TotalEscrowed(token))
            .unwrap_or(0)
    }

    pub fn get_order(env: Env, order_key: BytesN<32>) -> Option<EscrowOrder> {
        env.storage()
            .persistent()
            .get(&DataKey::Order(order_key))
    }

    pub fn get_pass(env: Env, wallet: Address) -> PassStatus {
        let expires_at = env
            .storage()
            .persistent()
            .get(&DataKey::PassExpiry(wallet))
            .unwrap_or(0u64);
        PassStatus {
            active: expires_at > env.ledger().timestamp(),
            expires_at,
        }
    }

    /// Lock exact `amount` in escrow for `order_key`.
    /// Funds remain locked until the studio approves before `approval_deadline`,
    /// declines, or anyone calls `refund_expired` after `approval_deadline`.
    #[allow(clippy::too_many_arguments)]
    pub fn open_order(
        env: Env,
        order_key: BytesN<32>,
        token: Address,
        payer: Address,
        refund_address: Address,
        beneficiary: Address,
        studio: Address,
        instructor: Address,
        amount: i128,
        instructor_share: i128,
        approval_deadline: u64,
        settlement_ref: BytesN<32>,
    ) -> Result<(), EscrowRouterError> {
        let _ = read_operator(&env)?;
        payer.require_auth();

        if amount <= 0 {
            return Err(EscrowRouterError::InvalidAmount);
        }
        if instructor_share < 0 || instructor_share > amount {
            return Err(EscrowRouterError::InvalidSplit);
        }
        let now = env.ledger().timestamp();
        if approval_deadline <= now {
            return Err(EscrowRouterError::InvalidDeadline);
        }

        let key = DataKey::Order(order_key.clone());
        if env.storage().persistent().has(&key) {
            return Err(EscrowRouterError::OrderAlreadyExists);
        }

        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&payer, &env.current_contract_address(), &amount);
        add_escrowed(&env, &token, amount)?;

        let order = EscrowOrder {
            token,
            payer,
            refund_address: refund_address.clone(),
            beneficiary: beneficiary.clone(),
            studio: studio.clone(),
            instructor,
            amount,
            instructor_share,
            opened_at: now,
            approval_deadline,
            resolved_at: 0,
            status: EscrowStatus::Escrowed,
            settlement_ref,
        };
        env.storage().persistent().set(&key, &order);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        OrderEscrowed {
            order_key,
            studio,
            refund_address,
            beneficiary,
            amount,
            instructor_share,
            approval_deadline,
        }
        .publish(&env);

        Ok(())
    }

    /// Atomic studio/operator approval before `approval_deadline`:
    /// 1. Pays `instructor_share` to `instructor` and `amount - instructor_share` to `studio`.
    /// 2. Grants/extends the 30-day pass for `beneficiary`.
    /// 3. Marks the order `Approved`, permanently blocking refunds (seller protection).
    pub fn approve_order(
        env: Env,
        order_key: BytesN<32>,
        caller: Address,
        duration_seconds: u64,
    ) -> Result<u64, EscrowRouterError> {
        if duration_seconds == 0 || duration_seconds > PASS_DURATION_30_DAYS_SECONDS {
            return Err(EscrowRouterError::InvalidDuration);
        }

        let key = DataKey::Order(order_key.clone());
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowRouterError::OrderNotFound)?;

        require_operator_or_studio(&env, &order.studio, &caller)?;

        if order.status != EscrowStatus::Escrowed {
            return Err(EscrowRouterError::OrderNotEscrowed);
        }
        let now = env.ledger().timestamp();
        if now > order.approval_deadline {
            return Err(EscrowRouterError::PastDeadline);
        }

        let studio_payout = order
            .amount
            .checked_sub(order.instructor_share)
            .ok_or(EscrowRouterError::ArithmeticOverflow)?;

        // Update state first before token transfers.
        order.status = EscrowStatus::Approved;
        order.resolved_at = now;
        sub_escrowed(&env, &order.token, order.amount)?;
        env.storage().persistent().set(&key, &order);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        let token_client = token::Client::new(&env, &order.token);
        let me = env.current_contract_address();
        if order.instructor_share > 0 {
            token_client.transfer(&me, &order.instructor, &order.instructor_share);
        }
        if studio_payout > 0 {
            token_client.transfer(&me, &order.studio, &studio_payout);
        }

        let pass_key = DataKey::PassExpiry(order.beneficiary.clone());
        let existing_expiry: u64 = env.storage().persistent().get(&pass_key).unwrap_or(0);
        let base = if existing_expiry > now {
            existing_expiry
        } else {
            now
        };
        let expires_at = base
            .checked_add(duration_seconds)
            .ok_or(EscrowRouterError::ArithmeticOverflow)?;
        env.storage().persistent().set(&pass_key, &expires_at);
        env.storage()
            .persistent()
            .extend_ttl(&pass_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        OrderApproved {
            order_key,
            beneficiary: order.beneficiary,
            studio_payout,
            instructor_payout: order.instructor_share,
            expires_at,
        }
        .publish(&env);

        Ok(expires_at)
    }

    /// Studio or operator declines an escrowed order -> 100% immediate refund to `refund_address`.
    pub fn decline_order(
        env: Env,
        order_key: BytesN<32>,
        caller: Address,
    ) -> Result<i128, EscrowRouterError> {
        let key = DataKey::Order(order_key.clone());
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowRouterError::OrderNotFound)?;

        require_operator_or_studio(&env, &order.studio, &caller)?;

        if order.status != EscrowStatus::Escrowed {
            return Err(EscrowRouterError::OrderNotEscrowed);
        }

        order.status = EscrowStatus::Refunded;
        order.resolved_at = env.ledger().timestamp();
        sub_escrowed(&env, &order.token, order.amount)?;
        env.storage().persistent().set(&key, &order);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        let token_client = token::Client::new(&env, &order.token);
        token_client.transfer(&env.current_contract_address(), &order.refund_address, &order.amount);

        OrderRefunded {
            order_key,
            refund_address: order.refund_address,
            amount: order.amount,
            reason: 1,
        }
        .publish(&env);

        Ok(order.amount)
    }

    /// Permissionless timeout refund after `approval_deadline` (buyer protection).
    /// Anyone can call this once `ledger.timestamp > approval_deadline` so a silent studio
    /// can never hold buyer funds hostage.
    pub fn refund_expired(env: Env, order_key: BytesN<32>) -> Result<i128, EscrowRouterError> {
        let key = DataKey::Order(order_key.clone());
        let mut order: EscrowOrder = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowRouterError::OrderNotFound)?;

        if order.status != EscrowStatus::Escrowed {
            return Err(EscrowRouterError::OrderNotEscrowed);
        }
        let now = env.ledger().timestamp();
        if now <= order.approval_deadline {
            return Err(EscrowRouterError::BeforeDeadline);
        }

        order.status = EscrowStatus::Refunded;
        order.resolved_at = now;
        sub_escrowed(&env, &order.token, order.amount)?;
        env.storage().persistent().set(&key, &order);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);

        let token_client = token::Client::new(&env, &order.token);
        token_client.transfer(&env.current_contract_address(), &order.refund_address, &order.amount);

        OrderRefunded {
            order_key,
            refund_address: order.refund_address,
            amount: order.amount,
            reason: 2,
        }
        .publish(&env);

        Ok(order.amount)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        testutils::{Address as _, Ledger},
        token::{Client as TokenClient, StellarAssetClient},
    };

    fn setup() -> (
        Env,
        GrantisEscrowRouterClient<'static>,
        Address, // operator
        Address, // studio
        Address, // instructor
        Address, // buyer
        Address, // token
    ) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|l| l.timestamp = 1_700_000_000);

        let contract_id = env.register(GrantisEscrowRouter, ());
        let client = GrantisEscrowRouterClient::new(&env, &contract_id);

        let operator = Address::generate(&env);
        let studio = Address::generate(&env);
        let instructor = Address::generate(&env);
        let buyer = Address::generate(&env);

        let token_admin = Address::generate(&env);
        let token_contract = env.register_stellar_asset_contract_v2(token_admin);
        let token_addr = token_contract.address();
        let sac = StellarAssetClient::new(&env, &token_addr);
        sac.mint(&buyer, &500_000_000); // 50 USDC (7 decimals)

        client.initialize(&operator);
        (env, client, operator, studio, instructor, buyer, token_addr)
    }

    fn key(env: &Env, byte: u8) -> BytesN<32> {
        BytesN::from_array(env, &[byte; 32])
    }

    #[test]
    fn approve_atomically_splits_payout_grants_pass_and_blocks_refund() {
        let (env, client, _op, studio, instructor, buyer, token_addr) = setup();
        let token = TokenClient::new(&env, &token_addr);
        let order_key = key(&env, 1);
        let deadline = env.ledger().timestamp() + 3600;

        // 10 USDC escrowed, 3 instructor / 7 studio split
        client.open_order(
            &order_key,
            &token_addr,
            &buyer,
            &buyer,
            &buyer,
            &studio,
            &instructor,
            &100_000_000,
            &30_000_000,
            &deadline,
            &key(&env, 9),
        );

        assert_eq!(token.balance(&client.address), 100_000_000);
        assert_eq!(client.get_total_escrowed(&token_addr), 100_000_000);
        assert!(!client.get_pass(&buyer).active);

        // Early permissionless refund MUST fail while before deadline (studio protection)
        assert_eq!(
            client.try_refund_expired(&order_key),
            Err(Ok(EscrowRouterError::BeforeDeadline))
        );

        // Studio approves -> atomic split + 30-day pass
        let exp = client.approve_order(&order_key, &studio, &PASS_DURATION_30_DAYS_SECONDS);
        assert_eq!(exp, env.ledger().timestamp() + PASS_DURATION_30_DAYS_SECONDS);
        assert_eq!(token.balance(&instructor), 30_000_000);
        assert_eq!(token.balance(&studio), 70_000_000);
        assert_eq!(token.balance(&client.address), 0);
        assert_eq!(client.get_total_escrowed(&token_addr), 0);
        assert!(client.get_pass(&buyer).active);

        // Post-approval decline & expired refund MUST fail forever (no chargeback)
        assert_eq!(
            client.try_decline_order(&order_key, &studio),
            Err(Ok(EscrowRouterError::OrderNotEscrowed))
        );
        env.ledger().with_mut(|l| l.timestamp = deadline + 10);
        assert_eq!(
            client.try_refund_expired(&order_key),
            Err(Ok(EscrowRouterError::OrderNotEscrowed))
        );
        // Double approve MUST fail
        assert_eq!(
            client.try_approve_order(&order_key, &studio, &PASS_DURATION_30_DAYS_SECONDS),
            Err(Ok(EscrowRouterError::OrderNotEscrowed))
        );
    }

    #[test]
    fn decline_immediately_refunds_100_percent_and_zeroes_escrow() {
        let (env, client, _op, studio, instructor, buyer, token_addr) = setup();
        let token = TokenClient::new(&env, &token_addr);
        let order_key = key(&env, 2);
        let deadline = env.ledger().timestamp() + 3600;
        let initial_buyer = token.balance(&buyer);

        client.open_order(
            &order_key,
            &token_addr,
            &buyer,
            &buyer,
            &buyer,
            &studio,
            &instructor,
            &100_000_000,
            &30_000_000,
            &deadline,
            &key(&env, 8),
        );

        let refunded = client.decline_order(&order_key, &studio);
        assert_eq!(refunded, 100_000_000);
        assert_eq!(token.balance(&buyer), initial_buyer);
        assert_eq!(token.balance(&studio), 0);
        assert_eq!(token.balance(&instructor), 0);
        assert_eq!(token.balance(&client.address), 0);
        assert_eq!(client.get_total_escrowed(&token_addr), 0);
        assert!(!client.get_pass(&buyer).active);

        // Cannot double-refund or approve after decline
        assert_eq!(
            client.try_decline_order(&order_key, &studio),
            Err(Ok(EscrowRouterError::OrderNotEscrowed))
        );
        assert_eq!(
            client.try_approve_order(&order_key, &studio, &PASS_DURATION_30_DAYS_SECONDS),
            Err(Ok(EscrowRouterError::OrderNotEscrowed))
        );
    }

    #[test]
    fn expired_order_is_permissionlessly_refundable_and_blocks_late_approval() {
        let (env, client, _op, studio, instructor, buyer, token_addr) = setup();
        let token = TokenClient::new(&env, &token_addr);
        let order_key = key(&env, 3);
        let deadline = env.ledger().timestamp() + 600;
        let initial_buyer = token.balance(&buyer);

        client.open_order(
            &order_key,
            &token_addr,
            &buyer,
            &buyer,
            &buyer,
            &studio,
            &instructor,
            &100_000_000,
            &30_000_000,
            &deadline,
            &key(&env, 7),
        );

        // Advance past deadline (silent studio)
        env.ledger().with_mut(|l| l.timestamp = deadline + 1);

        // Studio CANNOT approve late (buyer protection)
        assert_eq!(
            client.try_approve_order(&order_key, &studio, &PASS_DURATION_30_DAYS_SECONDS),
            Err(Ok(EscrowRouterError::PastDeadline))
        );

        // Permissionless refund returns 100% to buyer
        let refunded = client.refund_expired(&order_key);
        assert_eq!(refunded, 100_000_000);
        assert_eq!(token.balance(&buyer), initial_buyer);
        assert_eq!(token.balance(&client.address), 0);
        assert_eq!(client.get_total_escrowed(&token_addr), 0);
        assert!(!client.get_pass(&buyer).active);

        // Cannot refund twice
        assert_eq!(
            client.try_refund_expired(&order_key),
            Err(Ok(EscrowRouterError::OrderNotEscrowed))
        );
    }

    #[test]
    fn rejects_invalid_split_duplicate_order_and_unauthorized_decline() {
        let (env, client, _op, studio, instructor, buyer, token_addr) = setup();
        let stranger = Address::generate(&env);
        let deadline = env.ledger().timestamp() + 3600;

        // Invalid split (> amount)
        assert_eq!(
            client.try_open_order(
                &key(&env, 4),
                &token_addr,
                &buyer,
                &buyer,
                &buyer,
                &studio,
                &instructor,
                &100_000_000,
                &100_000_001,
                &deadline,
                &key(&env, 1),
            ),
            Err(Ok(EscrowRouterError::InvalidSplit))
        );

        let order_key = key(&env, 5);
        client.open_order(
            &order_key,
            &token_addr,
            &buyer,
            &buyer,
            &buyer,
            &studio,
            &instructor,
            &100_000_000,
            &30_000_000,
            &deadline,
            &key(&env, 2),
        );

        // Duplicate order key rejected
        assert_eq!(
            client.try_open_order(
                &order_key,
                &token_addr,
                &buyer,
                &buyer,
                &buyer,
                &studio,
                &instructor,
                &100_000_000,
                &30_000_000,
                &deadline,
                &key(&env, 3),
            ),
            Err(Ok(EscrowRouterError::OrderAlreadyExists))
        );

        // Stranger cannot decline or approve
        assert_eq!(
            client.try_decline_order(&order_key, &stranger),
            Err(Ok(EscrowRouterError::Unauthorized))
        );
        assert_eq!(
            client.try_approve_order(&order_key, &stranger, &PASS_DURATION_30_DAYS_SECONDS),
            Err(Ok(EscrowRouterError::Unauthorized))
        );
    }

    #[test]
    fn exact_conservation_across_concurrent_orders() {
        let (env, client, op, studio, instructor, buyer, token_addr) = setup();
        let token = TokenClient::new(&env, &token_addr);
        let deadline = env.ledger().timestamp() + 3600;

        // Open 3 orders of 10 USDC each (30 USDC total escrowed)
        for i in 10u8..13u8 {
            client.open_order(
                &key(&env, i),
                &token_addr,
                &buyer,
                &buyer,
                &buyer,
                &studio,
                &instructor,
                &100_000_000,
                &30_000_000,
                &deadline,
                &key(&env, i + 50),
            );
        }
        assert_eq!(client.get_total_escrowed(&token_addr), 300_000_000);
        assert_eq!(token.balance(&client.address), 300_000_000);

        // Order 10: approved by operator (3 instructor / 7 studio)
        client.approve_order(&key(&env, 10), &op, &PASS_DURATION_30_DAYS_SECONDS);
        assert_eq!(client.get_total_escrowed(&token_addr), 200_000_000);
        assert_eq!(token.balance(&client.address), 200_000_000);

        // Order 11: declined by studio (10 back to buyer)
        client.decline_order(&key(&env, 11), &studio);
        assert_eq!(client.get_total_escrowed(&token_addr), 100_000_000);
        assert_eq!(token.balance(&client.address), 100_000_000);

        // Order 12: expired past deadline (10 back to buyer)
        env.ledger().with_mut(|l| l.timestamp = deadline + 1);
        client.refund_expired(&key(&env, 12));
        assert_eq!(client.get_total_escrowed(&token_addr), 0);
        assert_eq!(token.balance(&client.address), 0);
        assert_eq!(token.balance(&instructor), 30_000_000);
        assert_eq!(token.balance(&studio), 70_000_000);
    }
}
