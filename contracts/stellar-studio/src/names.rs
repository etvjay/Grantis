//! Names live in their own contract, GrantisHandleRegistry, which was there first.

use soroban_sdk::{contractclient, contracttype, Address, Env, String};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HandleRecord {
    pub owner: Address,
    pub payout_account: Address,
    pub router_contract: String,
    pub pass_contract: String,
    pub updated_at: u64,
}

#[allow(dead_code)]
#[contractclient(name = "NamesClient")]
pub trait Names {
    fn claim_handle(
        env: Env,
        handle: String,
        owner: Address,
        payout_account: Address,
        router_contract: String,
        pass_contract: String,
    );
    fn resolve_handle(env: Env, handle: String) -> Option<HandleRecord>;
}

/// Two to 32 characters: a to z, 0 to 9, dash or underscore, starting with a letter or number.
/// Keeps anyone from taking a name that only looks like someone else's.
pub fn is_plain(name: &String) -> bool {
    let len = name.len() as usize;
    if !(2..=32).contains(&len) {
        return false;
    }
    let mut buffer = [0u8; 32];
    name.copy_into_slice(&mut buffer[..len]);
    buffer[..len].iter().enumerate().all(|(i, c)| {
        c.is_ascii_lowercase() || c.is_ascii_digit() || (i > 0 && (*c == b'-' || *c == b'_'))
    })
}
