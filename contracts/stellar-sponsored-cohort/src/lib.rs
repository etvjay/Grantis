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
pub enum CohortStatus {
    Open = 0,
    Confirmed = 1,
    Canceled = 2,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum SeatOutcome {
    Funded = 0,
    PaidToStudio = 1,
    Refunded = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cohort {
    pub token: Address,
    pub sponsor: Address,
    pub studio: Address,
    pub student_share: i128,
    pub sponsor_share: i128,
    pub budget_remaining: i128,
    pub min_seats: u32,
    pub funded_seats: u32,
    pub cutoff_ts: u64,
    pub status: CohortStatus,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CohortSeat {
    pub student_refund: Address,
    pub student_paid: i128,
    pub sponsor_reserved: i128,
    pub outcome: SeatOutcome,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Cohort(BytesN<32>),
    NullifierUsed(BytesN<32>, BytesN<32>),
    Seat(BytesN<32>, BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum CohortError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    CohortAlreadyExists = 3,
    CohortNotFound = 4,
    InvalidConfig = 5,
    InvalidCutoff = 6,
    NotOpen = 7,
    PastCutoff = 8,
    BeforeCutoff = 9,
    NullifierAlreadyUsed = 10,
    InsufficientSponsorBudget = 11,
    SeatAlreadyExists = 12,
    SeatNotFound = 13,
    NotFinalized = 14,
    ArithmeticOverflow = 15,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CohortFinalized {
    #[topic]
    pub cohort_id: BytesN<32>,
    pub status: u32,
    pub funded_seats: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CohortSeatSettled {
    #[topic]
    pub cohort_id: BytesN<32>,
    #[topic]
    pub order_key: BytesN<32>,
    pub outcome: u32,
    pub amount_out: i128,
}

fn require_admin(env: &Env) -> Result<Address, CohortError> {
    let admin: Address = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(CohortError::NotInitialized)?;
    admin.require_auth();
    Ok(admin)
}

#[contract]
pub struct GrantisSponsoredCohort;

#[contractimpl]
impl GrantisSponsoredCohort {
    pub fn initialize(env: Env, admin: Address) -> Result<(), CohortError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(CohortError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    pub fn create_cohort(
        env: Env,
        cohort_id: BytesN<32>,
        token: Address,
        sponsor: Address,
        studio: Address,
        student_share: i128,
        sponsor_share: i128,
        sponsor_budget: i128,
        min_seats: u32,
        cutoff_ts: u64,
    ) -> Result<(), CohortError> {
        require_admin(&env)?;
        sponsor.require_auth();

        if student_share <= 0
            || sponsor_share <= 0
            || sponsor_budget < sponsor_share
            || min_seats == 0
        {
            return Err(CohortError::InvalidConfig);
        }
        if cutoff_ts <= env.ledger().timestamp() {
            return Err(CohortError::InvalidCutoff);
        }

        let key = DataKey::Cohort(cohort_id);
        if env.storage().persistent().has(&key) {
            return Err(CohortError::CohortAlreadyExists);
        }

        token::Client::new(&env, &token).transfer(
            &sponsor,
            &env.current_contract_address(),
            &sponsor_budget,
        );

        let cohort = Cohort {
            token,
            sponsor,
            studio,
            student_share,
            sponsor_share,
            budget_remaining: sponsor_budget,
            min_seats,
            funded_seats: 0,
            cutoff_ts,
            status: CohortStatus::Open,
        };
        env.storage().persistent().set(&key, &cohort);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
        Ok(())
    }

    /// Counts toward `min_seats` ONLY when both student share and sponsor share are funded.
    pub fn fund_seat(
        env: Env,
        cohort_id: BytesN<32>,
        order_key: BytesN<32>,
        nullifier: BytesN<32>,
        student: Address,
        refund_address: Address,
    ) -> Result<u32, CohortError> {
        student.require_auth();

        let cohort_key = DataKey::Cohort(cohort_id.clone());
        let mut cohort: Cohort = env
            .storage()
            .persistent()
            .get(&cohort_key)
            .ok_or(CohortError::CohortNotFound)?;

        if cohort.status != CohortStatus::Open {
            return Err(CohortError::NotOpen);
        }
        if env.ledger().timestamp() > cohort.cutoff_ts {
            return Err(CohortError::PastCutoff);
        }

        let nullifier_key = DataKey::NullifierUsed(cohort_id.clone(), nullifier);
        if env.storage().persistent().has(&nullifier_key) {
            return Err(CohortError::NullifierAlreadyUsed);
        }

        let seat_key = DataKey::Seat(cohort_id, order_key);
        if env.storage().persistent().has(&seat_key) {
            return Err(CohortError::SeatAlreadyExists);
        }

        if cohort.budget_remaining < cohort.sponsor_share {
            return Err(CohortError::InsufficientSponsorBudget);
        }

        token::Client::new(&env, &cohort.token).transfer(
            &student,
            &env.current_contract_address(),
            &cohort.student_share,
        );

        cohort.budget_remaining = cohort
            .budget_remaining
            .checked_sub(cohort.sponsor_share)
            .ok_or(CohortError::InsufficientSponsorBudget)?;
        cohort.funded_seats = cohort
            .funded_seats
            .checked_add(1)
            .ok_or(CohortError::ArithmeticOverflow)?;

        let seat = CohortSeat {
            student_refund: refund_address,
            student_paid: cohort.student_share,
            sponsor_reserved: cohort.sponsor_share,
            outcome: SeatOutcome::Funded,
        };

        env.storage().persistent().set(&nullifier_key, &true);
        env.storage().persistent().set(&seat_key, &seat);
        env.storage().persistent().set(&cohort_key, &cohort);
        env.storage()
            .persistent()
            .extend_ttl(&nullifier_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&cohort_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        Ok(cohort.funded_seats)
    }

    /// Permissionless after cutoff; idempotent retry returns existing decision.
    pub fn finalize(env: Env, cohort_id: BytesN<32>) -> Result<CohortStatus, CohortError> {
        let cohort_key = DataKey::Cohort(cohort_id.clone());
        let mut cohort: Cohort = env
            .storage()
            .persistent()
            .get(&cohort_key)
            .ok_or(CohortError::CohortNotFound)?;

        if cohort.status != CohortStatus::Open {
            return Ok(cohort.status);
        }
        if env.ledger().timestamp() <= cohort.cutoff_ts {
            return Err(CohortError::BeforeCutoff);
        }

        cohort.status = if cohort.funded_seats >= cohort.min_seats {
            CohortStatus::Confirmed
        } else {
            CohortStatus::Canceled
        };

        env.storage().persistent().set(&cohort_key, &cohort);
        env.storage()
            .persistent()
            .extend_ttl(&cohort_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        CohortFinalized {
            cohort_id,
            status: cohort.status as u32,
            funded_seats: cohort.funded_seats,
        }
        .publish(&env);

        Ok(cohort.status)
    }

    /// Settles one seat against the finalized cohort decision. Idempotent on retry.
    pub fn settle_seat(
        env: Env,
        cohort_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Result<SeatOutcome, CohortError> {
        let cohort_key = DataKey::Cohort(cohort_id.clone());
        let mut cohort: Cohort = env
            .storage()
            .persistent()
            .get(&cohort_key)
            .ok_or(CohortError::CohortNotFound)?;

        if cohort.status == CohortStatus::Open {
            return Err(CohortError::NotFinalized);
        }

        let seat_key = DataKey::Seat(cohort_id.clone(), order_key.clone());
        let mut seat: CohortSeat = env
            .storage()
            .persistent()
            .get(&seat_key)
            .ok_or(CohortError::SeatNotFound)?;

        if seat.outcome != SeatOutcome::Funded {
            return Ok(seat.outcome);
        }

        let token_client = token::Client::new(&env, &cohort.token);
        let amount_out = if cohort.status == CohortStatus::Confirmed {
            let total = seat
                .student_paid
                .checked_add(seat.sponsor_reserved)
                .ok_or(CohortError::ArithmeticOverflow)?;
            seat.outcome = SeatOutcome::PaidToStudio;
            token_client.transfer(&env.current_contract_address(), &cohort.studio, &total);
            total
        } else {
            seat.outcome = SeatOutcome::Refunded;
            cohort.budget_remaining = cohort
                .budget_remaining
                .checked_add(seat.sponsor_reserved)
                .ok_or(CohortError::ArithmeticOverflow)?;
            token_client.transfer(
                &env.current_contract_address(),
                &seat.student_refund,
                &seat.student_paid,
            );
            seat.student_paid
        };

        env.storage().persistent().set(&seat_key, &seat);
        env.storage().persistent().set(&cohort_key, &cohort);
        env.storage()
            .persistent()
            .extend_ttl(&seat_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .persistent()
            .extend_ttl(&cohort_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        CohortSeatSettled {
            cohort_id,
            order_key,
            outcome: seat.outcome as u32,
            amount_out,
        }
        .publish(&env);

        Ok(seat.outcome)
    }

    pub fn withdraw_unused_budget(env: Env, cohort_id: BytesN<32>) -> Result<i128, CohortError> {
        let cohort_key = DataKey::Cohort(cohort_id);
        let mut cohort: Cohort = env
            .storage()
            .persistent()
            .get(&cohort_key)
            .ok_or(CohortError::CohortNotFound)?;

        if cohort.status == CohortStatus::Open {
            return Err(CohortError::NotFinalized);
        }

        let amount = cohort.budget_remaining;
        cohort.budget_remaining = 0;
        env.storage().persistent().set(&cohort_key, &cohort);
        env.storage()
            .persistent()
            .extend_ttl(&cohort_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);

        if amount > 0 {
            token::Client::new(&env, &cohort.token).transfer(
                &env.current_contract_address(),
                &cohort.sponsor,
                &amount,
            );
        }
        Ok(amount)
    }

    pub fn get_cohort(env: Env, cohort_id: BytesN<32>) -> Option<Cohort> {
        env.storage().persistent().get(&DataKey::Cohort(cohort_id))
    }

    pub fn get_seat(
        env: Env,
        cohort_id: BytesN<32>,
        order_key: BytesN<32>,
    ) -> Option<CohortSeat> {
        env.storage()
            .persistent()
            .get(&DataKey::Seat(cohort_id, order_key))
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
        GrantisSponsoredCohortClient<'static>,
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
        let sponsor = Address::generate(&env);
        let studio = Address::generate(&env);
        let s1 = Address::generate(&env);
        let s2 = Address::generate(&env);
        let sac_admin = Address::generate(&env);
        let token_addr = env
            .register_stellar_asset_contract_v2(sac_admin)
            .address();

        let contract_id = env.register(GrantisSponsoredCohort, ());
        let client = GrantisSponsoredCohortClient::new(&env, &contract_id);
        client.initialize(&admin);

        let sac = StellarAssetClient::new(&env, &token_addr);
        sac.mint(&sponsor, &100_000_000); // 10 USDC budget (2 seats)
        sac.mint(&s1, &50_000_000); // 5 USDC
        sac.mint(&s2, &50_000_000); // 5 USDC

        (env, client, token_addr, sponsor, studio, s1, s2)
    }

    #[test]
    fn two_sponsored_seats_confirm_pay_20_to_studio_and_retry_is_noop() {
        let (env, client, token_addr, sponsor, studio, s1, s2) = setup();
        let cid = BytesN::from_array(&env, &[1u8; 32]);
        let cutoff = env.ledger().timestamp() + 3600;

        client.create_cohort(
            &cid,
            &token_addr,
            &sponsor,
            &studio,
            &50_000_000,
            &50_000_000,
            &100_000_000,
            &2,
            &cutoff,
        );

        let k1 = BytesN::from_array(&env, &[0x01u8; 32]);
        let k2 = BytesN::from_array(&env, &[0x02u8; 32]);
        let n1 = BytesN::from_array(&env, &[0xa1u8; 32]);
        let n2 = BytesN::from_array(&env, &[0xa2u8; 32]);
        assert_eq!(client.fund_seat(&cid, &k1, &n1, &s1, &s1), 1);
        assert_eq!(client.fund_seat(&cid, &k2, &n2, &s2, &s2), 2);

        env.ledger().with_mut(|li| {
            li.timestamp = cutoff + 1;
        });

        assert_eq!(client.finalize(&cid), CohortStatus::Confirmed);
        assert_eq!(client.settle_seat(&cid, &k1), SeatOutcome::PaidToStudio);
        assert_eq!(client.settle_seat(&cid, &k2), SeatOutcome::PaidToStudio);
        // Retry settlement is a no-op
        assert_eq!(client.settle_seat(&cid, &k1), SeatOutcome::PaidToStudio);

        let tok = TokenClient::new(&env, &token_addr);
        assert_eq!(tok.balance(&studio), 200_000_000);
        assert_eq!(tok.balance(&client.address), 0);
    }

    #[test]
    fn one_sponsored_seat_cancels_refunds_5_and_restores_5_to_sponsor() {
        let (env, client, token_addr, sponsor, studio, s1, _s2) = setup();
        let cid = BytesN::from_array(&env, &[2u8; 32]);
        let cutoff = env.ledger().timestamp() + 3600;

        client.create_cohort(
            &cid,
            &token_addr,
            &sponsor,
            &studio,
            &50_000_000,
            &50_000_000,
            &50_000_000, // 5 USDC budget
            &2,          // min 2 seats
            &cutoff,
        );

        let k1 = BytesN::from_array(&env, &[0x11u8; 32]);
        let n1 = BytesN::from_array(&env, &[0xb1u8; 32]);
        assert_eq!(client.fund_seat(&cid, &k1, &n1, &s1, &s1), 1);

        env.ledger().with_mut(|li| {
            li.timestamp = cutoff + 1;
        });

        assert_eq!(client.finalize(&cid), CohortStatus::Canceled);
        assert_eq!(client.settle_seat(&cid, &k1), SeatOutcome::Refunded);
        // Retry settlement is a no-op
        assert_eq!(client.settle_seat(&cid, &k1), SeatOutcome::Refunded);

        let tok = TokenClient::new(&env, &token_addr);
        assert_eq!(tok.balance(&s1), 50_000_000);
        assert_eq!(tok.balance(&studio), 0);
        assert_eq!(client.withdraw_unused_budget(&cid), 50_000_000);
        assert_eq!(tok.balance(&sponsor), 100_000_000);
        assert_eq!(tok.balance(&client.address), 0);
    }
}
