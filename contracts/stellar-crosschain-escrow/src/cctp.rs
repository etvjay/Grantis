//! The parts of Circle CCTP V2 this contract talks to, and how it reads a burn message.
//!
//! Interfaces and offsets follow github.com/circlefin/stellar-cctp and Circle's message reference.

use soroban_sdk::{
    address_payload::AddressPayload, contractclient, Address, Bytes, BytesN, Env,
};

/// CCTP finality threshold for a standard, fee-free transfer.
pub const FINALIZED: u32 = 2000;
/// One unit of six-decimal USDC, in Stellar's seven decimals.
pub const DUST: i128 = 10;

const BODY: u32 = 148;
const HOOK: u32 = BODY + 228;
const REQUEST_VERSION: u8 = 1;
const REQUEST_LENGTH: u32 = 66;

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

/// What the buyer asked for, carried in the burn's hook data:
/// version (1 byte), studio kind (0 account, 1 contract), studio (32 bytes), salt (32 bytes).
pub struct Request {
    pub studio: Address,
    pub salt: BytesN<32>,
}

pub struct BurnMessage {
    pub source_domain: u32,
    pub nonce: BytesN<32>,
    /// Wallet that called Circle's TokenMessenger on the source chain.
    pub sender: BytesN<32>,
    pub request: Option<Request>,
}

impl BurnMessage {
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
            source_domain: u32::from_be_bytes(
                message.slice(4..8).try_into().ok().map(|b: BytesN<4>| b.to_array())?,
            ),
            nonce: word(message, 12),
            sender: word(message, BODY + 100),
            request: Request::read(env, &message.slice(HOOK..)),
        })
    }
}

impl Request {
    fn read(env: &Env, hook: &Bytes) -> Option<Self> {
        if hook.len() != REQUEST_LENGTH || hook.get_unchecked(0) != REQUEST_VERSION {
            return None;
        }
        let id = word(hook, 2);
        let studio = match hook.get_unchecked(1) {
            0 => AddressPayload::AccountIdPublicKeyEd25519(id),
            1 => AddressPayload::ContractIdHash(id),
            _ => return None,
        };
        Some(Self {
            studio: Address::from_payload(env, studio),
            salt: word(hook, 34),
        })
    }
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
