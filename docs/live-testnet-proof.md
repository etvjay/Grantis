# Paid → Granted — Live Testnet Proof Receipt

Date: **2026-12-24**
Core invariant demonstrated: **Paid is not granted.** Both legs executed live on Avalanche Fuji (`43113`) and Stellar Testnet (`Test SDF Network ; September 2015`) with independent on-chain evidence and zero mocks.

## Deployed & Peer-Bound Contracts

| Component | Network | Address / ID | Evidence |
| --- | --- | --- | --- |
| `PaidGrantedPass` | Avalanche Fuji (`43113`) | [`0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389`](https://testnet.snowtrace.io/address/0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389) | Deploy tx [`0xbfca8fad...3fb22`](https://testnet.snowtrace.io/tx/0xbfca8fadfb265b9aca67f9072105d045f66033da297498cb2a46efee7ad3fb22) · `configureTrustedRouter` tx [`0xffa17f0d...976f2`](https://testnet.snowtrace.io/tx/0xffa17f0d09830c4c7cbbbf1d9601cdf5e88bb43237521b10f455b4a6d08976f2) (block `63217878`) |
| `PaidGrantedRouter` | Stellar Testnet | [`CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`](https://stellar.expert/explorer/testnet/contract/CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD) | Upload tx [`181afeb3...562af`](https://stellar.expert/explorer/testnet/tx/181afeb366736ddac9632eda63c5e672c2e3233209980558ae1aafe3bb3562af) · Deploy tx [`12d6d4fd...48622`](https://stellar.expert/explorer/testnet/tx/12d6d4fd76cb2a1ac50548250607e1e6ab5cb49ea704d57fdd2edb530c648622) · `initialize` tx [`886754fa...219d`](https://stellar.expert/explorer/testnet/tx/886754facc3e897f832358ac09fe91191da2fe8aafa1f5ccf20f1207b2ad219d) |
| Shared `routeHash` | Both | `0xbbeef3e9c69438532cb7fbf05979ad885a6f5f9d77e2f9e6199e49cd917d35c5` | Exact match across Fuji `expectedRouteHash()`, Stellar `get_config`, and `packages/protocol` |
| `@studio` payout `G`-account | Stellar Testnet | `GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR` | Native USDC trustline tx [`cffd99e8...55f0`](https://stellar.expert/explorer/testnet/tx/cffd99e89b20c06c77770fbe00c9768816afe2a3472c808e0f6bbca5717755f0) |
| `@pilot` payout `G`-account | Stellar Testnet | `GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5` | Native USDC trustline tx [`118389ab...21b0`](https://stellar.expert/explorer/testnet/tx/118389ab7d835b2fb9b4e005b2991f3da1186f5e9f15940ae1e9dd77626021b0) · Registered in live Neon Postgres `merchants` (v1) |
| Neon Postgres | `aws-us-east-2` | Project `wispy-haze-04230548` | Migrations `001`–`004` applied (`approval_challenges`, `cursors`, `delegation_policies`, `grant_attempts`, `merchant_versions`, `merchants`, `orders`, `siwe_nonces`) |

## Leg 1 — Settlement (Avalanche Fuji → Stellar Testnet via Circle CCTP V2 Standard Transfer)

- **Invoice `M`-address (tag `1`):** `MARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYAAAAAAAAAAAAGUJ2`
- **Fuji native USDC approve tx (`10000000`):** [`0x4c0772135f41c0bc6b1cba3d3d7a6fc14032afc2c132f5d17ef6dccbff8ad253`](https://testnet.snowtrace.io/tx/0x4c0772135f41c0bc6b1cba3d3d7a6fc14032afc2c132f5d17ef6dccbff8ad253)
- **Fuji `depositForBurnWithHook` tx (domain `1 → 27`, finality `2000`):** [`0x99d7a5ea38a68fdd2a133d72d28644ec1a1d5e4108fc51e5d1f5c7cb5b430f40`](https://testnet.snowtrace.io/tx/0x99d7a5ea38a68fdd2a133d72d28644ec1a1d5e4108fc51e5d1f5c7cb5b430f40)
- **Circle Iris nonce:** `0x31edca2777d2b0574796a260d8a46f8763eb033e48e46723d1d1e4c15a37e155`
- **Stellar `CctpForwarder.mint_and_forward` tx:** [`5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257`](https://stellar.expert/explorer/testnet/tx/5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257) (ledger `6425048`, closed `2026-12-24T21:48:19Z`)
- **Verified SAC transfer event:** `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ` → `GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR`, `amount: 100000000`, `to_muxed_id: 1`
- **Horizon USDC balance after credit:** `10.0000000`
- **Canonical `settlementRef`:** `0xafb3c641debfc2165e35cffad11ee78f79a42ec93286286aa11ae23f53357ffc`

## Leg 2 — Fulfillment (Stellar Testnet → Avalanche Fuji via Axelar GMP)

- **Stellar `PaidGrantedRouter.approve_and_dispatch` tx (`5 XLM` gas paid + gateway call in one tx):**
  - Stellar Expert: [`533d4753cc19b21f86522cde4a505c3dd3f0b6905d95ae5d2254e611410e4ed2`](https://stellar.expert/explorer/testnet/tx/533d4753cc19b21f86522cde4a505c3dd3f0b6905d95ae5d2254e611410e4ed2)
  - Axelarscan GMP: [`533d4753cc19b21f86522cde4a505c3dd3f0b6905d95ae5d2254e611410e4ed2`](https://testnet.axelarscan.io/gmp/533d4753cc19b21f86522cde4a505c3dd3f0b6905d95ae5d2254e611410e4ed2)
- **Payload hash:** `692ea894caa2a1c8492a27ddef348a81e96478e976934750f104e911b56d8ae7`
- **Live Fuji `PaidGrantedPass.getPass` before grant (block `63217896`):** `active: false`, `expiresAt: 0`
- **Live Fuji `PaidGrantedPass.getPass` after grant (block `63217975`):** `active: true`, `expiresAt: 1800740966` (`2027-01-23T21:49:26.000Z`)
- **Live Fuji `getOrderGrant` (checked at block `63218106`):** `exists: true`, `beneficiary: 0xf9da805f3d04A0E65B8FAbA6809C69311eE6017a`, `durationSeconds: 2592000`, `grantedAt: 1798148966`, `expiresAt: 1800740966` (exact 30-day delta)

## Duplicate-Delivery Prevention Proof

- **On-chain Stellar router (`get_dispatched`):** returned stored record (`dispatched_at: 1798148919`, `payload_hash: 692ea894caa2a1c8492a27ddef348a81e96478e976934750f104e911b56d8ae7`).
- **Duplicate `approve_and_dispatch` simulation (`--send=no`):** rejected with `HostError: Error(Contract, #5)` (`RouterError::OrderAlreadyDispatched`).
- **On-chain Fuji receiver (`PaidGrantedPass.sol`):** covered by `testDuplicateOrderIsNoOpAndPreservesExpiry` and `testConflictingDuplicateOrderReverts` in `forge test`.

## Live Outbound Round-Trip (Stellar Testnet `27` → Avalanche Fuji `1` via Circle CCTP V2)

- **Stellar native USDC SAC approve tx (`100000000`):** [`9be1f7467f85f242affbd521cbc07240c989559772f3685b7eac3222e36ef1be`](https://stellar.expert/explorer/testnet/tx/9be1f7467f85f242affbd521cbc07240c989559772f3685b7eac3222e36ef1be)
- **Stellar `TokenMessengerMinter.deposit_for_burn` tx (domain `27 → 1`, finality `2000`):** [`247f5449df68e9c1404f6739aeed7186b51998f7df269b2700a084971cbd7dd2`](https://stellar.expert/explorer/testnet/tx/247f5449df68e9c1404f6739aeed7186b51998f7df269b2700a084971cbd7dd2)
- **Circle Iris V2 attestation (`/v2/messages/27`):** `complete` (`minimumFee: 0`)
- **Avalanche Fuji `MessageTransmitterV2.receiveMessage` tx:** [`0x610084333404484f34b91b550bec0c5ea4524c8470e90892faf273852cf9ec70`](https://testnet.snowtrace.io/tx/0x610084333404484f34b91b550bec0c5ea4524c8470e90892faf273852cf9ec70)
- **Fuji native USDC balance after round-trip:** `20000000` (`20.000000` USDC — exact full round-trip with zero loss)

## Automated Checks Summary

- `packages/protocol`: **9/9** passed
- `services/api`: **6/6** passed
- `services/workers`: **6/6** passed
- `contracts/avalanche-pass`: **9/9** Forge tests passed
- `contracts/stellar-router`: **3/3** Cargo tests passed; `paid_granted_router.wasm` (`9,613 bytes`)
- `apps/web`: TypeScript check + Vite production build passed
