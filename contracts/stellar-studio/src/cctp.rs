//! The parts of Circle CCTP V2 this contract talks to, and how it reads a burn message.
//!
//! Interfaces and offsets follow github.com/circlefin/stellar-cctp and Circle's message reference.

use soroban_sdk::{
    address_payload::AddressPayload, contractclient, Address, Bytes, BytesN, Env, Map,
};

/// CCTP finality threshold for a standard, fee-free transfer.
pub const FINALIZED: u32 = 2000;
/// One unit of six-decimal USDC, in Stellar's seven decimals.
pub const DUST: i128 = 10;

const BODY: u32 = 148;
const HOOK: u32 = BODY + 228;
const REQUEST_VERSION: u8 = 2;
const REQUEST_LENGTH: u32 = 42;
const TILL_VERSION: u8 = 3;
const TILL_LENGTH: u32 = REQUEST_LENGTH + 32;

#[allow(dead_code)]
#[contractclient(name = "MessageTransmitterClient")]
pub trait MessageTransmitter {
    fn receive_message(env: Env, caller: Address, message: Bytes, attestation: Bytes) -> bool;
}

#[allow(dead_code)]
#[contractclient(name = "TokenMessengerClient")]
pub trait TokenMessenger {
    #[allow(clippy::too_many_arguments)]
    fn deposit_for_burn(
        env: Env,
        caller: Address,
        amount: i128,
        destination_domain: u32,
        mint_recipient: BytesN<32>,
        burn_token: Address,
        destination_caller: BytesN<32>,
        max_fee: i128,
        min_finality_threshold: u32,
    );
    fn get_min_fee_amount(env: Env, burn_token: Address, amount: i128) -> i128;
}

/// What the buyer asked for, carried in the burn's hook data: version (1 byte), pass number (4),
/// terms version (4), holder kind (1: 0 the paying wallet, 1 a Stellar account), holder (32).
/// Version 3 adds who is paying (32), for payments a `GrantisTill` sends on a buyer's behalf.
pub struct Request {
    pub pass_id: u32,
    pub terms: u32,
    /// Stellar account that gets the pass. None means the wallet that paid.
    pub holder: Option<Address>,
    /// Who the sender says is paying. Only worth anything from a till.
    buyer: Option<BytesN<32>>,
}

pub struct BurnMessage {
    pub source_domain: u32,
    pub nonce: BytesN<32>,
    /// Wallet that called Circle's TokenMessenger on the source chain.
    pub sender: BytesN<32>,
    pub request: Option<Request>,
}

impl BurnMessage {
    /// Whose money this is, and what they asked for. It's the wallet that sent it, unless that was
    /// the till we know on that chain, which names the buyer who signed. A refund goes to them.
    /// Anyone else naming a buyer is ignored, so their money goes back to where it came from.
    pub fn payer(self, tills: &Map<u32, BytesN<32>>) -> (BytesN<32>, Option<Request>) {
        let from_till = tills.get(self.source_domain).as_ref() == Some(&self.sender);
        let named = self.request.as_ref().and_then(|r| r.buyer.clone());
        match named {
            Some(buyer) if from_till => (buyer, self.request),
            Some(_) => (self.sender, None),
            None => (self.sender, self.request),
        }
    }

    /// Returns None unless this is a burn handled by Circle's token messenger and minted to `me`.
    /// Circle's own contracts check the signatures, the nonce and the token.
    pub fn read(env: &Env, message: &Bytes, me: &Address, messenger: &Address) -> Option<Self> {
        if message.len() < HOOK
            || word(message, 76) != contract_id(messenger)?
            || word(message, BODY + 36) != contract_id(me)?
        {
            return None;
        }
        Some(Self {
            source_domain: number(message, 4),
            nonce: word(message, 12),
            sender: word(message, BODY + 100),
            request: Request::read(env, &message.slice(HOOK..)),
        })
    }
}

impl Request {
    fn read(env: &Env, hook: &Bytes) -> Option<Self> {
        let buyer = match (hook.get(0), hook.len()) {
            (Some(REQUEST_VERSION), REQUEST_LENGTH) => None,
            (Some(TILL_VERSION), TILL_LENGTH) => Some(word(hook, REQUEST_LENGTH)),
            _ => return None,
        };
        let holder = match hook.get_unchecked(9) {
            0 => None,
            1 => Some(Address::from_payload(
                env,
                AddressPayload::AccountIdPublicKeyEd25519(word(hook, 10)),
            )),
            _ => return None,
        };
        Some(Self {
            pass_id: number(hook, 1),
            terms: number(hook, 5),
            holder,
            buyer,
        })
    }
}

fn number(bytes: &Bytes, at: u32) -> u32 {
    let four: BytesN<4> = bytes.slice(at..at + 4).try_into().unwrap();
    u32::from_be_bytes(four.to_array())
}

fn word(bytes: &Bytes, at: u32) -> BytesN<32> {
    bytes.slice(at..at + 32).try_into().unwrap()
}

fn contract_id(address: &Address) -> Option<BytesN<32>> {
    match address.to_payload() {
        Some(AddressPayload::ContractIdHash(id)) => Some(id),
        _ => None,
    }
}
