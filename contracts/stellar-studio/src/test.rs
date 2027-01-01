extern crate std;

use super::*;
use crate::names::HandleRecord;
use soroban_sdk::{
    contracttype, map,
    testutils::{Address as _, Ledger, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
};

const BASE_SEPOLIA: u32 = 6;
const USDC: i128 = 10_000_000;
const START: u64 = 1_800_000_000;

/// The same rules as GrantisHandleRegistry: first come, first served.
#[contract]
struct FakeNames;

#[contractimpl]
impl FakeNames {
    pub fn claim_handle(
        env: Env,
        handle: String,
        owner: Address,
        payout_account: Address,
        router_contract: String,
        pass_contract: String,
    ) {
        owner.require_auth();
        assert!(!env.storage().persistent().has(&handle), "taken");
        let record = HandleRecord {
            owner,
            payout_account,
            router_contract,
            pass_contract,
            updated_at: 0,
        };
        env.storage().persistent().set(&handle, &record);
    }

    pub fn resolve_handle(env: Env, handle: String) -> Option<HandleRecord> {
        env.storage().persistent().get(&handle)
    }
}

/// Stands in for Circle's MessageTransmitter: only the destination caller may receive, each nonce
/// works once, and it mints straight to the recipient.
#[contract]
struct FakeTransmitter;

#[contractimpl]
impl FakeTransmitter {
    pub fn setup(env: Env, usdc: Address) {
        env.storage().instance().set(&0u32, &usdc);
    }

    pub fn receive_message(env: Env, caller: Address, message: Bytes, attestation: Bytes) -> bool {
        caller.require_auth();
        assert_eq!(
            attestation,
            Bytes::from_slice(&env, b"attested"),
            "bad attestation"
        );
        assert_eq!(id(&caller), word(&message, 108), "wrong destination caller");
        let nonce = word(&message, 12);
        assert!(
            !env.storage().persistent().has(&nonce),
            "nonce already used"
        );
        env.storage().persistent().set(&nonce, &true);

        let usdc: Address = env.storage().instance().get(&0u32).unwrap();
        let six: BytesN<16> = message.slice(232..248).try_into().unwrap();
        let amount = u128::from_be_bytes(six.to_array()) as i128 * 10;
        let to = Address::from_payload(&env, AddressPayload::ContractIdHash(word(&message, 184)));
        if amount > 0 {
            StellarAssetClient::new(&env, &usdc).mint(&to, &amount);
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
    finality: u32,
}

/// Stands in for Circle's TokenMessengerMinter: pulls the USDC with an allowance, then burns it.
#[contract]
struct FakeMessenger;

#[contractimpl]
impl FakeMessenger {
    pub fn get_min_fee_amount(_env: Env, _burn_token: Address, _amount: i128) -> i128 {
        0
    }

    #[allow(clippy::too_many_arguments)]
    pub fn deposit_for_burn(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        _destination_caller: BytesN<32>,
        _max_fee: i128,
        min_finality_threshold: u32,
    ) {
        caller.require_auth();
        let me = env.current_contract_address();
        let usdc = TokenClient::new(&env, &burn_token);
        usdc.transfer_from(&me, &caller, &me, &amount);
        usdc.burn(&me, &amount);
        let burn = Burn {
            amount,
            domain: destination_domain,
            recipient: mint_recipient,
            finality: min_finality_threshold,
        };
        env.storage().instance().set(&0u32, &burn);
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
    app: GrantisStudioClient<'static>,
    messenger: FakeMessengerClient<'static>,
    usdc: TokenClient<'static>,
    studio: Address,
    buyer: Address,
}

/// An EVM address, the way Circle writes one.
fn evm_word(env: &Env, byte: u8) -> BytesN<32> {
    let mut wallet = [0u8; 32];
    wallet[12..].copy_from_slice(&[byte; 20]);
    BytesN::from_array(env, &wallet)
}

/// Our contract on Base, and the one on Ethereum.
fn till(env: &Env) -> BytesN<32> {
    evm_word(env, 0x71)
}
fn other_till(env: &Env) -> BytesN<32> {
    evm_word(env, 0x72)
}

fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    let usdc = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let names = env.register(FakeNames, ());
    let transmitter = env.register(FakeTransmitter, ());
    let messenger = env.register(FakeMessenger, ());
    FakeTransmitterClient::new(&env, &transmitter).setup(&usdc);
    StellarAssetClient::new(&env, &usdc).set_admin(&transmitter);
    let tills = map![&env, (BASE_SEPOLIA, till(&env)), (0, other_till(&env))];
    let app = env.register(
        GrantisStudio,
        (&usdc, &names, &messenger, &transmitter, &tills),
    );

    let w = World {
        app: GrantisStudioClient::new(&env, &app),
        messenger: FakeMessengerClient::new(&env, &messenger),
        usdc: TokenClient::new(&env, &usdc),
        studio: Address::generate(&env),
        buyer: Address::generate(&env),
        env,
    };
    w.app.save_studio(
        &w.studio,
        &w.s("northstar"),
        &w.s("Northstar"),
        &w.s("Design classes"),
    );
    w.fund(&w.buyer, 100);
    w
}

impl World {
    fn s(&self, text: &str) -> String {
        String::from_str(&self.env, text)
    }

    fn fund(&self, who: &Address, dollars: i128) {
        StellarAssetClient::new(&self.env, &self.usdc.address).mint(who, &(dollars * USDC));
    }

    fn terms(&self) -> Terms {
        Terms {
            title: self.s("Design Systems Cohort"),
            about: self.s("Thirty days of classes"),
            includes: vec![
                &self.env,
                self.s("Weekly critique"),
                self.s("Studio access"),
            ],
            price: 10 * USDC,
            days: 30,
            visits: 0,
            places: 0,
            min_people: 0,
            join_by: 0,
            starts_at: 0,
            shares: vec![&self.env],
        }
    }

    fn pass(&self, change: impl FnOnce(&mut Terms)) -> u32 {
        let mut terms = self.terms();
        change(&mut terms);
        self.app.save_pass(&self.studio, &0, &terms)
    }

    fn buy(&self, pass: u32) -> u64 {
        self.app
            .buy(&self.buyer, &self.buyer, &pass, &1, &false, &self.salt())
    }

    /// A number nobody has used in this test.
    fn salt(&self) -> u64 {
        let key = soroban_sdk::symbol_short!("salt");
        self.env.as_contract(&self.app.address, || {
            let next: u64 = self.env.storage().temporary().get(&key).unwrap_or(0) + 1;
            self.env.storage().temporary().set(&key, &next);
            next
        })
    }

    fn join(&self, name: &str, approvals: u32, checks_in: bool) -> Address {
        let wallet = Address::generate(&self.env);
        self.app.save_member(
            &self.studio,
            &wallet,
            &self.s(name),
            &self.s("Instructor"),
            &approvals,
            &checks_in,
        );
        wallet
    }

    fn later(&self, seconds: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + seconds);
    }

    fn balance(&self, who: &Address) -> i128 {
        self.usdc.balance(who)
    }

    /// The contract must always hold exactly what it says it does.
    fn check_books(&self) {
        assert_eq!(self.balance(&self.app.address), self.app.get_total_held());
    }

    fn evm(&self) -> BytesN<32> {
        evm_word(&self.env, 0xab)
    }

    fn message(&self, nonce: u8, six_decimals: u128, hook: &Bytes) -> Bytes {
        self.message_from(self.evm(), nonce, six_decimals, hook)
    }

    fn message_from(
        &self,
        sender: BytesN<32>,
        nonce: u8,
        six_decimals: u128,
        hook: &Bytes,
    ) -> Bytes {
        let env = &self.env;
        let mut m = Bytes::new(env);
        let n = |v: u32| Bytes::from_array(env, &v.to_be_bytes());
        let w = |b: BytesN<32>| Bytes::from(b);
        let zero = || BytesN::from_array(env, &[0; 32]);
        let app = id(&self.app.address);
        m.append(&n(1)); // version
        m.append(&n(BASE_SEPOLIA));
        m.append(&n(27));
        m.append(&w(BytesN::from_array(env, &[nonce; 32])));
        m.append(&w(zero())); // sender
        m.append(&w(id(&self.messenger.address))); // recipient, at 76
        m.append(&w(app.clone())); // destination caller, at 108
        m.append(&n(1000));
        m.append(&n(1000));
        m.append(&n(1)); // body, at 148
        m.append(&w(zero())); // burn token
        m.append(&w(app)); // mint recipient, at 184
        m.append(&Bytes::from_array(env, &[0; 16]));
        m.append(&Bytes::from_array(env, &six_decimals.to_be_bytes()));
        m.append(&w(sender)); // who sent it, at 248
        m.append(&w(zero()));
        m.append(&w(zero()));
        m.append(&w(zero()));
        m.append(hook);
        m
    }

    fn hook(&self, pass: u32, terms: u32, holder: Option<&Address>) -> Bytes {
        let mut hook = Bytes::from_array(&self.env, &[2]);
        hook.extend_from_array(&pass.to_be_bytes());
        hook.extend_from_array(&terms.to_be_bytes());
        hook.push_back(holder.is_some() as u8);
        let who = holder.map_or(BytesN::from_array(&self.env, &[0; 32]), id);
        hook.append(&who.into());
        hook
    }

    /// What a till writes: the same request, and who signed for it.
    fn till_hook(&self, pass: u32, terms: u32, holder: Option<&Address>) -> Bytes {
        let mut hook = self.hook(pass, terms, holder);
        hook.set(0, 3);
        hook.append(&self.evm().into());
        hook
    }

    fn open_from(&self, sender: BytesN<32>, nonce: u8, dollars: u128, hook: &Bytes) -> u64 {
        let message = self.message_from(sender, nonce, dollars * 1_000_000, hook);
        self.app
            .open(&message, &Bytes::from_slice(&self.env, b"attested"))
    }

    fn open(&self, nonce: u8, dollars: u128, hook: &Bytes) -> u64 {
        let message = self.message(nonce, dollars * 1_000_000, hook);
        self.app
            .open(&message, &Bytes::from_slice(&self.env, b"attested"))
    }

    fn code(&self, device: &ed25519_dalek::SigningKey, order: u64, at: u64) -> BytesN<64> {
        let message = self
            .env
            .as_contract(&self.app.address, || entry_message(&self.env, order, at));
        let bytes: std::vec::Vec<u8> = message.iter().collect();
        BytesN::from_array(
            &self.env,
            &ed25519_dalek::Signer::sign(device, &bytes).to_bytes(),
        )
    }

    fn device(&self, person: &Address, seed: u8) -> ed25519_dalek::SigningKey {
        let device = ed25519_dalek::SigningKey::from_bytes(&[seed; 32]);
        let key = BytesN::from_array(&self.env, &device.verifying_key().to_bytes());
        self.app.save_person(person, &self.s(""), &key);
        device
    }
}

// ---- Selling

#[test]
fn approving_pays_the_studio_and_starts_the_pass() {
    let w = world();
    let pass = w.pass(|_| {});
    let order = w.buy(pass);
    assert_eq!(w.balance(&w.buyer), 90 * USDC);
    assert_eq!(w.balance(&w.studio), 0);
    assert!(
        !w.app
            .get_access(&pass, &Wallet::Stellar(w.buyer.clone()))
            .active
    );

    w.app.approve(&order, &w.studio);
    assert_eq!(w.balance(&w.studio), 10 * USDC);
    let access = w.app.get_access(&pass, &Wallet::Stellar(w.buyer.clone()));
    assert!(access.active);
    assert_eq!(access.expires_at, START + 30 * DAY);
    w.check_books();
    assert_eq!(w.app.get_total_held(), 0);
}

#[test]
fn declining_returns_everything_and_frees_the_place() {
    let w = world();
    let pass = w.pass(|t| t.places = 1);
    let order = w.buy(pass);
    assert_eq!(
        w.app
            .try_buy(&w.buyer, &w.buyer, &pass, &1, &false, &w.salt()),
        Err(Ok(Error::SoldOut))
    );
    w.app.decline(&order, &w.studio);
    assert_eq!(w.balance(&w.buyer), 100 * USDC);
    assert_eq!(
        w.app.try_approve(&order, &w.studio),
        Err(Ok(Error::OrderClosed))
    );
    assert_eq!(
        w.app.try_decline(&order, &w.studio),
        Err(Ok(Error::OrderClosed))
    );
    w.buy(pass); // The place is free again.
    w.check_books();
}

#[test]
fn a_silent_studio_cannot_keep_the_money() {
    let w = world();
    let order = w.buy(w.pass(|_| {}));
    w.later(ANSWER_WINDOW);
    assert_eq!(w.app.try_refund(&order), Err(Ok(Error::BeforeDeadline)));
    w.later(1);
    assert_eq!(
        w.app.try_approve(&order, &w.studio),
        Err(Ok(Error::PastDeadline))
    );
    w.app.refund(&order);
    assert_eq!(w.balance(&w.buyer), 100 * USDC);
    assert_eq!(w.app.get_order(&order).unwrap().reason, Reason::Expired);
    w.check_books();
}

#[test]
fn the_refund_goes_to_the_payer_and_the_pass_to_the_holder() {
    let w = world();
    let friend = Address::generate(&w.env);
    let pass = w.pass(|_| {});
    let first = w.app.buy(&w.buyer, &friend, &pass, &1, &false, &w.salt());
    let second = w.app.buy(&w.buyer, &friend, &pass, &1, &false, &w.salt());
    w.app.approve(&first, &w.studio);
    w.app.decline(&second, &w.studio);
    assert!(w.app.get_access(&pass, &Wallet::Stellar(friend)).active);
    assert!(
        !w.app
            .get_access(&pass, &Wallet::Stellar(w.buyer.clone()))
            .active
    );
    assert_eq!(w.balance(&w.buyer), 90 * USDC);
}

#[test]
fn buying_again_adds_time_and_a_dated_pass_waits_for_its_date() {
    let w = world();
    let pass = w.pass(|_| {});
    w.app.approve(&w.buy(pass), &w.studio);
    w.later(DAY);
    assert_eq!(w.app.approve(&w.buy(pass), &w.studio), START + 60 * DAY);

    let class = w.pass(|t| {
        t.starts_at = START + 10 * DAY;
        t.days = 1;
    });
    assert_eq!(w.app.approve(&w.buy(class), &w.studio), START + 11 * DAY);
}

#[test]
fn a_buyer_gets_the_deal_they_saw() {
    let w = world();
    let pass = w.pass(|_| {});
    let order = w.buy(pass);
    let mut dearer = w.terms();
    dearer.price = 50 * USDC;
    dearer.days = 1;
    w.app.save_pass(&w.studio, &pass, &dearer);

    // Someone still looking at the old price isn't charged the new one.
    assert_eq!(
        w.app
            .try_buy(&w.buyer, &w.buyer, &pass, &1, &false, &w.salt()),
        Err(Ok(Error::TermsChanged))
    );
    // Someone who had already paid keeps what they paid for.
    assert_eq!(w.app.approve(&order, &w.studio), START + 30 * DAY);
}

#[test]
fn a_pass_taken_off_sale_cannot_be_bought() {
    let w = world();
    let pass = w.pass(|_| {});
    w.app.set_on_sale(&w.studio, &pass, &false);
    assert_eq!(
        w.app
            .try_buy(&w.buyer, &w.buyer, &pass, &1, &false, &w.salt()),
        Err(Ok(Error::NotOnSale))
    );
    w.app.set_on_sale(&w.studio, &pass, &true);
    w.buy(pass);
}

#[test]
fn a_free_pass_still_needs_a_yes() {
    let w = world();
    let pass = w.pass(|t| t.price = 0);
    let order = w.buy(pass);
    assert!(
        !w.app
            .get_access(&pass, &Wallet::Stellar(w.buyer.clone()))
            .active
    );
    w.app.approve(&order, &w.studio);
    assert!(
        w.app
            .get_access(&pass, &Wallet::Stellar(w.buyer.clone()))
            .active
    );
    w.app.decline(&w.buy(pass), &w.studio);
    assert_eq!(w.balance(&w.buyer), 100 * USDC);
}

#[test]
fn a_studio_cannot_touch_another_studios_things() {
    let w = world();
    let pass = w.pass(|_| {});
    let order = w.buy(pass);
    let other = Address::generate(&w.env);
    assert_eq!(
        w.app.try_save_pass(&other, &0, &w.terms()),
        Err(Ok(Error::NoStudio))
    );
    assert_eq!(
        w.app
            .try_save_studio(&other, &w.s("northstar"), &w.s("Fake"), &w.s("")),
        Err(Ok(Error::NameTaken))
    );
    w.app
        .save_studio(&other, &w.s("other"), &w.s("Other"), &w.s(""));
    assert_eq!(
        w.app.try_save_pass(&other, &pass, &w.terms()),
        Err(Ok(Error::NotAllowed))
    );
    assert_eq!(
        w.app.try_set_on_sale(&other, &pass, &false),
        Err(Ok(Error::NotAllowed))
    );
    assert_eq!(
        w.app.try_approve(&order, &other),
        Err(Ok(Error::NotAllowed))
    );
    assert_eq!(
        w.app.try_decline(&order, &other),
        Err(Ok(Error::NotAllowed))
    );
}

#[test]
fn nobody_can_act_as_someone_else() {
    let w = world();
    let pass = w.pass(|_| {});
    let order = w.buy(pass);
    // From here only the buyer's own signature exists, so naming the studio isn't enough.
    w.env.set_auths(&[]);
    assert!(w.app.try_approve(&order, &w.studio).is_err());
    assert!(w.app.try_decline(&order, &w.studio).is_err());
    assert!(w
        .app
        .try_buy(&w.buyer, &w.buyer, &pass, &1, &false, &w.salt())
        .is_err());
    w.env.mock_auths(&[MockAuth {
        address: &w.buyer,
        invoke: &MockAuthInvoke {
            contract: &w.app.address,
            fn_name: "approve",
            args: (order, &w.studio).into_val(&w.env),
            sub_invokes: &[],
        },
    }]);
    assert!(w.app.try_approve(&order, &w.studio).is_err());
}

#[test]
fn terms_that_cannot_work_are_refused() {
    let w = world();
    let refuses = |change: &dyn Fn(&mut Terms), why: Error| {
        let mut terms = w.terms();
        change(&mut terms);
        assert_eq!(w.app.try_save_pass(&w.studio, &0, &terms), Err(Ok(why)));
    };
    refuses(&|t| t.title = w.s(""), Error::BadText);
    refuses(&|t| t.price = -1, Error::BadTerms);
    refuses(&|t| t.days = 0, Error::BadTerms);
    refuses(&|t| t.days = 91, Error::BadTerms);
    refuses(&|t| t.starts_at = START - 1, Error::BadTerms);
    refuses(&|t| t.min_people = 3, Error::BadTerms); // No last day to join.
    refuses(
        &|t| (t.min_people, t.places, t.join_by) = (5, 4, START + DAY),
        Error::BadTerms,
    );
    let stranger = Address::generate(&w.env);
    refuses(
        &|t| {
            t.shares = vec![
                &w.env,
                Share {
                    to: stranger.clone(),
                    bps: 100,
                },
            ]
        },
        Error::BadShares,
    );
}

#[test]
fn names_must_be_plain() {
    let w = world();
    let other = Address::generate(&w.env);
    for bad in ["", "a", "Maya", "ma ya", "-maya", "mаya", "maya.xlm"] {
        let result = w
            .app
            .try_save_studio(&other, &w.s(bad), &w.s("Maya"), &w.s(""));
        assert_eq!(result, Err(Ok(Error::BadName)), "{bad}");
    }
    w.app
        .save_studio(&other, &w.s("maya-2_x"), &w.s("Maya"), &w.s(""));
}

// ---- The team

#[test]
fn each_team_member_gets_their_cut_with_the_approval() {
    let w = world();
    let (ada, ben) = (w.join("Ada", 0, false), w.join("Ben", 0, false));
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: ada.clone(),
                bps: 3_000,
            },
            Share {
                to: ben.clone(),
                bps: 1_250,
            },
        ]
    });
    let order = w.buy(pass);
    assert_eq!(w.balance(&ada), 0);
    w.app.approve(&order, &w.studio);
    assert_eq!(w.balance(&ada), 3 * USDC);
    assert_eq!(w.balance(&ben), USDC + USDC / 4);
    assert_eq!(w.balance(&w.studio), 5 * USDC + 3 * USDC / 4);
    assert!(w.app.get_order(&order).unwrap().cuts.iter().all(|c| c.paid));
    w.check_books();
}

#[test]
fn nobody_gets_a_cut_of_a_refund() {
    let w = world();
    let ada = w.join("Ada", 0, false);
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: ada.clone(),
                bps: 5_000,
            },
        ]
    });
    w.app.decline(&w.buy(pass), &w.studio);
    assert_eq!(w.balance(&ada), 0);
    assert_eq!(w.balance(&w.buyer), 100 * USDC);
}

#[test]
fn someone_who_left_gets_old_cuts_but_not_new_ones() {
    let w = world();
    let ada = w.join("Ada", 0, false);
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: ada.clone(),
                bps: 5_000,
            },
        ]
    });
    let before = w.buy(pass);
    w.app.remove_member(&w.studio, &ada, &ada); // People can leave by themselves.
    let after = w.buy(pass);
    w.app.approve(&before, &w.studio);
    w.app.approve(&after, &w.studio);
    assert_eq!(w.balance(&ada), 5 * USDC);
    assert_eq!(w.balance(&w.studio), 15 * USDC);
}

#[test]
fn a_cut_that_cannot_be_delivered_goes_to_the_studio() {
    let w = world();
    // An account that was never opened can't hold USDC.
    let unopened = Address::from_str(
        &w.env,
        "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ",
    );
    w.app
        .save_member(&w.studio, &unopened, &w.s("Ada"), &w.s(""), &0, &false);
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: unopened.clone(),
                bps: 5_000,
            },
        ]
    });
    let order = w.buy(pass);
    w.app.approve(&order, &w.studio);
    assert_eq!(w.balance(&w.studio), 10 * USDC);
    assert!(!w.app.get_order(&order).unwrap().cuts.get(0).unwrap().paid);
    w.check_books();
}

#[test]
fn a_helper_can_approve_up_to_their_limit_each_day() {
    let w = world();
    let (helper, teacher) = (w.join("Hana", 2, false), w.join("Ada", 0, true));
    let pass = w.pass(|_| {});
    let orders: std::vec::Vec<u64> = (0..4).map(|_| w.buy(pass)).collect();
    assert_eq!(
        w.app.try_approve(&orders[0], &teacher),
        Err(Ok(Error::NotAllowed))
    );
    assert_eq!(
        w.app.try_decline(&orders[0], &teacher),
        Err(Ok(Error::NotAllowed))
    );
    w.app.approve(&orders[0], &helper);
    w.app.approve(&orders[1], &helper);
    assert_eq!(
        w.app.try_approve(&orders[2], &helper),
        Err(Ok(Error::DailyLimit))
    );
    assert_eq!(w.balance(&w.studio), 20 * USDC); // The money never goes to the helper.

    w.later(DAY - 60);
    w.app.approve(&orders[2], &helper);
    w.app.remove_member(&w.studio, &helper, &w.studio);
    assert_eq!(
        w.app.try_approve(&orders[3], &helper),
        Err(Ok(Error::NotAllowed))
    );
}

// ---- Classes that need enough people

#[test]
fn a_class_goes_ahead_only_with_enough_people() {
    let w = world();
    let pass = w.pass(|t| {
        t.min_people = 2;
        t.join_by = START + 3 * DAY;
    });
    let first = w.buy(pass);
    assert_eq!(
        w.app.try_approve(&first, &w.studio),
        Err(Ok(Error::TooFewPeople))
    );
    w.later(2 * DAY);
    assert_eq!(w.app.try_refund(&first), Err(Ok(Error::BeforeDeadline)));
    let second = w.buy(pass);
    w.app.approve(&first, &w.studio);
    // Turning someone away later doesn't undo that enough people joined.
    w.app.decline(&second, &w.studio);
    assert_eq!(w.balance(&w.studio), 10 * USDC);
}

#[test]
fn everyone_gets_their_money_back_when_too_few_join() {
    let w = world();
    let pass = w.pass(|t| {
        t.min_people = 3;
        t.join_by = START + 3 * DAY;
    });
    let orders = [w.buy(pass), w.buy(pass)];
    w.later(3 * DAY + 1);
    assert_eq!(
        w.app
            .try_buy(&w.buyer, &w.buyer, &pass, &1, &false, &w.salt()),
        Err(Ok(Error::JoiningClosed))
    );
    for order in orders {
        assert_eq!(
            w.app.try_approve(&order, &w.studio),
            Err(Ok(Error::TooFewPeople))
        );
        w.app.refund(&order);
        assert_eq!(
            w.app.get_order(&order).unwrap().reason,
            Reason::TooFewPeople
        );
    }
    assert_eq!(w.balance(&w.buyer), 100 * USDC);
    w.check_books();
}

// ---- Sponsors

#[test]
fn a_sponsor_covers_part_of_the_price() {
    let w = world();
    let sponsor = Address::generate(&w.env);
    w.fund(&sponsor, 100);
    let ada = w.join("Ada", 0, false);
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: ada.clone(),
                bps: 5_000,
            },
        ]
    });
    w.app.sponsor(&sponsor, &pass, &(6 * USDC), &(12 * USDC));
    w.check_books();

    let order = w.app.buy(&w.buyer, &w.buyer, &pass, &1, &true, &w.salt());
    assert_eq!(w.balance(&w.buyer), 96 * USDC);
    // One sponsored place each.
    assert_eq!(
        w.app
            .try_buy(&w.buyer, &w.buyer, &pass, &1, &true, &w.salt()),
        Err(Ok(Error::AlreadyHelped))
    );
    w.app.approve(&order, &w.studio);
    assert_eq!(w.balance(&w.studio), 5 * USDC); // Cuts are of the full price.
    assert_eq!(w.balance(&ada), 5 * USDC);

    let (two, three) = (Address::generate(&w.env), Address::generate(&w.env));
    w.fund(&two, 10);
    w.fund(&three, 10);
    let second = w.app.buy(&two, &two, &pass, &1, &true, &w.salt());
    assert_eq!(
        w.app.try_buy(&three, &three, &pass, &1, &true, &w.salt()),
        Err(Ok(Error::NoSponsorMoney))
    );
    assert_eq!(
        w.app.try_take_back_sponsorship(&pass),
        Err(Ok(Error::NoSponsorMoney))
    );

    // Turned away: each gets their own part back, and the place can help someone else.
    w.app.decline(&second, &w.studio);
    assert_eq!(w.balance(&two), 10 * USDC);
    let third = w.app.buy(&two, &two, &pass, &1, &true, &w.salt());
    w.later(ANSWER_WINDOW + 1);
    w.app.refund(&third);
    assert_eq!(w.app.take_back_sponsorship(&pass), 6 * USDC);
    assert_eq!(w.balance(&sponsor), 94 * USDC);
    w.check_books();
    assert_eq!(w.app.get_total_held(), 0);
}

#[test]
fn a_second_sponsor_waits_for_the_first() {
    let w = world();
    let (one, two) = (Address::generate(&w.env), Address::generate(&w.env));
    w.fund(&one, 50);
    w.fund(&two, 50);
    let pass = w.pass(|_| {});
    w.app.sponsor(&one, &pass, &(5 * USDC), &(5 * USDC));
    assert_eq!(
        w.app.try_sponsor(&two, &pass, &USDC, &USDC),
        Err(Ok(Error::AlreadySponsored))
    );
    assert_eq!(
        w.app.try_sponsor(&one, &pass, &(11 * USDC), &(11 * USDC)),
        Err(Ok(Error::BadSponsorship))
    );
    w.app.take_back_sponsorship(&pass);
    w.app.sponsor(&two, &pass, &USDC, &USDC);
    w.check_books();
}

// ---- Giving and cancelling

#[test]
fn a_studio_can_give_a_pass_without_a_payment() {
    let w = world();
    let friend = Address::generate(&w.env);
    let pass = w.pass(|t| t.places = 1);
    let order = w.app.give(&w.studio, &pass, &friend, &w.salt());
    assert!(
        w.app
            .get_access(&pass, &Wallet::Stellar(friend.clone()))
            .active
    );
    assert_eq!(w.app.get_order(&order).unwrap().paid, 0);
    assert_eq!(
        w.app.try_give(&w.studio, &pass, &friend, &w.salt()),
        Err(Ok(Error::SoldOut))
    );
    assert_eq!(
        w.app.try_give(&friend, &pass, &friend, &w.salt()),
        Err(Ok(Error::NotAllowed))
    );
    w.app.cancel(&order);
    assert!(!w.app.get_access(&pass, &Wallet::Stellar(friend)).active);
    w.check_books();
}

#[test]
fn cancelling_pays_everyone_back_from_the_studio() {
    let w = world();
    let (ada, sponsor) = (w.join("Ada", 0, false), Address::generate(&w.env));
    w.fund(&sponsor, 4);
    w.fund(&w.studio, 50);
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: ada.clone(),
                bps: 5_000,
            },
        ]
    });
    w.app.sponsor(&sponsor, &pass, &(4 * USDC), &(4 * USDC));
    let order = w.app.buy(&w.buyer, &w.buyer, &pass, &1, &true, &w.salt());
    assert_eq!(w.app.try_cancel(&order), Err(Ok(Error::NotApproved)));
    w.app.approve(&order, &w.studio);
    w.app.cancel(&order);
    assert_eq!(w.balance(&w.buyer), 100 * USDC);
    assert_eq!(w.balance(&ada), 5 * USDC); // Ada keeps what she was paid.
    assert_eq!(w.balance(&w.studio), 45 * USDC);
    assert_eq!(w.app.take_back_sponsorship(&pass), 4 * USDC);
    assert!(
        !w.app
            .get_access(&pass, &Wallet::Stellar(w.buyer.clone()))
            .active
    );
    assert_eq!(w.app.try_cancel(&order), Err(Ok(Error::NotApproved)));
    assert_eq!(w.app.get_pass(&pass).unwrap().taken, 0);
    w.check_books();
}

#[test]
fn cancelling_one_pass_leaves_the_time_from_another() {
    let w = world();
    w.fund(&w.studio, 50);
    let pass = w.pass(|_| {});
    let (first, second) = (w.buy(pass), w.buy(pass));
    w.app.approve(&first, &w.studio);
    w.app.approve(&second, &w.studio);
    w.app.cancel(&second);
    let access = w.app.get_access(&pass, &Wallet::Stellar(w.buyer.clone()));
    assert_eq!(access.expires_at, START + 30 * DAY);
}

#[test]
fn cancelling_a_payment_from_base_sends_it_back_to_base() {
    let w = world();
    let order = w.open(1, 10, &w.hook(w.pass(|_| {}), 1, None));
    w.app.approve(&order, &w.studio);
    w.app.cancel(&order);
    let burn = w.messenger.last_burn().unwrap();
    assert_eq!((burn.amount, burn.recipient), (10 * USDC, w.evm()));
    assert_eq!(w.balance(&w.studio), 0);
    w.check_books();
}

// ---- Payments from other chains

#[test]
fn a_payment_from_base_waits_and_pays_the_team() {
    let w = world();
    let ada = w.join("Ada", 0, false);
    let pass = w.pass(|t| {
        t.shares = vec![
            &w.env,
            Share {
                to: ada.clone(),
                bps: 2_000,
            },
        ]
    });
    let order = w.open(1, 10, &w.hook(pass, 1, None));
    assert_eq!(
        w.app
            .get_payment(&BASE_SEPOLIA, &BytesN::from_array(&w.env, &[1; 32])),
        Some(order)
    );
    let o = w.app.get_order(&order).unwrap();
    assert_eq!(o.holder, Wallet::Evm(w.evm()));
    assert_eq!(o.payer, Payer::Chain(BASE_SEPOLIA, w.evm()));
    w.app.approve(&order, &w.studio);
    assert_eq!(w.balance(&ada), 2 * USDC);
    assert_eq!(w.balance(&w.studio), 8 * USDC);
    assert!(w.app.get_access(&pass, &Wallet::Evm(w.evm())).active);
}

#[test]
fn a_payment_from_base_can_be_for_a_grantis_id() {
    let w = world();
    let account = Address::from_str(
        &w.env,
        "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ",
    );
    let pass = w.pass(|_| {});
    let order = w.open(1, 10, &w.hook(pass, 1, Some(&account)));
    w.app.approve(&order, &w.studio);
    assert!(w.app.get_access(&pass, &Wallet::Stellar(account)).active);

    // A refund still goes to the wallet that paid, on its own chain.
    let second = w.open(2, 10, &w.hook(pass, 1, None));
    w.app.decline(&second, &w.studio);
    let burn = w.messenger.last_burn().unwrap();
    assert_eq!(
        (burn.amount, burn.domain, burn.recipient),
        (10 * USDC, BASE_SEPOLIA, w.evm())
    );
    assert_eq!(burn.finality, 2000);
    w.check_books();
}

#[test]
fn a_payment_that_cannot_become_an_order_goes_straight_back() {
    let w = world();
    let pass = w.pass(|t| t.places = 1);
    let reason = |order: u64| w.app.get_order(&order).unwrap().reason;
    assert_eq!(
        reason(w.open(1, 10, &Bytes::new(&w.env))),
        Reason::Unreadable
    );
    assert_eq!(
        reason(w.open(2, 10, &w.hook(99, 1, None))),
        Reason::Unreadable
    );
    assert_eq!(
        reason(w.open(3, 9, &w.hook(pass, 1, None))),
        Reason::Underpaid
    );
    assert_eq!(
        reason(w.open(4, 10, &w.hook(pass, 7, None))),
        Reason::TermsChanged
    );
    assert_eq!(w.app.get_pass(&pass).unwrap().most_taken, 0);
    w.buy(pass);
    assert_eq!(
        reason(w.open(5, 10, &w.hook(pass, 1, None))),
        Reason::SoldOut
    );
    let p = w.app.get_pass(&pass).unwrap();
    assert_eq!((p.taken, p.most_taken), (1, 1));
    w.app.set_on_sale(&w.studio, &pass, &false);
    assert_eq!(
        reason(w.open(6, 10, &w.hook(pass, 1, None))),
        Reason::NotOnSale
    );
    w.check_books();
    assert_eq!(w.app.get_total_held(), 10 * USDC);
}

#[test]
fn a_bounced_payment_does_not_undo_that_enough_people_joined() {
    let w = world();
    let pass = w.pass(|t| (t.min_people, t.join_by) = (2, START + DAY));
    let (one, two) = (w.buy(pass), w.buy(pass));
    w.app.decline(&two, &w.studio);
    w.open(1, 1, &w.hook(pass, 1, None));
    w.app.approve(&one, &w.studio);
}

#[test]
fn only_real_payments_to_this_contract_count() {
    let w = world();
    let pass = w.pass(|_| {});
    let ok = Bytes::from_slice(&w.env, b"attested");
    let good = w.message(1, 10_000_000, &w.hook(pass, 1, None));
    assert_eq!(
        w.app.try_open(&good.slice(0..300), &ok),
        Err(Ok(Error::NotAPayment))
    );
    let mut elsewhere = good.clone();
    elsewhere.set(190, 1);
    assert_eq!(w.app.try_open(&elsewhere, &ok), Err(Ok(Error::NotAPayment)));
    assert!(w
        .app
        .try_open(&good, &Bytes::from_slice(&w.env, b"made up"))
        .is_err());
    w.app.open(&good, &ok);
    assert!(
        w.app.try_open(&good, &ok).is_err(),
        "the same payment twice"
    );
    let empty = w.message(2, 0, &w.hook(pass, 1, None));
    assert_eq!(w.app.try_open(&empty, &ok), Err(Ok(Error::NothingReceived)));
}

// ---- Payments someone else sent for the buyer

#[test]
fn a_payment_through_the_till_belongs_to_the_buyer_who_signed() {
    let w = world();
    let pass = w.pass(|_| {});
    let order = w.open_from(till(&w.env), 1, 10, &w.till_hook(pass, 1, None));
    let o = w.app.get_order(&order).unwrap();
    assert_eq!(o.payer, Payer::Chain(BASE_SEPOLIA, w.evm()));
    assert_eq!(o.holder, Wallet::Evm(w.evm()));
    w.app.approve(&order, &w.studio);
    assert!(w.app.get_access(&pass, &Wallet::Evm(w.evm())).active);
    assert!(!w.app.get_access(&pass, &Wallet::Evm(till(&w.env))).active);
}

#[test]
fn money_paid_through_the_till_only_ever_goes_back_to_the_buyer() {
    let w = world();
    let pass = w.pass(|t| t.places = 1);
    let to_the_buyer = || {
        let burn = w.messenger.last_burn().unwrap();
        assert_eq!(
            (burn.amount, burn.domain, burn.recipient),
            (10 * USDC, BASE_SEPOLIA, w.evm())
        );
    };
    let hook = w.till_hook(pass, 1, None);

    let declined = w.open_from(till(&w.env), 1, 10, &hook);
    w.app.decline(&declined, &w.studio);
    to_the_buyer();

    let ignored = w.open_from(till(&w.env), 2, 10, &hook);
    w.env.ledger().set_timestamp(START + DAY + 1);
    w.app.refund(&ignored);
    to_the_buyer();

    let cancelled = w.open_from(till(&w.env), 3, 10, &hook);
    w.app.approve(&cancelled, &w.studio);
    w.app.cancel(&cancelled);
    to_the_buyer();

    // Nothing to buy any more, so it bounces. Still not to the till.
    w.buy(pass);
    let bounced = w.open_from(till(&w.env), 4, 10, &hook);
    assert_eq!(w.app.get_order(&bounced).unwrap().reason, Reason::SoldOut);
    to_the_buyer();
    w.check_books();
}

#[test]
fn nobody_but_the_till_on_that_chain_can_pay_in_someone_elses_name() {
    let w = world();
    let pass = w.pass(|_| {});
    let hook = w.till_hook(pass, 1, None);
    let stranger = evm_word(&w.env, 0xcd);
    for (nonce, sender) in [(1, stranger), (2, other_till(&w.env))] {
        let order = w.open_from(sender.clone(), nonce, 10, &hook);
        let o = w.app.get_order(&order).unwrap();
        assert_eq!(o.payer, Payer::Chain(BASE_SEPOLIA, sender.clone()));
        assert_eq!(o.reason, Reason::Unreadable);
        assert_eq!(w.messenger.last_burn().unwrap().recipient, sender);
    }
    assert_eq!(w.app.get_pass(&pass).unwrap().taken, 0);
    assert_eq!(w.app.get_total_held(), 0);
}

#[test]
fn a_till_payment_can_be_for_a_grantis_id_and_still_refunds_the_wallet() {
    let w = world();
    let account = Address::from_str(
        &w.env,
        "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ",
    );
    let hook = w.till_hook(w.pass(|_| {}), 1, Some(&account));
    let order = w.open_from(till(&w.env), 1, 10, &hook);
    assert_eq!(
        w.app.get_order(&order).unwrap().holder,
        Wallet::Stellar(account)
    );
    w.app.decline(&order, &w.studio);
    assert_eq!(w.messenger.last_burn().unwrap().recipient, w.evm());
}

#[test]
fn the_till_and_this_contract_agree_on_every_byte() {
    // The same bytes are in the till's tests and the SDK's.
    let env = Env::default();
    let mut hook = Bytes::from_array(&env, &[3, 0x0e, 0x29, 0xcd, 0x43, 0, 0, 0, 1, 0]);
    hook.append(&Bytes::from_array(&env, &[0; 32]));
    hook.append(&evm_word(&env, 0xab).into());
    assert_eq!(hook.len(), 74);
    let w = world();
    assert_eq!(
        hook.iter().collect::<std::vec::Vec<u8>>(),
        w.till_hook(237_620_547, 1, None)
            .iter()
            .collect::<std::vec::Vec<u8>>()
    );
}

// ---- IDs and wallets

#[test]
fn an_ethereum_wallet_joins_an_id_by_signing() {
    let w = world();
    // Signed with viem's signMessage, by the wallet of a well-known test key.
    let person = Address::from_str(&w.env, linked::PERSON);
    w.device(&person, 7);
    let wallet = linked::padded(&w.env);
    let signature = BytesN::from_array(&w.env, &linked::SIGNATURE);
    assert_eq!(
        w.app
            .try_link_evm(&person, &w.evm(), &signature, &linked::RECOVERY_ID),
        Err(Ok(Error::BadSignature))
    );
    // A signature for one ID is no good for another.
    w.device(&w.buyer, 8);
    assert!(w
        .app
        .try_link_evm(&w.buyer, &wallet, &signature, &linked::RECOVERY_ID)
        .is_err());
    w.app
        .link_evm(&person, &wallet, &signature, &linked::RECOVERY_ID);
    assert_eq!(
        w.app.get_person(&person).unwrap().wallets,
        vec![&w.env, Wallet::Evm(wallet.clone())]
    );

    assert_eq!(
        w.app
            .try_unlink(&person, &Wallet::Evm(wallet.clone()), &w.buyer),
        Err(Ok(Error::NotAllowed))
    );
    w.app.unlink(&person, &Wallet::Evm(wallet), &person);
    assert!(w.app.get_person(&person).unwrap().wallets.is_empty());
}

#[test]
fn a_stellar_wallet_has_to_say_yes_itself() {
    let w = world();
    let (person, second, other) = (
        Address::generate(&w.env),
        Address::generate(&w.env),
        Address::generate(&w.env),
    );
    w.device(&person, 7);
    w.device(&other, 8);
    assert_eq!(
        w.app.try_accept_invite(&second, &person),
        Err(Ok(Error::NotInvited))
    );
    w.app.invite_wallet(&person, &second);
    assert_eq!(
        w.app.try_accept_invite(&second, &other),
        Err(Ok(Error::NotInvited))
    );
    w.app.accept_invite(&second, &person);
    assert_eq!(
        w.app.try_accept_invite(&second, &person),
        Err(Ok(Error::NotInvited))
    );

    // Moving to another ID leaves the first.
    w.app.invite_wallet(&other, &second);
    w.app.accept_invite(&second, &other);
    assert!(w.app.get_person(&person).unwrap().wallets.is_empty());
    assert_eq!(w.app.get_person(&other).unwrap().wallets.len(), 1);
    w.app
        .unlink(&other, &Wallet::Stellar(second.clone()), &second);
    assert!(w.app.get_person(&other).unwrap().wallets.is_empty());
}

// ---- The door

#[test]
fn the_door_opens_for_a_fresh_code_from_the_holders_device() {
    let w = world();
    let door = w.join("Front desk", 0, true);
    let pass = w.pass(|_| {});
    let order = w.buy(pass);
    let device = w.device(&w.buyer, 7);
    let now = START;
    assert_eq!(
        w.app
            .try_check_in(&order, &door, &now, &w.code(&device, order, now)),
        Err(Ok(Error::NotApproved))
    );
    w.app.approve(&order, &w.studio);
    assert_eq!(
        w.app
            .check_in(&order, &door, &now, &w.code(&device, order, now)),
        1
    );
    // The same code doesn't work twice, and an old one doesn't work at all.
    assert_eq!(
        w.app
            .try_check_in(&order, &door, &now, &w.code(&device, order, now)),
        Err(Ok(Error::OldCode))
    );
    w.later(CODE_LIFE + 60);
    assert_eq!(
        w.app.try_check_in(
            &order,
            &door,
            &(now + 30),
            &w.code(&device, order, now + 30)
        ),
        Err(Ok(Error::OldCode))
    );
    let later = w.env.ledger().timestamp();
    assert_eq!(
        w.app
            .check_in(&order, &w.studio, &later, &w.code(&device, order, later)),
        2
    );

    // Someone else's device, or a code for another order, is refused.
    let stranger = ed25519_dalek::SigningKey::from_bytes(&[9; 32]);
    assert!(w
        .app
        .try_check_in(
            &order,
            &door,
            &(later + 1),
            &w.code(&stranger, order, later + 1)
        )
        .is_err());
    assert!(w
        .app
        .try_check_in(
            &order,
            &door,
            &(later + 1),
            &w.code(&device, order + 1, later + 1)
        )
        .is_err());
    // So is a door that belongs to another studio.
    let elsewhere = Address::generate(&w.env);
    assert_eq!(
        w.app.try_check_in(
            &order,
            &elsewhere,
            &(later + 1),
            &w.code(&device, order, later + 1)
        ),
        Err(Ok(Error::NotAllowed))
    );
    w.later(30 * DAY);
    let end = w.env.ledger().timestamp();
    assert_eq!(
        w.app
            .try_check_in(&order, &door, &end, &w.code(&device, order, end)),
        Err(Ok(Error::PassExpired))
    );
}

#[test]
fn visits_run_out_and_dated_passes_open_on_the_day() {
    let w = world();
    let device = w.device(&w.buyer, 7);
    let pass = w.pass(|t| (t.visits, t.starts_at) = (1, START + 5 * DAY));
    let order = w.buy(pass);
    w.app.approve(&order, &w.studio);
    assert_eq!(
        w.app
            .try_check_in(&order, &w.studio, &START, &w.code(&device, order, START)),
        Err(Ok(Error::NotStarted))
    );
    w.later(5 * DAY - 600);
    let now = w.env.ledger().timestamp();
    w.app
        .check_in(&order, &w.studio, &now, &w.code(&device, order, now));
    assert_eq!(
        w.app.try_check_in(
            &order,
            &w.studio,
            &(now + 1),
            &w.code(&device, order, now + 1)
        ),
        Err(Ok(Error::NoVisitsLeft))
    );
}

#[test]
fn a_linked_wallets_pass_opens_with_the_ids_device() {
    let w = world();
    let person = Address::generate(&w.env);
    let device = w.device(&person, 7);
    let order = w.buy(w.pass(|_| {}));
    w.app.approve(&order, &w.studio);
    assert_eq!(
        w.app
            .try_check_in(&order, &w.studio, &START, &w.code(&device, order, START)),
        Err(Ok(Error::NoId))
    );
    w.app.invite_wallet(&person, &w.buyer);
    w.app.accept_invite(&w.buyer, &person);
    w.app
        .check_in(&order, &w.studio, &START, &w.code(&device, order, START));

    // A linked wallet can move the codes to a new phone, which stops the old one.
    let phone = ed25519_dalek::SigningKey::from_bytes(&[8; 32]);
    let key = BytesN::from_array(&w.env, &phone.verifying_key().to_bytes());
    assert_eq!(
        w.app.try_set_entry_key(&person, &w.studio, &key),
        Err(Ok(Error::NotAllowed))
    );
    w.app.set_entry_key(&person, &w.buyer, &key);
    assert!(w
        .app
        .try_check_in(
            &order,
            &w.studio,
            &(START + 1),
            &w.code(&device, order, START + 1)
        )
        .is_err());
    w.app.check_in(
        &order,
        &w.studio,
        &(START + 1),
        &w.code(&phone, order, START + 1),
    );
}

// ---- Storage

#[test]
fn a_long_pass_outlives_the_usual_storage_time() {
    use soroban_sdk::testutils::storage::{Instance, Persistent};
    let w = world();
    let pass = w.pass(|t| t.days = 90);
    let order = w.buy(pass);
    let left = |key: Key| {
        w.env.as_contract(&w.app.address, || {
            w.env.storage().persistent().get_ttl(&key) / LEDGERS_PER_DAY
        })
    };
    assert_eq!(left(Key::Order(order)), 45);
    w.app.approve(&order, &w.studio);
    let holder = Wallet::Stellar(w.buyer.clone());
    for key in [
        Key::Order(order),
        Key::Terms(pass, 1),
        Key::Access(pass, holder),
    ] {
        assert_eq!(left(key), 97);
    }
    // Nobody paid to keep the contract itself until someone chose to.
    let contract = || {
        w.env
            .as_contract(&w.app.address, || w.env.storage().instance().get_ttl())
    };
    let before = contract();
    w.app.keep_contract(&60);
    assert!(before < LEDGERS_PER_DAY && contract() == 60 * LEDGERS_PER_DAY);
}

// ---- Lists

#[test]
fn lists_keep_going_past_one_page() {
    let w = world();
    w.fund(&w.buyer, 1_000);
    let pass = w.pass(|_| {});
    let mut last = 0;
    for _ in 0..(PAGE + 3) {
        last = w.buy(pass);
        w.env.cost_estimate().budget().reset_default();
    }
    let list = List::StudioOrders(w.studio.clone());
    w.env.as_contract(&w.app.address, || {
        assert_eq!(count(&w.env, &list), PAGE + 3);
        let page = |n| get::<Vec<u64>>(&w.env, &Key::Page(list.clone(), n)).unwrap();
        assert_eq!((page(0).len(), page(1).len()), (PAGE, 3));
        assert_eq!(page(1).last(), Some(last));
    });
}

#[test]
fn numbers_are_short_and_never_reused() {
    let w = world();
    let pass = w.pass(|_| {});
    let salt = 7u64;
    let first = w.app.buy(&w.buyer, &w.buyer, &pass, &1, &false, &salt);
    let second = w.app.buy(&w.buyer, &w.buyer, &pass, &1, &false, &salt);
    assert_ne!(first, second);
    assert!(first > 0 && first < 1 << 40);
    assert_ne!(w.pass(|_| {}), pass);
}

mod linked {
    include!("test_link.rs");
}
