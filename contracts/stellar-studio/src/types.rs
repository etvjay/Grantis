//! What the contract stores, says and refuses.

use soroban_sdk::{contracterror, contractevent, contracttype, Address, BytesN, Map, String, Vec};

/// A wallet that can hold a pass: one on Stellar, or one from another chain padded to 32 bytes.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Wallet {
    Stellar(Address),
    Evm(BytesN<32>),
}

/// Where a payment came from, and the only place a refund can go.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Payer {
    Stellar(Address),
    /// CCTP domain of the chain, and the wallet on it.
    Chain(u32, BytesN<32>),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Studio {
    /// The name buyers see after the @.
    pub handle: String,
    pub title: String,
    pub about: String,
    pub since: u64,
}

/// A team member's part of each sale, in hundredths of a percent.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Share {
    pub to: Address,
    pub bps: u32,
}

/// What a pass gives and costs. Every save makes a new version, and an order keeps the one it was
/// bought under, so a studio can never change what someone already paid for.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub title: String,
    pub about: String,
    pub includes: Vec<String>,
    /// USDC in seven decimals. Zero is free, and still needs a yes.
    pub price: i128,
    pub days: u32,
    /// How many times it opens the door. Zero means as often as they like.
    pub visits: u32,
    /// Most people at once. Zero means no limit.
    pub places: u32,
    /// It only goes ahead if this many join by `join_by`. Zero means it goes ahead anyway.
    pub min_people: u32,
    /// Last moment to join. Zero means there isn't one.
    pub join_by: u64,
    /// When it starts. Zero means as soon as the studio says yes.
    pub starts_at: u64,
    pub shares: Vec<Share>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pass {
    pub studio: Address,
    /// Version on sale now.
    pub terms: u32,
    pub on_sale: bool,
    /// Places held or approved.
    pub taken: u32,
    /// The most there have been, which decides whether enough people joined.
    pub most_taken: u32,
}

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
pub enum Reason {
    None = 0,
    Declined = 1,
    /// The studio never answered.
    Expired = 2,
    TooFewPeople = 3,
    /// A payment from another chain that didn't say what it was for.
    Unreadable = 4,
    /// The studio changed the pass while the payment was on its way.
    TermsChanged = 5,
    SoldOut = 6,
    NotOnSale = 7,
    Underpaid = 8,
    /// The studio ended a pass it had approved.
    Cancelled = 9,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cut {
    pub to: Address,
    pub amount: i128,
    /// False until the order is approved, and after that only if their wallet couldn't take it.
    pub paid: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub pass_id: u32,
    pub terms: u32,
    pub studio: Address,
    pub payer: Payer,
    pub holder: Wallet,
    pub paid: i128,
    /// Part of the price a sponsor covers.
    pub sponsored: i128,
    pub cuts: Vec<Cut>,
    pub status: Status,
    pub reason: Reason,
    pub opened_at: u64,
    pub answer_by: u64,
    pub closed_at: u64,
    /// Who answered: the studio, or a team member on its behalf.
    pub closed_by: Option<Address>,
    pub begins_at: u64,
    pub expires_at: u64,
    pub visited: u32,
    pub last_visit: u64,
    /// Time on the last entry code used, so each code works once.
    pub last_code: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Member {
    pub name: String,
    pub role: String,
    /// Orders they may approve for the studio in a day. Zero means none.
    pub approvals_per_day: u32,
    pub checks_in: bool,
    pub active: bool,
    pub since: u64,
}

/// Money a sponsor set aside to cover part of a pass.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pot {
    pub sponsor: Address,
    /// What each place gets.
    pub each: i128,
    pub left: i128,
    /// Set aside for orders the studio hasn't answered.
    pub reserved: i128,
    /// Places it has paid for.
    pub helped: u32,
}

/// A buyer's ID: one name, the wallets that belong to it, and the device that shows entry codes.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Person {
    pub handle: String,
    pub entry_key: BytesN<32>,
    pub wallets: Vec<Wallet>,
    pub since: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Access {
    pub active: bool,
    pub expires_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub usdc: Address,
    pub names: Address,
    pub token_messenger: Address,
    pub message_transmitter: Address,
    /// The one contract on each chain, by Circle's number for it, that may pay for someone else.
    pub tills: Map<u32, BytesN<32>>,
}

/// Lists kept so an app can show someone everything of theirs without an indexer.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum List {
    /// Order numbers.
    StudioOrders(Address),
    WalletOrders(Wallet),
    TeamOrders(Address),
    /// Pass numbers.
    StudioPasses(Address),
    SponsorPasses(Address),
    /// Wallets.
    Team(Address),
    Workplaces(Address),
}

#[contracttype]
#[derive(Clone)]
pub enum Key {
    Config,
    TotalHeld,
    Studio(Address),
    Pass(u32),
    Terms(u32, u32),
    Order(u64),
    /// Order made by a payment from another chain: its domain and Circle's nonce.
    Payment(u32, BytesN<32>),
    /// When a wallet's time on a pass runs out.
    Access(u32, Wallet),
    Member(Address, Address),
    /// Approvals a team member gave on one day.
    Approvals(Address, Address, u64),
    Pot(u32),
    /// A wallet already using a sponsored place on a pass.
    Helped(u32, Wallet),
    Person(Address),
    /// The ID a wallet belongs to.
    LinkedTo(Wallet),
    /// An ID waiting for this wallet to say yes.
    Invite(Address),
    Count(List),
    Page(List, u32),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadName = 1,
    NameTaken = 2,
    /// Text that is missing or too long.
    BadText = 3,
    NoStudio = 4,
    NoPass = 5,
    /// Terms that can't work, such as no days or a last joining day in the past.
    BadTerms = 6,
    /// Shares over 100%, or for someone who isn't on the team.
    BadShares = 7,
    NotOnSale = 8,
    SoldOut = 9,
    /// The pass changed since the buyer looked at it.
    TermsChanged = 10,
    JoiningClosed = 11,
    NoOrder = 12,
    /// Already approved or refunded.
    OrderClosed = 13,
    /// Time ran out. The payment can only go back now.
    PastDeadline = 14,
    /// Too early to send the money back.
    BeforeDeadline = 15,
    TooFewPeople = 16,
    NotAllowed = 17,
    DailyLimit = 18,
    NoMember = 19,
    BadSponsorship = 20,
    /// Another sponsor is already covering this pass.
    AlreadySponsored = 21,
    NoSponsorMoney = 22,
    /// This wallet already has a sponsored place here.
    AlreadyHelped = 23,
    NoId = 24,
    BadSignature = 25,
    NotInvited = 26,
    TooManyWallets = 27,
    NotApproved = 28,
    PassExpired = 29,
    NotStarted = 30,
    NoVisitsLeft = 31,
    /// The entry code is too old, or was used already.
    OldCode = 32,
    /// The bytes aren't a USDC payment sent to this contract through Circle.
    NotAPayment = 33,
    NothingReceived = 34,
    TeamFull = 35,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaymentHeld {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub studio: Address,
    pub pass_id: u32,
    pub paid: i128,
    pub sponsored: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderApproved {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub studio: Address,
    pub to_studio: i128,
    pub to_team: i128,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderRefunded {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub studio: Address,
    pub paid: i128,
    pub reason: Reason,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CheckedIn {
    #[topic]
    pub order_id: u64,
    #[topic]
    pub studio: Address,
    pub by: Address,
    pub visited: u32,
}
