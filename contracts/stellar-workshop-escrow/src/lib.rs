#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, BytesN,
    Env,
};

pub const TTL_THRESHOLD: u32 = 100_000;
pub const TTL_EXTEND_TO: u32 = 518_400;

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum WorkshopStatus {
    Open = 0,
    Confirmed = 1,
    Canceled = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Workshop {
    pub token: Address,
    pub studio: Address,
    pub instructor: Address,
    pub seat_price: i128,
    pub instructor_share: i128,
    pub min_seats: u32,
    pub cutoff_ts: u64,
    pub funded_seats: u32,
    pub status: WorkshopStatus,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeatBooking {
    pub refund_address: Address,
    pub amount: i128,
    pub refunded: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Workshop(BytesN<32>),
    Seat(BytesN<32>, BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum EscrowError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    WorkshopAlreadyExists = 3,
    WorkshopNotFound = 4,
    InvalidConfig = 5,
    InvalidCutoff = 6,
    NotOpen = 7,
    PastCutoff = 8,
    BeforeCutoff = 9,
    SeatAlreadyFunded = 10,
    SeatNotFound = 11,
    NotCanceled = 12,
    AlreadyRefunded = 13,
    ArithmeticOverflow = 14,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeatDeposited {
    #[topic]
    pub workshop_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub refund_address: Address,
    pub amount: i128,
    pub funded_seats: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WorkshopFinalized {
    #[topic]
    pub workshop_id: BytesN<32>,
    pub status: u32,
    pub funded_seats: u32,
    pub instructor_payout: i128,
    pub studio_payout: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SeatRefunded {
    #[topic]
    pub workshop_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub refund_address: Address,
    pub amount: i128,
}

fn require_admin(env: &Env) -> Result<Address, EscrowError> {
    let admin: Address = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(EscrowError::NotInitialized)?;
    admin.require_auth();
    Ok(admin)
}

#[contract]
pub struct GrantisWorkshopEscrow;

#[contractimpl]
impl GrantisWorkshopEscrow {
    pub fn initialize(env: Env, admin: Address) -> Result<(), EscrowError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(EscrowError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn create_workshop(
        env: Env,
        workshop_id: BytesN<32>,
        token: Address,
        studio: Address,
        instructor: Address,
        seat_price: i128,
        instructor_share: i128,
        min_seats: u32,
        cutoff_ts: u64,
    ) -> Result<(), EscrowError> {
        require_admin(&env)?;

        if seat_price <= 0 || instructor_share < 0 || instructor_share > seat_price || min_seats == 0
        {
            return Err(EscrowError::InvalidConfig);
        }
        if cutoff_ts <= env.ledger().timestamp() {
            return Err(EscrowError::InvalidCutoff);
        }

        let key = DataKey::Workshop(workshop_id);
        if env.storage().persistent().has(&key) {
            return Err(EscrowError::WorkshopAlreadyExists);
        }

        let workshop = Workshop {
            token,
            studio,
            instructor,
            seat_price,
            instructor_share,
            min_seats,
            cutoff_ts,
            funded_seats: 0,
            status: WorkshopStatus::Open,
        };
        env.storage().persistent().set(&key, &workshop);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    /// Deposits exact `seat_price` from `payer` into escrow before `cutoff_ts`.
    /// Late deposits revert and are never counted as seats.
    pub fn deposit_seat(
        env: Env,
        workshop_id: BytesN<32>,
        order_key: BytesN<32>,
        payer: Address,
        refund_address: Address,
    ) -> Result<u32, EscrowError> {
        payer.require_auth();

        let ws_key = DataKey::Workshop(workshop_id.clone());
        let mut ws: Workshop = env
            .storage()
            .persistent()
            .get(&ws_key)
            .ok_or(EscrowError::WorkshopNotFound)?;

        if ws.status != WorkshopStatus::Open {
            return Err(EscrowError::NotOpen);
        }
        if env.ledger().timestamp() > ws.cutoff_ts {
            return Err(EscrowError::PastCutoff);
        }

        let seat_key = DataKey::Seat(workshop_id.clone(), order_key.clone());
        if env.storage().persistent().has(&seat_key) {
            return Err(EscrowError::SeatAlreadyFunded);
        }

        let token_client = token::Client::new(&env, &ws.token);
        token_client.transfer(&payer, &env.current_contract_address(), &ws.seat_price);

        ws.funded_seats = ws
            .funded_seats
            .checked_add(1)
            .ok_or(EscrowError::ArithmeticOverflow)?;

        let booking = SeatBooking {
            refund_address: refund_address.clone(),
            amount: ws.seat_price,
            refunded: false,
        };
        env.storage().persistent().set(&seat_key, &booking);
        env.storage().persistent().set(&ws_key, &ws);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&ws_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        SeatDeposited {
            workshop_id,
            order_key,
            refund_address,
            amount: ws.seat_price,
            funded_seats: ws.funded_seats,
        }
        .publish(&env);

        Ok(ws.funded_seats)
    }

    /// Permissionless after `cutoff_ts`.
    /// Idempotent: retrying on an already-finalized workshop is a no-op returning its status.
    pub fn finalize(env: Env, workshop_id: BytesN<32>) -> Result<WorkshopStatus, EscrowError> {
        let ws_key = DataKey::Workshop(workshop_id.clone());
        let mut ws: Workshop = env
            .storage()
            .persistent()
            .get(&ws_key)
            .ok_or(EscrowError::WorkshopNotFound)?;

        if ws.status != WorkshopStatus::Open {
            return Ok(ws.status);
        }
        if env.ledger().timestamp() <= ws.cutoff_ts {
            return Err(EscrowError::BeforeCutoff);
        }

        let (instructor_payout, studio_payout) = if ws.funded_seats >= ws.min_seats {
            ws.status = WorkshopStatus::Confirmed;
            let seats = ws.funded_seats as i128;
            let inst_total = seats
                .checked_mul(ws.instructor_share)
                .ok_or(EscrowError::ArithmeticOverflow)?;
            let studio_share = ws.seat_price - ws.instructor_share;
            let stud_total = seats
                .checked_mul(studio_share)
                .ok_or(EscrowError::ArithmeticOverflow)?;

            let token_client = token::Client::new(&env, &ws.token);
            let self_addr = env.current_contract_address();
            if inst_total > 0 {
                token_client.transfer(&self_addr, &ws.instructor, &inst_total);
            }
            if stud_total > 0 {
                token_client.transfer(&self_addr, &ws.studio, &stud_total);
            }
            (inst_total, stud_total)
        } else {
            ws.status = WorkshopStatus::Canceled;
            (0, 0)
        };

        env.storage().persistent().set(&ws_key, &ws);
        env.storage()
            .persistent()
            .extend_ttl(&ws_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        WorkshopFinalized {
            workshop_id,
            status: ws.status as u32,
            funded_seats: ws.funded_seats,
            instructor_payout,
            studio_payout,
        }
        .publish(&env);

        Ok(ws.status)
    }

    /// Always refunds exact seat amount to the seat's locked `refund_address`.
    pub fn claim_refund(
        env: Env,
        workshop_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Result<i128, EscrowError> {
        let ws: Workshop = env
            .storage()
            .persistent()
            .get(&DataKey::Workshop(workshop_id.clone()))
            .ok_or(EscrowError::WorkshopNotFound)?;

        if ws.status != WorkshopStatus::Canceled {
            return Err(EscrowError::NotCanceled);
        }

        let seat_key = DataKey::Seat(workshop_id.clone(), order_key.clone());
        let mut seat: SeatBooking = env
            .storage()
            .persistent()
            .get(&seat_key)
            .ok_or(EscrowError::SeatNotFound)?;

        if seat.refunded {
            return Err(EscrowError::AlreadyRefunded);
        }

        seat.refunded = true;
        env.storage().persistent().set(&seat_key, &seat);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Workshop(workshop_id.clone()), TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        token::Client::new(&env, &ws.token).transfer(
            &env.current_contract_address(),
            &seat.refund_address,
            &seat.amount,
        );

        SeatRefunded {
            workshop_id,
            order_key,
            refund_address: seat.refund_address,
            amount: seat.amount,
        }
        .publish(&env);

        Ok(seat.amount)
    }

    pub fn get_workshop(env: Env, workshop_id: BytesN<32>) -> Option<Workshop> {
        env.storage()
            .persistent()
            .get(&DataKey::Workshop(workshop_id))
    }

    pub fn get_seat(
        env: Env,
        workshop_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Option<SeatBooking> {
        env.storage()
            .persistent()
            .get(&DataKey::Seat(workshop_id, order_key))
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

    fn setup() -> (
        Env,
        GrantisWorkshopEscrowClient<'static>,
        Address,
        Address,
        Address,
        Address,
        Address,
        Address,
    ) {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().with_mut(|li| {
            li.timestamp = 1_798_000_000;
        });

        let admin = Address::generate(&env);
        let studio = Address::generate(&env);
        let instructor = Address::generate(&env);
        let student1 = Address::generate(&env);
        let student2 = Address::generate(&env);
        let sac_admin = Address::generate(&env);
        let token_addr = env
            .register_stellar_asset_contract_v2(sac_admin)
            .address();

        let contract_id = env.register(GrantisWorkshopEscrow, ());
        let client = GrantisWorkshopEscrowClient::new(&env, &contract_id);
        client.initialize(&admin);

        let sac = StellarAssetClient::new(&env, &token_addr);
        sac.mint(&student1, &100_000_000); // 10 USDC
        sac.mint(&student2, &100_000_000); // 10 USDC

        (
            env, client, token_addr, studio, instructor, student1, student2, admin,
        )
    }

    #[test]
    fn runs_workshop_when_min_seats_met_and_retry_is_noop() {
        let (env, client, token_addr, studio, instructor, student1, student2, _admin) = setup();
        let ws_id = BytesN::from_array(&env, &[1u8; 32]);
        let cutoff = env.ledger().timestamp() + 3600;

        client.create_workshop(
            &ws_id,
            &token_addr,
            &studio,
            &instructor,
            &100_000_000, // 10 USDC seat
            &30_000_000,  // 3 USDC instructor
            &2,           // min_seats = 2
            &cutoff,
        );

        let k1 = BytesN::from_array(&env, &[0x01u8; 32]);
        let k2 = BytesN::from_array(&env, &[0x02u8; 32]);
        assert_eq!(client.deposit_seat(&ws_id, &k1, &student1, &student1), 1);
        assert_eq!(client.deposit_seat(&ws_id, &k2, &student2, &student2), 2);

        // Finalize before cutoff MUST revert
        assert_eq!(client.try_finalize(&ws_id), Err(Ok(EscrowError::BeforeCutoff)));

        // Advance past cutoff -> late seat MUST revert PastCutoff
        env.ledger().with_mut(|li| {
            li.timestamp = cutoff + 1;
        });
        let late_key = BytesN::from_array(&env, &[0x03u8; 32]);
        assert_eq!(
            client.try_deposit_seat(&ws_id, &late_key, &student1, &student1),
            Err(Ok(EscrowError::PastCutoff))
        );

        // Finalize -> Confirmed: instructor gets 6 USDC, studio gets 14 USDC
        assert_eq!(client.finalize(&ws_id), WorkshopStatus::Confirmed);
        let tok = TokenClient::new(&env, &token_addr);
        assert_eq!(tok.balance(&instructor), 60_000_000);
        assert_eq!(tok.balance(&studio), 140_000_000);

        // Retry finalize MUST be a no-op
        assert_eq!(client.finalize(&ws_id), WorkshopStatus::Confirmed);
        assert_eq!(tok.balance(&instructor), 60_000_000);
        assert_eq!(tok.balance(&studio), 140_000_000);
        assert_eq!(tok.balance(&client.address), 0);

        // Refund on Confirmed workshop MUST revert NotCanceled
        assert_eq!(
            client.try_claim_refund(&ws_id, &k1),
            Err(Ok(EscrowError::NotCanceled))
        );
    }

    #[test]
    fn cancels_and_refunds_when_below_min_seats() {
        let (env, client, token_addr, studio, instructor, student1, _student2, _admin) = setup();
        let ws_id = BytesN::from_array(&env, &[2u8; 32]);
        let cutoff = env.ledger().timestamp() + 3600;

        client.create_workshop(
            &ws_id,
            &token_addr,
            &studio,
            &instructor,
            &100_000_000,
            &30_000_000,
            &2,
            &cutoff,
        );

        let k1 = BytesN::from_array(&env, &[0x11u8; 32]);
        assert_eq!(client.deposit_seat(&ws_id, &k1, &student1, &student1), 1);
        // Duplicate order key reverts
        assert_eq!(
            client.try_deposit_seat(&ws_id, &k1, &student1, &student1),
            Err(Ok(EscrowError::SeatAlreadyFunded))
        );

        env.ledger().with_mut(|li| {
            li.timestamp = cutoff + 1;
        });

        // Finalize -> Canceled: ZERO payout to studio or instructor
        assert_eq!(client.finalize(&ws_id), WorkshopStatus::Canceled);
        let tok = TokenClient::new(&env, &token_addr);
        assert_eq!(tok.balance(&instructor), 0);
        assert_eq!(tok.balance(&studio), 0);
        assert_eq!(tok.balance(&student1), 0);

        // Claim refund -> exact 10 USDC returned to student1
        assert_eq!(client.claim_refund(&ws_id, &k1), 100_000_000);
        assert_eq!(tok.balance(&student1), 100_000_000);

        // Double refund MUST revert AlreadyRefunded
        assert_eq!(
            client.try_claim_refund(&ws_id, &k1),
            Err(Ok(EscrowError::AlreadyRefunded))
        );

        // Retry finalize is still a no-op
        assert_eq!(client.finalize(&ws_id), WorkshopStatus::Canceled);
        assert_eq!(tok.balance(&instructor), 0);
        assert_eq!(tok.balance(&studio), 0);
        assert_eq!(tok.balance(&client.address), 0);
    }

    #[test]
    fn enforces_invalid_config_cutoff_boundary_and_locked_refund_address() {
        let (env, client, token_addr, studio, instructor, student1, student2, _admin) = setup();
        let ws_id = BytesN::from_array(&env, &[3u8; 32]);
        let now = env.ledger().timestamp();

        // Invalid configs rejected
        assert_eq!(
            client.try_create_workshop(&ws_id, &token_addr, &studio, &instructor, &100, &101, &1, &(now + 10)),
            Err(Ok(EscrowError::InvalidConfig))
        );
        assert_eq!(
            client.try_create_workshop(&ws_id, &token_addr, &studio, &instructor, &100, &30, &0, &(now + 10)),
            Err(Ok(EscrowError::InvalidConfig))
        );
        assert_eq!(
            client.try_create_workshop(&ws_id, &token_addr, &studio, &instructor, &100, &30, &1, &now),
            Err(Ok(EscrowError::InvalidCutoff))
        );

        let cutoff = now + 100;
        client.create_workshop(
            &ws_id,
            &token_addr,
            &studio,
            &instructor,
            &100_000_000,
            &30_000_000,
            &2,
            &cutoff,
        );

        // Exact cutoff timestamp: deposit allowed, finalize still blocked
        env.ledger().with_mut(|li| {
            li.timestamp = cutoff;
        });
        let k1 = BytesN::from_array(&env, &[0x21u8; 32]);
        // student1 pays, refund_address is locked to student2 (distinct)
        assert_eq!(client.deposit_seat(&ws_id, &k1, &student1, &student2), 1);
        assert_eq!(client.try_finalize(&ws_id), Err(Ok(EscrowError::BeforeCutoff)));

        // Advance 1s past cutoff -> cancels and refunds strictly to student2 (not payer student1)
        env.ledger().with_mut(|li| {
            li.timestamp = cutoff + 1;
        });
        assert_eq!(client.finalize(&ws_id), WorkshopStatus::Canceled);
        let tok = TokenClient::new(&env, &token_addr);
        let s2_before = tok.balance(&student2);
        assert_eq!(client.claim_refund(&ws_id, &k1), 100_000_000);
        assert_eq!(tok.balance(&student1), 0);
        assert_eq!(tok.balance(&student2), s2_before + 100_000_000);
        assert_eq!(tok.balance(&client.address), 0);
    }
}
