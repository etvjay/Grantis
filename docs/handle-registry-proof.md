# Permissionless On-Chain Handle Registry (`GrantisHandleRegistry`)

**Contract ID (Stellar Testnet):** `CAGACXQ3SF5DGSMDNTC7P4UI4RCSYGS724XRYAD7OHOQYTIHYSDP67MZ`
**WASM:** `5,017 bytes` optimized (hash `c339381d4710cb1f2e225d00c29eb1dc5377b8370eda334569e0548998180e65`)

No `OPERATOR_API_TOKEN` required. Any merchant can claim an unused handle using native Stellar auth (`owner.require_auth()`).

## Live On-Chain Proof

| Step | Tx / Result |
| --- | --- |
| `claim_handle("studio")` by `@studio` | [`a4e7523c...acdc`](https://stellar.expert/explorer/testnet/tx/a4e7523cdc8c2bd7bbd0ce92f027ff77a749aa2837400a7a3c27a7cff2a6acdc) |
| `claim_handle("pilot")` by `@pilot` (no operator token) | [`92e66576...6b67`](https://stellar.expert/explorer/testnet/tx/92e665763f736bfd70aa9a749480559fc12173a3204d8e802111b444bd0b6b67) |
| `resolve_handle("studio")` (`--send=no`) | Returns `owner`, `payout_account`, v2 `router_contract`, v2 `pass_contract`, `updated_at` |
| Squatting probe (`@pilot` tries `"studio"`) | Rejected **`Error(Contract, #2)`** (`HandleAlreadyTaken`) |

## Methods
- `claim_handle(handle, owner, payout_account, router_contract, pass_contract)` — permissionless, `owner.require_auth()`.
- `update_handle(handle, payout_account, router_contract, pass_contract)` — current `owner.require_auth()`.
- `transfer_handle(handle, new_owner)` — requires BOTH `previous_owner.require_auth()` and `new_owner.require_auth()`.
- `resolve_handle(handle)` — read-only on-chain resolution.
