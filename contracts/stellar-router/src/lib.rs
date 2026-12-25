#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Bytes, BytesN,
    Env, String,
};
use stellar_axelar_gas_service::AxelarGasServiceClient;
use stellar_axelar_gateway::AxelarGatewayMessagingClient;
use stellar_axelar_std::types::Token;

/// Fixed ABI payload version shared with PaidGrantedPass.sol and packages/protocol.
pub const GRANT_PAYLOAD_VERSION: u32 = 1;
/// Fixed 30-day pass duration in seconds (30 * 24 * 60 * 60).
pub const PASS_DURATION_30_DAYS_SECONDS: u64 = 2_592_000;
/// Exact ABI-encoded byte length of (uint32, bytes32, bytes32, bytes32, address, uint64).
pub const GRANT_PAYLOAD_LEN: u32 = 192;
/// Minimum Soroban TTL threshold / target extension (ledgers, ~30 days at ~5s/ledger).
pub const DISPATCH_TTL_THRESHOLD: u32 = 100_000;
pub const DISPATCH_TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RouterConfig {
    pub operator: Address,
    pub gateway: Address,
    pub gas_service: Address,
    pub destination_chain: String,
    pub destination_pass: String,
    pub route_hash: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderDispatchRecord {
    pub settlement_ref: BytesN<32>,
    pub beneficiary: BytesN<20>,
    pub duration_seconds: u64,
    pub payload_hash: BytesN<32>,
    pub dispatched_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Config,
    Paused,
    Dispatched(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum RouterError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidDuration = 3,
    InvalidGasAmount = 4,
    OrderAlreadyDispatched = 5,
    InvalidBeneficiary = 6,
    InvalidPayloadLength = 7,
    Paused = 8,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GrantDispatched {
    #[topic]
    pub order_key: BytesN<32>,
    pub settlement_ref: BytesN<32>,
    pub payload_hash: BytesN<32>,
    pub duration_seconds: u64,
    pub gas_amount: i128,
}

/// Encode the exact 192-byte Solidity ABI tuple:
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

    // Slot 0: uint32 version (left-padded with 28 zero bytes)
    let mut slot0 = [0u8; 32];
    slot0[28..32].copy_from_slice(&version.to_be_bytes());
    out.append(&Bytes::from_slice(env, &slot0));

    // Slot 1: bytes32 routeHash
    out.append(&Bytes::from_slice(env, &route_hash.to_array()));

    // Slot 2: bytes32 orderKey
    out.append(&Bytes::from_slice(env, &order_key.to_array()));

    // Slot 3: bytes32 settlementRef
    out.append(&Bytes::from_slice(env, &settlement_ref.to_array()));

    // Slot 4: address beneficiary (left-padded with 12 zero bytes)
    let mut slot4 = [0u8; 32];
    slot4[12..32].copy_from_slice(&beneficiary.to_array());
    out.append(&Bytes::from_slice(env, &slot4));

    // Slot 5: uint64 durationSeconds (left-padded with 24 zero bytes)
    let mut slot5 = [0u8; 32];
    slot5[24..32].copy_from_slice(&duration_seconds.to_be_bytes());
    out.append(&Bytes::from_slice(env, &slot5));

    out
}

fn is_zero_address(addr: &BytesN<20>) -> bool {
    addr.to_array().iter().all(|&b| b == 0)
}

#[contract]
pub struct PaidGrantedRouter;

#[contractimpl]
impl PaidGrantedRouter {
    /// One-time initialization binding operator smart account, Axelar gateway/gas service,
    /// exact destination chain ID ("Avalanche"), destination pass contract address, and routeHash.
    pub fn initialize(env: Env, config: RouterConfig) -> Result<(), RouterError> {
        if env.storage().instance().has(&DataKey::Config) {
            return Err(RouterError::AlreadyInitialized);
        }
        if config.destination_chain.is_empty() || config.destination_pass.is_empty() {
            return Err(RouterError::InvalidBeneficiary);
        }
        config.operator.require_auth();
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage()
            .instance()
            .extend_ttl(DISPATCH_TTL_THRESHOLD, DISPATCH_TTL_EXTEND_TO);
        Ok(())
    }

    pub fn rotate_operator(env: Env, new_operator: Address) -> Result<(), RouterError> {
        let mut config = Self::get_config(env.clone())?;
        config.operator.require_auth();
        new_operator.require_auth();
        config.operator = new_operator;
        env.storage().instance().set(&DataKey::Config, &config);
        Ok(())
    }

    pub fn get_config(env: Env) -> Result<RouterConfig, RouterError> {
        env.storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(RouterError::NotInitialized)
    }

    pub fn get_dispatched(env: Env, order_key: BytesN<32>) -> Option<OrderDispatchRecord> {
        env.storage()
            .persistent()
            .get(&DataKey::Dispatched(order_key))
    }

    pub fn is_paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
    }

    pub fn set_paused(env: Env, paused: bool) -> Result<(), RouterError> {
        let config = Self::get_config(env.clone())?;
        config.operator.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
        Ok(())
    }

    pub fn extend_ttl(env: Env, threshold: u32, extend_to: u32) {
        env.storage().instance().extend_ttl(threshold, extend_to);
    }

    pub fn extend_dispatch_ttl(
        env: Env,
        order_key: BytesN<32>,
        threshold: u32,
        extend_to: u32,
    ) {
        let key = DataKey::Dispatched(order_key);
        if env.storage().persistent().has(&key) {
            env.storage()
                .persistent()
                .extend_ttl(&key, threshold, extend_to);
        }
    }

    /// Operator-authorized grant dispatch.
    ///
    /// Executes `pay_gas` and `call_contract` atomically in a single Stellar transaction.
    /// Records the dispatched `order_key` so retries cannot double-dispatch.
    pub fn approve_and_dispatch(
        env: Env,
        order_key: BytesN<32>,
        settlement_ref: BytesN<32>,
        beneficiary: BytesN<20>,
        duration_seconds: u64,
        gas_token: Address,
        gas_amount: i128,
        refund_address: Address,
    ) -> Result<BytesN<32>, RouterError> {
        if Self::is_paused(env.clone()) {
            return Err(RouterError::Paused);
        }
        let config = Self::get_config(env.clone())?;
        config.operator.require_auth();

        if is_zero_address(&beneficiary) {
            return Err(RouterError::InvalidBeneficiary);
        }
        if duration_seconds != PASS_DURATION_30_DAYS_SECONDS {
            return Err(RouterError::InvalidDuration);
        }
        if gas_amount <= 0 {
            return Err(RouterError::InvalidGasAmount);
        }

        let dispatch_key = DataKey::Dispatched(order_key.clone());
        if env.storage().persistent().has(&dispatch_key) {
            return Err(RouterError::OrderAlreadyDispatched);
        }

        let payload = encode_grant_payload(
            &env,
            GRANT_PAYLOAD_VERSION,
            &config.route_hash,
            &order_key,
            &settlement_ref,
            &beneficiary,
            duration_seconds,
        );
        if payload.len() != GRANT_PAYLOAD_LEN {
            return Err(RouterError::InvalidPayloadLength);
        }

        let payload_hash: BytesN<32> = env.crypto().keccak256(&payload).into();
        let caller = env.current_contract_address();

        // 1. Pay cross-chain gas on Axelar GasService in the same atomic transaction
        let gas_client = AxelarGasServiceClient::new(&env, &config.gas_service);
        let token = Token {
            address: gas_token,
            amount: gas_amount,
        };
        gas_client.pay_gas(
            &caller,
            &config.destination_chain,
            &config.destination_pass,
            &payload,
            &refund_address,
            &token,
            &Bytes::new(&env),
        );

        // 2. Emit Axelar GMP call on AxelarGateway
        let gateway_client = AxelarGatewayMessagingClient::new(&env, &config.gateway);
        gateway_client.call_contract(
            &caller,
            &config.destination_chain,
            &config.destination_pass,
            &payload,
        );

        // 3. Persist dispatch record
        let record = OrderDispatchRecord {
            settlement_ref: settlement_ref.clone(),
            beneficiary,
            duration_seconds,
            payload_hash: payload_hash.clone(),
            dispatched_at: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&dispatch_key, &record);
        env.storage().persistent().extend_ttl(
            &dispatch_key,
            DISPATCH_TTL_THRESHOLD,
            DISPATCH_TTL_EXTEND_TO,
        );

        GrantDispatched {
            order_key,
            settlement_ref,
            payload_hash: payload_hash.clone(),
            duration_seconds,
            gas_amount,
        }
        .publish(&env);

        Ok(payload_hash)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{
        contract, contractimpl,
        testutils::{Address as _, Ledger},
        Bytes, BytesN, Env, String,
    };

    // Minimal mocks matching AxelarGateway / AxelarGasService 2.0.1 entrypoints
    #[contract]
    pub struct MockGasService;

    #[contractimpl]
    impl MockGasService {
        pub fn pay_gas(
            env: Env,
            _sender: Address,
            destination_chain: String,
            destination_address: String,
            payload: Bytes,
            _spender: Address,
            token: Token,
            _metadata: Bytes,
        ) {
            let count: u32 = env
                .storage()
                .instance()
                .get(&String::from_str(&env, "count"))
                .unwrap_or(0);
            env.storage()
                .instance()
                .set(&String::from_str(&env, "count"), &(count + 1));
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_chain"), &destination_chain);
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_addr"), &destination_address);
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_len"), &payload.len());
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_amount"), &token.amount);
        }

        pub fn call_count(env: Env) -> u32 {
            env.storage()
                .instance()
                .get(&String::from_str(&env, "count"))
                .unwrap_or(0)
        }
    }

    #[contract]
    pub struct MockGateway;

    #[contractimpl]
    impl MockGateway {
        pub fn call_contract(
            env: Env,
            _caller: Address,
            destination_chain: String,
            destination_address: String,
            payload: Bytes,
        ) {
            let count: u32 = env
                .storage()
                .instance()
                .get(&String::from_str(&env, "count"))
                .unwrap_or(0);
            env.storage()
                .instance()
                .set(&String::from_str(&env, "count"), &(count + 1));
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_chain"), &destination_chain);
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_addr"), &destination_address);
            env.storage()
                .instance()
                .set(&String::from_str(&env, "last_payload"), &payload);
        }

        pub fn call_count(env: Env) -> u32 {
            env.storage()
                .instance()
                .get(&String::from_str(&env, "count"))
                .unwrap_or(0)
        }

        pub fn last_payload(env: Env) -> Bytes {
            env.storage()
                .instance()
                .get(&String::from_str(&env, "last_payload"))
                .unwrap()
        }
    }

    fn hex_to_bytes<const N: usize>(hex: &str) -> [u8; N] {
        let b = hex.as_bytes();
        assert_eq!(b.len(), N * 2);
        let mut out = [0u8; N];
        let val = |c: u8| -> u8 {
            match c {
                b'0'..=b'9' => c - b'0',
                b'a'..=b'f' => c - b'a' + 10,
                b'A'..=b'F' => c - b'A' + 10,
                _ => panic!("invalid hex char"),
            }
        };
        for i in 0..N {
            out[i] = (val(b[i * 2]) << 4) | val(b[i * 2 + 1]);
        }
        out
    }

    #[test]
    fn golden_vector_abi_encoding_matches_protocol_and_solidity() {
        let env = Env::default();
        let route_hash = BytesN::from_array(
            &env,
            &hex_to_bytes::<32>("8afb7096f06ac677c8990f9c97332531d66caa0766e1e8019f3f94f8d36355c2"),
        );
        let order_key: BytesN<32> = env
            .crypto()
            .keccak256(&Bytes::from_slice(&env, b"ord_81"))
            .into();
        let settlement_ref = BytesN::from_array(
            &env,
            &hex_to_bytes::<32>("ba39a20e4d5f435d581c2823b08bf8edff67c87649563d8e91d93e91daaef260"),
        );
        let beneficiary = BytesN::from_array(
            &env,
            &hex_to_bytes::<20>("1111111111111111111111111111111111111111"),
        );

        let encoded = encode_grant_payload(
            &env,
            GRANT_PAYLOAD_VERSION,
            &route_hash,
            &order_key,
            &settlement_ref,
            &beneficiary,
            PASS_DURATION_30_DAYS_SECONDS,
        );
        let expected = Bytes::from_slice(
            &env,
            &hex_to_bytes::<192>(
                "0000000000000000000000000000000000000000000000000000000000000001\
                 8afb7096f06ac677c8990f9c97332531d66caa0766e1e8019f3f94f8d36355c2\
                 5cf8df0efd9fc36c9a5756e0ececa15a40e0f2b7d5864924ec501a10367612cb\
                 ba39a20e4d5f435d581c2823b08bf8edff67c87649563d8e91d93e91daaef260\
                 0000000000000000000000001111111111111111111111111111111111111111\
                 0000000000000000000000000000000000000000000000000000000000278d00",
            ),
        );
        assert_eq!(encoded.len(), GRANT_PAYLOAD_LEN);
        assert_eq!(encoded, expected);
    }

    #[test]
    fn approve_and_dispatch_calls_gas_and_gateway_once() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_766_610_000);

        let router_id = env.register(PaidGrantedRouter, ());
        let gas_id = env.register(MockGasService, ());
        let gw_id = env.register(MockGateway, ());
        let operator = Address::generate(&env);
        let refund = Address::generate(&env);
        let xlm = Address::generate(&env);

        let route_hash = BytesN::from_array(&env, &[0x33u8; 32]);
        let order_key = BytesN::from_array(&env, &[0x44u8; 32]);
        let settlement_ref = BytesN::from_array(&env, &[0x55u8; 32]);
        let beneficiary = BytesN::from_array(&env, &[0x11u8; 20]);

        let router = PaidGrantedRouterClient::new(&env, &router_id);
        router.initialize(&RouterConfig {
            operator: operator.clone(),
            gateway: gw_id.clone(),
            gas_service: gas_id.clone(),
            destination_chain: String::from_str(&env, "Avalanche"),
            destination_pass: String::from_str(&env, "0x2222222222222222222222222222222222222222"),
            route_hash,
        });

        let payload_hash = router.approve_and_dispatch(
            &order_key,
            &settlement_ref,
            &beneficiary,
            &PASS_DURATION_30_DAYS_SECONDS,
            &xlm,
            &50_000_000, // 5 XLM
            &refund,
        );

        let record = router.get_dispatched(&order_key).expect("record stored");
        assert_eq!(record.payload_hash, payload_hash);
        assert_eq!(record.settlement_ref, settlement_ref);
        assert_eq!(record.duration_seconds, PASS_DURATION_30_DAYS_SECONDS);

        let gas_mock = MockGasServiceClient::new(&env, &gas_id);
        let gw_mock = MockGatewayClient::new(&env, &gw_id);
        assert_eq!(gas_mock.call_count(), 1);
        assert_eq!(gw_mock.call_count(), 1);
        assert_eq!(gw_mock.last_payload().len(), GRANT_PAYLOAD_LEN);

        // Second dispatch for same order_key must fail with OrderAlreadyDispatched
        let dup = router.try_approve_and_dispatch(
            &order_key,
            &settlement_ref,
            &beneficiary,
            &PASS_DURATION_30_DAYS_SECONDS,
            &xlm,
            &50_000_000,
            &refund,
        );
        assert!(dup.is_err());
    }

    #[test]
    fn rejects_invalid_inputs_before_calling_axelar() {
        let env = Env::default();
        env.mock_all_auths();

        let router_id = env.register(PaidGrantedRouter, ());
        let gas_id = env.register(MockGasService, ());
        let gw_id = env.register(MockGateway, ());
        let operator = Address::generate(&env);
        let refund = Address::generate(&env);
        let xlm = Address::generate(&env);

        let router = PaidGrantedRouterClient::new(&env, &router_id);
        router.initialize(&RouterConfig {
            operator,
            gateway: gw_id.clone(),
            gas_service: gas_id.clone(),
            destination_chain: String::from_str(&env, "Avalanche"),
            destination_pass: String::from_str(&env, "0x2222222222222222222222222222222222222222"),
            route_hash: BytesN::from_array(&env, &[0x11u8; 32]),
        });

        let order_key = BytesN::from_array(&env, &[0x01u8; 32]);
        let settlement_ref = BytesN::from_array(&env, &[0x02u8; 32]);
        let valid_ben = BytesN::from_array(&env, &[0xaau8; 20]);
        let zero_ben = BytesN::from_array(&env, &[0x00u8; 20]);

        assert!(router
            .try_approve_and_dispatch(
                &order_key,
                &settlement_ref,
                &zero_ben,
                &PASS_DURATION_30_DAYS_SECONDS,
                &xlm,
                &10_000_000,
                &refund,
            )
            .is_err());

        assert!(router
            .try_approve_and_dispatch(
                &order_key,
                &settlement_ref,
                &valid_ben,
                &86_400,
                &xlm,
                &10_000_000,
                &refund,
            )
            .is_err());

        assert!(router
            .try_approve_and_dispatch(
                &order_key,
                &settlement_ref,
                &valid_ben,
                &PASS_DURATION_30_DAYS_SECONDS,
                &xlm,
                &0,
                &refund,
            )
            .is_err());

        assert_eq!(MockGasServiceClient::new(&env, &gas_id).call_count(), 0);
        assert_eq!(MockGatewayClient::new(&env, &gw_id).call_count(), 0);
    }
}
