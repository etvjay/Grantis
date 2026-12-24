# Grantis — `@pilot` Live End-to-End Sale & Members-Only Gate Receipt

Date: **2026-12-24**
Theme: **Stellar got connected** (`Circle CCTP V2` settles USDC on Stellar; `Axelar GMP` carries merchant-approved access back to Avalanche Fuji).
Deployed contracts left **unchanged** (`PaidGrantedPass`: `0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389`, `PaidGrantedRouter`: `CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD`).
All receipt tokens and private keys are redacted.

## Merchant Isolation Proof (`@studio` Unaffected)

| Merchant | Payout `G`-account | USDC Before | USDC After |
| --- | --- | --- | --- |
| `@studio` | `GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR` | `0.0000000` | **`0.0000000`** (unaffected) |
| `@pilot` | `GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5` | `0.0000000` | **`10.0000000`** (exact credit) |

## Live `@pilot` Settlement Trail (`Fuji 1 → Stellar 27`)

- **Invoice `M`-address (tag `101`):** `MDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMEAAAAAAAAAAAMWLDS`
- **Fuji native USDC approve (`10000000`):** [`0x12c4e4951d9d121a6ee9ba5d298c0bab390012b7836749b674134902a90ca42b`](https://testnet.snowtrace.io/tx/0x12c4e4951d9d121a6ee9ba5d298c0bab390012b7836749b674134902a90ca42b)
- **Fuji `depositForBurnWithHook` (`1 → 27`, finality `2000`):** [`0x7fcbebc8ab22dc1ccc0bcad1cbf035e01cff2940664ccd9e5561808baba48d84`](https://testnet.snowtrace.io/tx/0x7fcbebc8ab22dc1ccc0bcad1cbf035e01cff2940664ccd9e5561808baba48d84)
- **Circle Iris Sandbox V2 attestation:** `status: "complete"`, `minimumFee: 0`
- **Stellar `CctpForwarder.mint_and_forward`:** [`e3c3fb5d7ef9440db59cb5c8cb851afcd066f94c6bed5ad8ce90710ebd899793`](https://stellar.expert/explorer/testnet/tx/e3c3fb5d7ef9440db59cb5c8cb851afcd066f94c6bed5ad8ce90710ebd899793)

## Live Members-Only Resource Gate (`GET /v1/members/pilot/resource`, Fuji block `63220118`)

Possession of a receipt token alone **never** grants access. The endpoint checks `PaidGrantedPass.getPass(wallet)` directly on Avalanche Fuji:

| Request | HTTP Status | Result |
| --- | --- | --- |
| Receipt token header only (no wallet) | **`400`** | `valid_buyer_wallet_required` |
| Unpaid wallet (`0x0000...dEaD`) | **`403`** | `pass_required` (`Active 30-day Fuji pass required. Possession of a receipt link does not grant access.`) |
| Active pass wallet (`0xf9da805f3d04A0E65B8FAbA6809C69311eE6017a`) | **`200`** | `granted: true`, `expiresAt: "2027-01-23T21:49:26.000Z"`, unlocked `@pilot Members-Only Access Hub` |

## Operator Feedback Placeholder (External Human Pilot)

- **Time to access (automated testnet leg):** ~30s–2m depending on Circle Iris attestation finality.
- **Manual interventions:** `1` (explicit merchant approval before pass grant).
- **Would you use this instead of manual reconciliation?:** *Pending external human `@pilot` operator response.*
