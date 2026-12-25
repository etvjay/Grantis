# Multi-Chain CCTP V2 Live Progress (Ethereum Sepolia + Base Sepolia)

## 1. Ethereum Sepolia (`11155111`, domain `0 → 27`) — Burn Live, Awaiting Finality
- **Invoice `M`-address (`@studio`, tag `201`):** `MARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYAAAAAAAAAAAZHWMK`
- **USDC Approve (`10.000000`):** [`0x15246915e4f1e0f2e9b9a1cf02e3fd4f2f12663ebed88654f516c48feafd13f4`](https://sepolia.etherscan.io/tx/0x15246915e4f1e0f2e9b9a1cf02e3fd4f2f12663ebed88654f516c48feafd13f4)
- **CCTP V2 `depositForBurnWithHook`:** [`0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c`](https://sepolia.etherscan.io/tx/0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c)
- **Circle Iris V2 (`domain 0`):** `status: "pending_confirmations"`, `cctpVersion: 2`, `eventNonce: "0xdfb588702da38d800f32cd96db53c3a6b33943d0bc7e4288c9e7cb6887d2cf27"`
  - Standard Transfer finality (`2000`) on Ethereum Sepolia typically takes ~13–15 minutes.
  - Route remains `awaiting_live_test` in `SUPPORT_MATRIX` until Stellar `mint_and_forward` completes and unlocks the canonical Fuji pass.

## 2. Base Sepolia (`84532`, domain `6 → 27`) — Burn Live, Awaiting Finality
- **Official Base Sepolia `L1StandardBridge` (`0xfd0Bf71F60660E2f608ed56e1659C450eB113120`) `depositETH(200000, 0x)`:**
  [`0xe1bb3036c2d49aae961f4e881e4154ed4d1b52014cb85e2e3328616c2976f70b`](https://sepolia.etherscan.io/tx/0xe1bb3036c2d49aae961f4e881e4154ed4d1b52014cb85e2e3328616c2976f70b) (`0.01 Sepolia ETH` — confirmed arrived on Base Sepolia: `10000000000000000` wei)
- **Invoice `M`-address (`@studio`, tag `202`):** `MARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYAAAAAAAAAAAZKH7K`
- **USDC Approve (`10.000000`):** [`0x6f9a69d761f5ff62f21f4cb3fe487b3df817613d383253c9757509f696666ea8`](https://sepolia.basescan.org/tx/0x6f9a69d761f5ff62f21f4cb3fe487b3df817613d383253c9757509f696666ea8)
- **CCTP V2 `depositForBurnWithHook`:** [`0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129`](https://sepolia.basescan.org/tx/0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129)
- **Circle Iris V2 (`domain 6`):** `status: "pending_confirmations"`, `cctpVersion: 2`, `eventNonce: "0x644cee536ef1ad9cb2abb3a94609f50619b048878b76216cd5338798e4db2809"`
  - Route remains `awaiting_live_test` in `SUPPORT_MATRIX` until Stellar `mint_and_forward` completes and unlocks the canonical Fuji pass.
