extern crate std;

use super::*;
use soroban_sdk::{
    address_payload::AddressPayload,
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    IntoVal,
};

const BASE_SEPOLIA: u32 = 6;
const TEN_USDC: i128 = 100_000_000;

/// Stands in for Circle's MessageTransmitter with the same rules: only the destination caller may
/// receive, and each nonce works once. It mints straight to the recipient.
#[contract]
struct FakeTransmitter;

#[contractimpl]
impl FakeTransmitter {
    pub fn setup(env: Env, usdc: Address) {
        env.storage().instance().set(&0u32, &usdc);
    }

    pub fn receive_message(env: Env, caller: Address, message: Bytes, attestation: Bytes) -> bool {
        caller.require_auth();
        assert_eq!(attestation, Bytes::from_slice(&env, b"attested"), "bad attestation");
        assert_eq!(id(&caller), word(&message, 108), "wrong destination caller");
        let nonce = word(&message, 12);
        assert!(!env.storage().persistent().has(&nonce), "nonce already used");
        env.storage().persistent().set(&nonce, &true);

        let usdc: Address = env.storage().instance().get(&0u32).unwrap();
        let six_decimals = u128::from_be_bytes(
            BytesN::<16>::try_from(message.slice(232..248)).unwrap().to_array(),
        );
        let to = Address::from_payload(&env, AddressPayload::ContractIdHash(word(&message, 184)));
        if six_decimals > 0 {
            StellarAssetClient::new(&env, &usdc).mint(&to, &(six_decimals as i128 * 10));
        }
        true
    }
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
struct Burn {
    amount: i128,
    domain: u32,
    recipient: BytesN<32>,
    destination_caller: BytesN<32>,
    max_fee: i128,
    finality: u32,
}

/// Stands in for Circle's TokenMessengerMinter: pulls the USDC with an allowance, then burns it.
#[contract]
struct FakeMessenger;

#[contractimpl]
impl FakeMessenger {
    pub fn set_fee(env: Env, fee: i128) {
        env.storage().instance().set(&1u32, &fee);
    }

    pub fn get_min_fee_amount(env: Env, _burn_token: Address, _amount: i128) -> i128 {
        env.storage().instance().get(&1u32).unwrap_or(0)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn deposit_for_burn(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
    ) {
        caller.require_auth();
        assert!(max_fee >= Self::get_min_fee_amount(env.clone(), burn_token.clone(), amount));
        let me = env.current_contract_address();
        let usdc = TokenClient::new(&env, &burn_token);
        usdc.transfer_from(&me, &caller, &me, &amount);
        usdc.burn(&me, &amount);
        env.storage().instance().set(
            &0u32,
            &Burn {
                amount,
                domain: destination_domain,
                recipient: mint_recipient,
                destination_caller,
                max_fee,
                finality: min_finality_threshold,
            },
        );
    }

    pub fn last_burn(env: Env) -> Option<Burn> {
        env.storage().instance().get(&0u32)
    }
}

fn word(bytes: &Bytes, at: u32) -> BytesN<32> {
    bytes.slice(at..at + 32).try_into().unwrap()
}

fn id(address: &Address) -> BytesN<32> {
    match address.to_payload().unwrap() {
        AddressPayload::ContractIdHash(id) | AddressPayload::AccountIdPublicKeyEd25519(id) => id,
    }
}

struct World {
    env: Env,
    escrow: GrantisCrossChainEscrowClient<'static>,
    messenger: FakeMessengerClient<'static>,
    usdc: TokenClient<'static>,
    studio: Address,
    buyer: BytesN<32>,
}

fn world() -> World {
    let env = Env::default();
    env.ledger().set_timestamp(1_800_000_000);
    let transmitter = env.register(FakeTransmitter, ());
    let messenger = env.register(FakeMessenger, ());
    // The transmitter is the token's admin, so minting needs no blanket permission in the tests.
    let usdc = env
        .register_stellar_asset_contract_v2(transmitter.clone())
        .address();
    FakeTransmitterClient::new(&env, &transmitter).setup(&usdc);
    let escrow = env.register(
        GrantisCrossChainEscrow,
        (usdc.clone(), messenger.clone(), transmitter),
    );
    let mut buyer = [0u8; 32];
    buyer[12..].copy_from_slice(&[0xab; 20]);
    World {
        escrow: GrantisCrossChainEscrowClient::new(&env, &escrow),
        messenger: FakeMessengerClient::new(&env, &messenger),
        usdc: TokenClient::new(&env, &usdc),
        // A contract, so it can hold USDC without a trustline.
        studio: env.register(FakeMessenger, ()),
        buyer: BytesN::from_array(&env, &buyer),
        env,
    }
}

impl World {
    fn attested(&self) -> Bytes {
        Bytes::from_slice(&self.env, b"attested")
    }

    fn hook(&self, salt: u8) -> Bytes {
        let mut hook = Bytes::from_array(&self.env, &[1, 1]);
        hook.append(&id(&self.studio).into());
        hook.append(&Bytes::from_array(&self.env, &[salt; 32]));
        hook
    }

    /// A CCTP V2 message laid out byte for byte the way Circle documents it.
    fn message(&self, nonce: u8, usdc_units: u128, hook: &Bytes) -> Bytes {
        let env = &self.env;
        let me = id(&self.escrow.address);
        let mut m = Bytes::from_array(env, &1u32.to_be_bytes()); // version
        m.append(&Bytes::from_array(env, &BASE_SEPOLIA.to_be_bytes())); // source domain
        m.append(&Bytes::from_array(env, &27u32.to_be_bytes())); // destination domain
        m.append(&Bytes::from_array(env, &[nonce; 32]));
        m.append(&Bytes::from_array(env, &[0x11; 32])); // sender: Circle's messenger over there
        m.append(&id(&self.messenger.address).into()); // recipient: Circle's messenger here
        m.append(&me.clone().into()); // destination caller
        m.append(&Bytes::from_array(env, &2000u32.to_be_bytes()));
        m.append(&Bytes::from_array(env, &2000u32.to_be_bytes()));
        assert_eq!(m.len(), 148);
        m.append(&Bytes::from_array(env, &1u32.to_be_bytes())); // body version
        m.append(&Bytes::from_array(env, &[0x22; 32])); // burn token
        m.append(&me.into()); // mint recipient
        m.append(&Bytes::from_array(env, &[0; 16]));
        m.append(&Bytes::from_array(env, &usdc_units.to_be_bytes())); // amount
        m.append(&self.buyer.clone().into()); // message sender
        m.append(&Bytes::from_array(env, &[0; 96])); // max fee, fee, expiration block
        assert_eq!(m.len(), 148 + 228);
        m.append(hook);
        m
    }

    fn pay(&self, nonce: u8, salt: u8) -> BytesN<32> {
        self.escrow.open(
            &self.message(nonce, 10_000_000, &self.hook(salt)),
            &self.attested(),
        )
    }

    /// Runs the next call signed by one address, for exactly that call and nothing else.
    fn signed_by(&self, who: &Address, call: &'static str, key: &BytesN<32>) {
        self.env.mock_auths(&[MockAuth {
            address: who,
            invoke: &MockAuthInvoke {
                contract: &self.escrow.address,
                fn_name: call,
                args: (key.clone(),).into_val(&self.env),
                sub_invokes: &[],
            },
        }]);
    }

    fn wait(&self, seconds: u64) {
        self.env.ledger().with_mut(|l| l.timestamp += seconds);
    }

    fn refund_to_buyer(&self, amount: i128) -> Burn {
        Burn {
            amount,
            domain: BASE_SEPOLIA,
            recipient: self.buyer.clone(),
            destination_caller: BytesN::from_array(&self.env, &[0; 32]),
            max_fee: 0,
            finality: 2000,
        }
    }
}

#[test]
fn a_payment_is_held_and_opens_nothing() {
    let w = world();
    let key = w.pay(1, 7);

    let expected = w
        .escrow
        .get_order_key(&BASE_SEPOLIA, &w.buyer, &BytesN::from_array(&w.env, &[7; 32]));
    assert_eq!(key, expected, "the receipt link is known before paying");
    // The SDK's tests assert this same value, so the two can't drift apart.
    let hex: std::string::String = key.iter().map(|b| std::format!("{b:02x}")).collect();
    assert_eq!(hex, "8981d5eff3c7fa5d29e5b106c5039f194d3ca866562eca72b1243fea3a183438");
    let order = w.escrow.get_order(&key).unwrap();
    assert_eq!(order.status, Status::Held);
    assert_eq!(order.amount, TEN_USDC);
    assert_eq!(order.buyer, w.buyer);
    assert_eq!(order.approval_deadline, order.opened_at + 86_400);
    assert_eq!(w.usdc.balance(&w.escrow.address), TEN_USDC);
    assert_eq!(w.escrow.get_total_held(), TEN_USDC);
    assert!(!w.escrow.get_pass(&w.studio, &w.buyer).active);
}

#[test]
fn approval_pays_the_studio_and_starts_the_pass_together() {
    let w = world();
    let key = w.pay(1, 7);
    w.signed_by(&w.studio, "approve", &key);
    let expires = w.escrow.approve(&key);

    assert_eq!(expires, w.env.ledger().timestamp() + PASS_SECONDS);
    assert_eq!(w.usdc.balance(&w.studio), TEN_USDC);
    assert_eq!(w.usdc.balance(&w.escrow.address), 0);
    assert_eq!(w.escrow.get_total_held(), 0);
    assert!(w.escrow.get_pass(&w.studio, &w.buyer).active);
    assert_eq!(w.messenger.last_burn(), None);

    let another_studio = Address::generate(&w.env);
    assert!(!w.escrow.get_pass(&another_studio, &w.buyer).active);
    w.wait(PASS_SECONDS);
    assert!(!w.escrow.get_pass(&w.studio, &w.buyer).active);
}

#[test]
fn declining_sends_the_full_amount_back_to_the_paying_wallet_and_chain() {
    let w = world();
    let key = w.pay(1, 7);
    w.signed_by(&w.studio, "decline", &key);
    assert_eq!(w.escrow.decline(&key), TEN_USDC);

    assert_eq!(w.messenger.last_burn(), Some(w.refund_to_buyer(TEN_USDC)));
    assert_eq!(w.escrow.get_order(&key).unwrap().status, Status::Refunded);
    assert_eq!(w.usdc.balance(&w.escrow.address), 0);
    assert_eq!(w.usdc.balance(&w.studio), 0);
    assert!(!w.escrow.get_pass(&w.studio, &w.buyer).active);
}

#[test]
fn anyone_can_refund_after_the_deadline_but_not_before() {
    let w = world();
    let key = w.pay(1, 7);
    w.wait(APPROVAL_WINDOW_SECONDS);
    assert_eq!(w.escrow.try_refund_expired(&key), Err(Ok(Error::BeforeDeadline)));

    w.wait(1);
    // No signature at all: nobody's permission is needed once the time is up.
    assert_eq!(w.escrow.refund_expired(&key), TEN_USDC);
    assert_eq!(w.messenger.last_burn(), Some(w.refund_to_buyer(TEN_USDC)));
}

#[test]
fn a_late_approval_is_refused() {
    let w = world();
    let key = w.pay(1, 7);
    w.wait(APPROVAL_WINDOW_SECONDS + 1);
    w.signed_by(&w.studio, "approve", &key);
    assert_eq!(w.escrow.try_approve(&key), Err(Ok(Error::PastDeadline)));
}

#[test]
fn only_the_studio_can_decide() {
    let w = world();
    let key = w.pay(1, 7);
    let stranger = w.env.register(FakeMessenger, ());
    w.signed_by(&stranger, "approve", &key);
    assert!(w.escrow.try_approve(&key).is_err());
    w.signed_by(&stranger, "decline", &key);
    assert!(w.escrow.try_decline(&key).is_err());
    assert_eq!(w.escrow.get_order(&key).unwrap().status, Status::Held);
}

#[test]
fn an_order_ends_once() {
    let w = world();
    let approved = w.pay(1, 7);
    w.signed_by(&w.studio, "approve", &approved);
    w.escrow.approve(&approved);
    let declined = w.pay(2, 8);
    w.signed_by(&w.studio, "decline", &declined);
    w.escrow.decline(&declined);

    for key in [approved, declined] {
        w.signed_by(&w.studio, "approve", &key);
        assert_eq!(w.escrow.try_approve(&key), Err(Ok(Error::OrderClosed)));
        w.signed_by(&w.studio, "decline", &key);
        assert_eq!(w.escrow.try_decline(&key), Err(Ok(Error::OrderClosed)));
        w.wait(APPROVAL_WINDOW_SECONDS + 1);
        assert_eq!(w.escrow.try_refund_expired(&key), Err(Ok(Error::OrderClosed)));
    }
}

#[test]
fn one_refund_never_touches_another_buyers_money() {
    let w = world();
    let first = w.pay(1, 7);
    let second = w.pay(2, 8);
    w.signed_by(&w.studio, "decline", &first);
    w.escrow.decline(&first);
    assert_eq!(w.usdc.balance(&w.escrow.address), TEN_USDC);
    assert_eq!(w.escrow.get_total_held(), TEN_USDC);
    assert_eq!(w.escrow.get_order(&second).unwrap().status, Status::Held);
}

#[test]
fn a_payment_without_a_readable_studio_goes_straight_back() {
    let w = world();
    let mut wrong_kind = w.hook(7);
    wrong_kind.set(1, 9);
    let mut wrong_version = w.hook(7);
    wrong_version.set(0, 2);
    let hooks = [Bytes::new(&w.env), wrong_kind, wrong_version, w.hook(7).slice(..65)];
    for (i, hook) in hooks.iter().enumerate() {
        let key = w
            .escrow
            .open(&w.message(i as u8 + 1, 10_000_000, hook), &w.attested());
        assert_eq!(w.escrow.get_order(&key).unwrap().status, Status::Refunded);
        assert_eq!(w.messenger.last_burn(), Some(w.refund_to_buyer(TEN_USDC)));
    }
    assert_eq!(w.usdc.balance(&w.escrow.address), 0);
    assert_eq!(w.escrow.get_total_held(), 0);
}

#[test]
fn reusing_a_salt_keeps_both_payments() {
    let w = world();
    let first = w.pay(1, 7);
    let second = w.pay(2, 7);
    assert_ne!(first, second);
    assert_eq!(w.escrow.get_total_held(), 2 * TEN_USDC);
    assert_eq!(w.escrow.get_order(&second).unwrap().status, Status::Held);
}

#[test]
fn the_same_message_cannot_be_used_twice() {
    let w = world();
    w.pay(1, 7);
    let again = w.message(1, 10_000_000, &w.hook(7));
    assert!(w.escrow.try_open(&again, &w.attested()).is_err());
    assert_eq!(w.escrow.get_total_held(), TEN_USDC);
}

#[test]
fn only_a_usdc_burn_sent_here_counts_as_a_payment() {
    let w = world();
    let good = w.message(1, 10_000_000, &w.hook(7));
    // Byte 76 names Circle's messenger, byte 184 names who the USDC is minted to.
    for at in [76u32, 184] {
        let mut bad = good.clone();
        bad.set(at, !good.get(at).unwrap());
        assert_eq!(
            w.escrow.try_open(&bad, &w.attested()),
            Err(Ok(Error::NotAPayment))
        );
    }
    assert_eq!(
        w.escrow.try_open(&good.slice(..375), &w.attested()),
        Err(Ok(Error::NotAPayment))
    );
    assert_eq!(
        w.escrow
            .try_open(&w.message(2, 0, &w.hook(7)), &w.attested()),
        Err(Ok(Error::NothingReceived))
    );
    assert!(w.escrow.try_open(&good, &Bytes::new(&w.env)).is_err());
}

#[test]
fn a_new_circle_fee_does_not_block_a_refund() {
    let w = world();
    w.messenger.set_fee(&1_234);
    let key = w.pay(1, 7);
    w.signed_by(&w.studio, "decline", &key);
    w.escrow.decline(&key);
    let burn = w.messenger.last_burn().unwrap();
    assert_eq!((burn.amount, burn.max_fee), (TEN_USDC, 1_244));
}

#[test]
fn buying_again_adds_to_the_pass() {
    let w = world();
    let start = w.env.ledger().timestamp();
    for n in [1u8, 2] {
        let key = w.pay(n, n);
        w.signed_by(&w.studio, "approve", &key);
        w.escrow.approve(&key);
    }
    let pass = w.escrow.get_pass(&w.studio, &w.buyer);
    assert_eq!(pass.expires_at, start + 2 * PASS_SECONDS);
}
