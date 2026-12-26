# Multi-Chain CCTP V2 Live Progress (Ethereum Sepolia + Base Sepolia)

Both **Ethereum Sepolia (`d0 → d27`)** and **Base Sepolia (`d6 → d27`)** have now settled live on Stellar Testnet via `CctpForwarder.mint_and_forward` (`fee_collected: 0`, exact `10.0000000` native test USDC each). `@studio` balance moved `0.0000000 → 10.0000000 → 20.0000000`.

## 1. Ethereum Sepolia (`11155111`, domain `0 → 27`) — Settled Live on Stellar
- **Invoice `M`-address (`@studio`, tag `201`):** `MARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYAAAAAAAAAAAZHWMK`
- **USDC Approve (`10.000000`):** [`0x15246915e4f1e0f2e9b9a1cf02e3fd4f2f12663ebed88654f516c48feafd13f4`](https://sepolia.etherscan.io/tx/0x15246915e4f1e0f2e9b9a1cf02e3fd4f2f12663ebed88654f516c48feafd13f4)
- **CCTP V2 `depositForBurnWithHook`:** [`0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c`](https://sepolia.etherscan.io/tx/0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c)
- **Circle Iris V2 (`domain 0`):** **`status: "complete"`**, `eventNonce: "0xdfb588702da38d800f32cd96db53c3a6b33943d0bc7e4288c9e7cb6887d2cf27"`
- **Stellar `CctpForwarder.mint_and_forward`:** [`85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e`](https://stellar.expert/explorer/testnet/tx/85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e)
  - **`@studio` balance:** `0.0000000` → **`10.0000000` native test USDC** (`fee_collected: 0`, `to_muxed_id: 201`)
- **v2 Axelar GMP `approve_and_dispatch` (`CBBAYN...4TZD` → Fuji v2 `0x5803...593e`):** [`207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00`](https://stellar.expert/explorer/testnet/tx/207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00) (`payload_hash: 6260cd8d74c70d6157a7bc006e7863da37c58990bc177801098461dc279f903e`, `5 XLM` gas)
- **Fuji v2 `PaidGrantedPass.getPass(0xf9da...017a)`:** **`active = true`**, **`expiresAt = 1803439847`** (`+60d` combined with Base Sepolia order).
- **Status in `SUPPORT_MATRIX`:** promoted to **`live_testnet`**.

## 2. Base Sepolia (`84532`, domain `6 → 27`) — Settled Live on Stellar
- **Official Base Sepolia `L1StandardBridge` (`0xfd0Bf71F60660E2f608ed56e1659C450eB113120`) `depositETH(200000, 0x)`:**
  [`0xe1bb3036c2d49aae961f4e881e4154ed4d1b52014cb85e2e3328616c2976f70b`](https://sepolia.etherscan.io/tx/0xe1bb3036c2d49aae961f4e881e4154ed4d1b52014cb85e2e3328616c2976f70b) (`0.01 Sepolia ETH`)
- **Invoice `M`-address (`@studio`, tag `202`):** `MARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYAAAAAAAAAAAZKH7K`
- **USDC Approve (`10.000000`):** [`0x6f9a69d761f5ff62f21f4cb3fe487b3df817613d383253c9757509f696666ea8`](https://sepolia.basescan.org/tx/0x6f9a69d761f5ff62f21f4cb3fe487b3df817613d383253c9757509f696666ea8)
- **CCTP V2 `depositForBurnWithHook`:** [`0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129`](https://sepolia.basescan.org/tx/0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129)
- **Circle Iris V2 (`domain 6`):** **`status: "complete"`**, `eventNonce: "0x644cee536ef1ad9cb2abb3a94609f50619b048878b76216cd5338798e4db2809"`
- **Stellar `CctpForwarder.mint_and_forward`:** [`7333aebb78aed6d7b7412e0f0997bf3734833dfece8d9bff72e4244729ea04b2`](https://stellar.expert/explorer/testnet/tx/7333aebb78aed6d7b7412e0f0997bf3734833dfece8d9bff72e4244729ea04b2)
  - **`@studio` balance:** `10.0000000` → **`20.0000000` native test USDC** (`fee_collected: 0`, `to_muxed_id: 202`)
- **v2 Axelar GMP `approve_and_dispatch` (`CBBAYN...4TZD` → Fuji v2 `0x5803...593e`):** [`5ce327f40d39b24782c83de27d0cb98051e323ddf5cd37941313361097cb2335`](https://stellar.expert/explorer/testnet/tx/5ce327f40d39b24782c83de27d0cb98051e323ddf5cd37941313361097cb2335) (`payload_hash: d9390027dc557075ef431a72ecd32a5681c3e91cf691eaa6c2ea8cf5682aeefd`, `5 XLM` gas)
- **Fuji v2 `PaidGrantedPass.getPass(0xf9da...017a)`:** **`active = true`**, **`expiresAt = 1803439847`** (`+60d` combined with Ethereum Sepolia order).
- **Status in `SUPPORT_MATRIX`:** promoted to **`live_testnet`**.
