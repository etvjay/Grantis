//! Escrow for payments that start on another chain.
//!
//! The buyer burns USDC on their own chain through Circle CCTP V2 and names this contract as both
//! the recipient and the only caller allowed to receive it. `open` receives the money and holds it.
//! `approve` pays the studio and starts the buyer's pass in one step. `decline`, or `refund_expired`
//! once the studio has run out of time, burns the money back to the wallet and chain that paid.
//!
//! There is no admin. Only the studio can approve or decline, anyone can deliver a payment or an
//! overdue refund, and a refund can only ever go back to the payer.
#![no_std]

mod cctp;
#[cfg(test)]
mod test;

use cctp::{BurnMessage, MessageTransmitterClient, TokenMessengerClient};
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Bytes,
    BytesN, Env,
};

/// How long a studio has to decide before anyone can send the money back.
pub const APPROVAL_WINDOW_SECONDS: u64 = 86_400;
pub const PASS_SECONDS: u64 = 2_592_000;

const TTL_THRESHOLD: u32 = 100_000;
const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Held = 0,
    Approved = 1,
    Refunded = 2,
}

/// Why a payment went back.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum RefundReason {
    Declined = 1,
    Expired = 2,
    /// The payment didn't say which studio it was for, so it could never be approved.
    Unreadable = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub studio: Address,
    /// CCTP domain of the chain the payment came from, and the one a refund returns to.
    pub source_domain: u32,
    /// Wallet that paid, padded to 32 bytes. Holds the pass, and receives any refund.
    pub buyer: BytesN<32>,
    pub amount: i128,
    pub opened_at: u64,
    pub approval_deadline: u64,
    pub resolved_at: u64,
    pub status: Status,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pass {
    pub active: bool,
    pub expires_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub usdc: Address,
    pub token_messenger: Address,
    pub message_transmitter: Address,
}

#[contracttype]
#[derive(Clone)]
enum Key {
    Config,
    TotalHeld,
    Order(BytesN<32>),
    /// Passes belong to one studio, so a pass from one never opens another's door.
    Pass(Address, BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// The bytes aren't a CCTP V2 burn message for USDC sent to this contract.
    NotAPayment = 1,
    /// Circle accepted the message but no USDC arrived.
    NothingReceived = 2,
    OrderNotFound = 3,
    /// Already approved or refunded.
    OrderClosed = 4,
    /// The studio ran out of time. The payment can only be refunded now.
    PastDeadline = 5,
    /// The studio still has time to decide.
    BeforeDeadline = 6,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaymentHeld {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub studio: Address,
    pub source_domain: u32,
    pub buyer: BytesN<32>,
    pub amount: i128,
    pub approval_deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaymentApproved {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub studio: Address,
    pub buyer: BytesN<32>,
    pub amount: i128,
    pub pass_expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RefundSent {
    #[topic]
    pub order_key: BytesN<32>,
    #[topic]
    pub studio: Address,
    pub destination_domain: u32,
    pub buyer: BytesN<32>,
    pub amount: i128,
    pub reason: RefundReason,
}

#[contract]
pub struct GrantisCrossChainEscrow;

#[contractimpl]
impl GrantisCrossChainEscrow {
    pub fn __constructor(
        env: Env,
        usdc: Address,
        token_messenger: Address,
        message_transmitter: Address,
    ) {
        env.storage().instance().set(
            &Key::Config,
            &Config {
                usdc,
                token_messenger,
                message_transmitter,
            },
        );
    }

    /// Receive a payment Circle has attested and hold it for the studio. Anyone can call this: the
    /// message decides the studio, the amount and the buyer, never the caller.
    ///
    /// A payment that doesn't name a studio is sent straight back instead of being left stuck.
    pub fn open(env: Env, message: Bytes, attestation: Bytes) -> Result<BytesN<32>, Error> {
        let config = config(&env);
        let me = env.current_contract_address();
        let burn = BurnMessage::read(&env, &message, &me, &config.token_messenger)
            .ok_or(Error::NotAPayment)?;

        // Trust the balance rather than the message, so a transfer fee can never leave us short.
        let usdc = token::Client::new(&env, &config.usdc);
        let before = usdc.balance(&me);
        MessageTransmitterClient::new(&env, &config.message_transmitter).receive_message(
            &me,
            &message,
            &attestation,
        );
        let amount = usdc.balance(&me) - before;
        if amount <= 0 {
            return Err(Error::NothingReceived);
        }

        let now = env.ledger().timestamp();
        let mut key = match &burn.request {
            Some(request) => order_key(&env, burn.source_domain, &burn.sender, &request.salt),
            None => order_key(&env, burn.source_domain, &burn.sender, &burn.nonce),
        };
        // A wallet reusing its own salt must not lose the second payment.
        if env.storage().persistent().has(&Key::Order(key.clone())) {
            key = order_key(&env, burn.source_domain, &key, &burn.nonce);
        }

        let readable = burn.request.is_some();
        let order = Order {
            studio: burn.request.map(|r| r.studio).unwrap_or(me),
            source_domain: burn.source_domain,
            buyer: burn.sender,
            amount,
            opened_at: now,
            approval_deadline: now + APPROVAL_WINDOW_SECONDS,
            resolved_at: 0,
            status: Status::Held,
        };
        save_order(&env, &key, &order);
        change_total(&env, amount);
        PaymentHeld {
            order_key: key.clone(),
            studio: order.studio.clone(),
            source_domain: order.source_domain,
            buyer: order.buyer.clone(),
            amount,
            approval_deadline: order.approval_deadline,
        }
        .publish(&env);

        if !readable {
            send_back(&env, &config, key.clone(), order, RefundReason::Unreadable);
        }
        Ok(key)
    }

    /// The studio says yes: it is paid in full and the buyer's 30-day pass starts, together.
    pub fn approve(env: Env, order_key: BytesN<32>) -> Result<u64, Error> {
        let mut order = held_order(&env, &order_key)?;
        order.studio.require_auth();
        let now = env.ledger().timestamp();
        if now > order.approval_deadline {
            return Err(Error::PastDeadline);
        }

        order.status = Status::Approved;
        order.resolved_at = now;
        save_order(&env, &order_key, &order);
        change_total(&env, -order.amount);

        // Buying again before a pass runs out adds to it.
        let pass_key = Key::Pass(order.studio.clone(), order.buyer.clone());
        let current: u64 = env.storage().persistent().get(&pass_key).unwrap_or(0);
        let expires_at = current.max(now) + PASS_SECONDS;
        env.storage().persistent().set(&pass_key, &expires_at);
        keep(&env, &pass_key);

        token::Client::new(&env, &config(&env).usdc).transfer(
            &env.current_contract_address(),
            &order.studio,
            &order.amount,
        );
        PaymentApproved {
            order_key,
            studio: order.studio,
            buyer: order.buyer,
            amount: order.amount,
            pass_expires_at: expires_at,
        }
        .publish(&env);
        Ok(expires_at)
    }

    /// The studio says no: the full amount goes back to the wallet and chain it came from.
    pub fn decline(env: Env, order_key: BytesN<32>) -> Result<i128, Error> {
        let order = held_order(&env, &order_key)?;
        order.studio.require_auth();
        let amount = order.amount;
        send_back(&env, &config(&env), order_key, order, RefundReason::Declined);
        Ok(amount)
    }

    /// The studio never answered: anyone can send the money back once the deadline has passed.
    pub fn refund_expired(env: Env, order_key: BytesN<32>) -> Result<i128, Error> {
        let order = held_order(&env, &order_key)?;
        if env.ledger().timestamp() <= order.approval_deadline {
            return Err(Error::BeforeDeadline);
        }
        let amount = order.amount;
        send_back(&env, &config(&env), order_key, order, RefundReason::Expired);
        Ok(amount)
    }

    pub fn get_order(env: Env, order_key: BytesN<32>) -> Option<Order> {
        env.storage().persistent().get(&Key::Order(order_key))
    }

    /// Whether a wallet can come in at one studio right now.
    pub fn get_pass(env: Env, studio: Address, buyer: BytesN<32>) -> Pass {
        let expires_at: u64 = env
            .storage()
            .persistent()
            .get(&Key::Pass(studio, buyer))
            .unwrap_or(0);
        Pass {
            active: expires_at > env.ledger().timestamp(),
            expires_at,
        }
    }

    /// Everything held for undecided orders. Never more than the contract's USDC balance.
    pub fn get_total_held(env: Env) -> i128 {
        env.storage().instance().get(&Key::TotalHeld).unwrap_or(0)
    }

    pub fn get_config(env: Env) -> Config {
        config(&env)
    }

    /// The key an order will have, so a receipt link can exist before the payment does.
    pub fn get_order_key(
        env: Env,
        source_domain: u32,
        buyer: BytesN<32>,
        salt: BytesN<32>,
    ) -> BytesN<32> {
        order_key(&env, source_domain, &buyer, &salt)
    }
}

fn config(env: &Env) -> Config {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
    env.storage().instance().get(&Key::Config).unwrap()
}

/// Includes the buyer's own wallet, which nobody else can put in a CCTP message, so no one can
/// claim an order's key before the real payment arrives.
fn order_key(env: &Env, domain: u32, buyer: &BytesN<32>, salt: &BytesN<32>) -> BytesN<32> {
    let mut seed = Bytes::from_array(env, &domain.to_be_bytes());
    seed.append(&buyer.clone().into());
    seed.append(&salt.clone().into());
    env.crypto().sha256(&seed).into()
}

fn held_order(env: &Env, key: &BytesN<32>) -> Result<Order, Error> {
    let order: Order = env
        .storage()
        .persistent()
        .get(&Key::Order(key.clone()))
        .ok_or(Error::OrderNotFound)?;
    if order.status != Status::Held {
        return Err(Error::OrderClosed);
    }
    Ok(order)
}

/// Burns the payment through CCTP towards the payer. Circle attests the burn, and then anyone can
/// deliver it on the buyer's chain. The state changes first, so a payment can only leave once.
fn send_back(
    env: &Env,
    config: &Config,
    order_key: BytesN<32>,
    mut order: Order,
    reason: RefundReason,
) {
    order.status = Status::Refunded;
    order.resolved_at = env.ledger().timestamp();
    save_order(env, &order_key, &order);
    change_total(env, -order.amount);

    let me = env.current_contract_address();
    let messenger = TokenMessengerClient::new(env, &config.token_messenger);
    // Free today. If Circle ever adds a minimum fee, offer it rather than block the refund.
    let fee = messenger.get_min_fee_amount(&config.usdc, &order.amount);
    let max_fee = if fee > 0 { fee + cctp::DUST } else { 0 };
    token::Client::new(env, &config.usdc).approve(
        &me,
        &config.token_messenger,
        &order.amount,
        &env.ledger().sequence(),
    );
    messenger.deposit_for_burn(
        &me,
        &order.amount,
        &order.source_domain,
        &order.buyer,
        &config.usdc,
        &BytesN::from_array(env, &[0; 32]),
        &max_fee,
        &cctp::FINALIZED,
    );
    RefundSent {
        order_key,
        studio: order.studio,
        destination_domain: order.source_domain,
        buyer: order.buyer,
        amount: order.amount,
        reason,
    }
    .publish(env);
}

fn save_order(env: &Env, key: &BytesN<32>, order: &Order) {
    let key = Key::Order(key.clone());
    env.storage().persistent().set(&key, order);
    keep(env, &key);
}

fn keep(env: &Env, key: &Key) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn change_total(env: &Env, by: i128) {
    let total: i128 = env.storage().instance().get(&Key::TotalHeld).unwrap_or(0);
    env.storage().instance().set(&Key::TotalHeld, &(total + by));
}
