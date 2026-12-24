# Day 1 Live Verification Report

**Date:** 2026-12-24  
**Scope:** Verify live Circle CCTP (Avalanche Fuji → Stellar Testnet) and Axelar GMP (Stellar Testnet → Avalanche Fuji) registries before scaffolding contracts or funding accounts.

## Result Summary

All public registry values in `RESOURCE.md` Section 2 **match the live upstream sources** as of 2026-12-24. No testnet rotations or address mismatches were found.

| Item | Verified Value | Status vs `RESOURCE.md` | Source |
| --- | --- | --- | --- |
| Avalanche Fuji chain ID | `43113` | Match | N07 |
| CCTP domains | `1 → 27` (Fuji → Stellar) | Match | N03 |
| Fuji native USDC | `0x5425890298aed601595a70AB815c96711a31Bc65` (6 decimals) | Match | N04 |
| Stellar Testnet native USDC | `USDC-GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` (7 decimals) | Match | N04 |
| Fuji `TokenMessengerV2` | `0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA` | Match | N05 |
| Fuji `MessageTransmitterV2` | `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275` | Match (newly recorded) | N05 |
| Fuji `TokenMinterV2` | `0xb43db544E2c27092c107639Ad201b3dEfAbcF192` | Match (newly recorded) | N05 |
| Stellar `TokenMessengerMinter` | `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` | Match (newly recorded) | N06 |
| Stellar `MessageTransmitter` | `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY` | Match (newly recorded) | N06 |
| Stellar `CctpForwarder` | `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ` | Match | N06 |
| Circle Iris sandbox host | `https://iris-api-sandbox.circle.com` | Match | P01 |
| Axelar source → dest `axelarId` | `stellar-2026-q1-2` → `Avalanche` | Match | N07, G06 |
| Axelar Stellar gateway | `CB2JYOOZPHO43R57TC5PXV22QICKIDC5NKRF62BZG2J6JYFUIQPIAYY3` (v1.1.2) | Match | N07, G06 |
| Axelar Stellar gas service | `CCLZOCGHHC6F6JCZHEUP53LDQHRBPPCNRYXOVFZFS3O63OGRC47CKCGV` (v1.1.2) | Newly recorded | N07, G06 |
| Axelar Stellar XLM token | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` | Newly recorded | G06 |
| Axelar Fuji gateway | `0xC249632c2D40b9001FE907806902f63038B737Ab` (v6.5) | Match | N07 |
| Axelar Fuji gas service | `0xbE406F0189A0B4cf3A05C286473D23791Dd44Cc6` | Newly recorded | N07 |

## Critical Implementation Gotchas Confirmed

1. **`test-avalanche` trap in Axelar `testnet.json`:** Both `chains.avalanche` and `chains.test-avalanche` report `chainId: 43113`, but `test-avalanche` uses an amplifier test gateway (`0x14213B104d2D897cFeE3767F24277771C8e6B702`). Always select `chains.avalanche` (`axelarId: "Avalanche"`, gateway `0xC249632c2D40b9001FE907806902f63038B737Ab`).
2. **Case-sensitive `axelarId` mismatch in Axelar CLI docs:** `docs.axelar.dev/gmp/integrations/stellar/gmp-messages` shows `--destination_chain avalanche` (lowercase) in an example snippet, whereas `testnet.json` defines `axelarId: "Avalanche"`. Use `"Avalanche"`.
3. **Circle hosted Forwarding Service is NOT supported on Stellar:** Domain `27` is marked `Standard Transfer: ✅`, `Fast Transfer: N/A`, `Upfront fees: ❌`, `Forwarding Service: ❌`. Our own funded Stellar relayer must call `CctpForwarder.mint_and_forward(message, attestation)`.
4. **Iris returns `null` address fields for Stellar CCTP messages:** Per Circle docs (`P01`), `GET /v2/messages/1?transactionHash=<burn_tx>` returns `null` for `sender`, `recipient`, `destinationCaller`, `burnToken`, `mintRecipient`, `messageSender`, and `hookData` inside `decodedMessage` / `decodedMessageBody`. Parse the raw hex `message` bytes directly to validate routing, forwarder binding, and hook payload.
5. **Exact `CctpForwarder` event shape (from `circlefin/stellar-cctp@0bf04fb3`):**
   - Method: `mint_and_forward(e: &Env, message: Bytes, attestation: Bytes)`
   - Emits topics: `["mint_and_forward"]`
   - Emits data: `[forward_recipient: MuxedAddress, token: Address, amount: i128]`
6. **Hook data encoding:** Bytes `0–23` zeros, `24–27` `u32 BE` version `0`, `28–31` `u32 BE` byte length `L` of UTF-8 strkey, `32..(32+L-1)` UTF-8 strkey (`G...`, `M...`, or `C...` — never `W...`).
7. **Rust/Soroban SDK pin (from Axelar G06):**
   - `stellar-axelar-std = { version = "2.0.1", features = ["derive"] }` (re-exports `soroban-sdk` 25)
   - `stellar-axelar-gateway = { version = "2.0.1", features = ["library"] }`
   - `stellar-axelar-gas-service = { version = "2.0.1", features = ["library"] }`
   - Requires Rust `>= 1.84` and target `wasm32v1-none`.

## Local Machine Toolchain Status

Checked and updated on 2026-12-24:

- **Installed:**
  - `git` 2.43.0
  - `node` v24.24.0
  - `pnpm` 12.30.1 (via Corepack)
  - `rustc` 1.101.0 / `cargo` 1.101.0 with `wasm32v1-none` target (`~/.cargo/bin`)
  - `stellar` 30.1.0 / `stellar-xdr` 30.0.0 (`~/.local/bin/stellar`)
  - Foundry `v1.11.0`: `forge`, `cast`, `anvil`, `chisel`, `solar` (`~/.foundry/bin`)
- **Derived Stellar Testnet USDC SAC ID:** `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` (recorded in `config/networks/testnet.json`)
- **Still missing:** `docker` (and local `postgres`/`psql`) — needed only for running the local Compose database / Stellar Quickstart container.

## Remaining Day 1 Actions

- Set up PostgreSQL (install locally or use a hosted/test database) when bringing up `services/api` and `services/workers`.
- Generate/fund testnet accounts (deployer, studio payout with USDC trustline, Stellar fee payer, Fuji buyer with AVAX + native test USDC).
- Test both legs separately before integrating.
