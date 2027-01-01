# Grantis — Privacy Model, Data Map & Decision Gate

## Core Distinction: Public Testnet Route vs. Private Membership Track

1. **Public Testnet Route (Current Deployed Demo):**
   - Does **not** provide confidential payments or a private membership roster.
   - Everything in the app is public on Stellar, in `GrantisStudio`: each order's wallets, pass, amount, decision and visits; a studio's page, team names and cuts; and a buyer's ID with the list of wallets linked to it. Linking wallets tells everyone they belong to one person, and that can't be untold.
   - Plain escrow orders are public too: the buyer's wallet, the studio, the amount, the decision, and the pass with its end date.
   - Entry codes are signed on the holder's device. The key that signs them stays in that browser, and the door's camera picture never leaves the device.
   - For the older non-escrow orders, visible on public ledgers: the `10 USDC` Fuji burn, merchant destination and amount in the Stellar `CctpForwarder` event, Axelar GMP payload, and the beneficiary address + `30-day` expiry on Avalanche Fuji.
   - A Stellar `M`-address contains the underlying `G`-account plus an invoice tag — it separates invoices, it does **not** anonymize them.
   - **Notice shown in the checkout, above the pay button:** *"This will be public. Anyone who knows your wallet can see what you paid, to which studio, and your pass."* The connect screen says the same about connecting, and the ID page says it about linked wallets. All of them link to [What's public](https://usegrantis.vercel.app/docs/privacy).
2. **Private Membership Track (`services/api/src/privateCredential.ts`): built and tested, but not connected to any page or API route.**
   - Uses off-chain **Ed25519 holder-bound credentials** instead of publishing a wallet-to-pass mapping on-chain.
   - Credential embeds only `{ version, credentialId, merchantHandle, holderPublicKeyPem, issuedAt, expiresAt }` — zero payment wallet, email, or invoice tag.
   - Resource access verifies a fresh single-use server nonce signature (anti-replay), merchant signature, exact `merchantHandle`, expiry, and revocation list.
   - *Limitation:* hides the membership roster, not public payment timing/amounts. Payment privacy itself (e.g., Stellar Private Payments preview) is deferred unless a merchant demonstrates real need.

## Merchant Decision Gate

Before onboarding any merchant to the public route, ask:

> **"Would public knowledge that a wallet belongs to your membership harm the buyer?"**

If **yes**, do **not** run that use case on the public wallet-addressed Fuji pass route. Use off-chain holder-bound credentials (private membership track) or selective disclosure instead, and evaluate payment visibility separately.

## Off-Chain Data Map (Never Required On-Chain)

| Data Category | Purpose | Owner | Permitted Roles | Service Providers | Retention | Deletion (incl. Backups) |
| --- | --- | --- | --- | --- | --- | --- |
| Wallet-to-order mappings (`orders`) | Invoice matching, recovery, dispute resolution | Merchant | Assigned merchant operator, recovery worker | Neon Postgres (`aws-us-east-2`), API host | Active pass + 90 days | Delete row via operator DB action; expires from automated Neon backups per retention window |
| Gas use (`gas_use`) | Daily limits on the gas Grantis pays for buyers | App operator | Infrastructure admin | Neon Postgres | 30 days | Deleted by the scheduled sweep. Holds wallet addresses, order numbers and counts |
| Payments sent for buyers (`gas_travel`) | Sends each signed payment once, and finishes ones whose buyer closed the page | App operator | Infrastructure admin | Neon Postgres | 30 days | Deleted by the scheduled sweep. Holds transaction hashes and order numbers, not signatures |
| IP & HTTP access logs | Abuse prevention, uptime debugging | App operator | Infrastructure admin | Hosting / reverse proxy | 14 days rolling | Auto-rotated; no session tokens or receipt tokens logged |
| Operator audit records (`grant_attempts`, `merchant_versions`) | Prove who approved a grant or rotated a route | Merchant / app operator | Merchant admin, auditor | Neon Postgres | 1 year | Redact wallet identifier on valid request while preserving aggregate event count |
| Merchant research notes & interviews | Pilot evaluation | Product team | Research owner | Local encrypted storage | Until synthesis complete | Delete raw notes; keep anonymized findings only |

## Secrets & Headers

- `Cache-Control: no-store` and `Referrer-Policy: no-referrer` are set on all API responses.
- Buyer SIWE sessions use `HttpOnly; SameSite=Strict` cookies (`grantis_sess`) hashed with SHA-256 in server memory, invalidated immediately on `POST /v1/auth/logout`.
- Receipt tokens, private keys, database URLs, and session tokens never appear in Git history, on-chain fields, or logs.

## What Can vs. Cannot Be Deleted

- **Can be deleted:** Off-chain order mappings, SIWE nonces/sessions, merchant records, access logs, and research notes (subject to backup rotation).
- **Cannot be recalled:** Any transaction, event, `M`-address, or pass grant already written to public Avalanche Fuji or Stellar Testnet ledgers.

## GDPR Assessment Checklist (Before Real Users)

- **Roles:** Merchant = data controller for buyer membership; Grantis host = processor (or joint controller depending on contract).
- **Lawful basis:** Contract performance for order fulfillment; legitimate interest for security/fraud logs.
- **Rights:** Access, correction, erasure (off-chain records only; public chain caveat disclosed upfront), portability, and objection.
- **DPIA:** Required if a merchant's membership list reveals sensitive attributes or if real-money scale increases correlation risk.
- **Privacy contact:** Publish a real operator contact email before accepting any non-demo users.
