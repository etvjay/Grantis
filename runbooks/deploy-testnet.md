# Testnet Deployment Runbook (Avalanche Fuji + Stellar Testnet)

All public infrastructure addresses below come from `config/networks/testnet.json` (verified 2026-12-24). Never commit private keys or funded secrets.

## 1. Deploy `PaidGrantedPass` on Avalanche Fuji (`43113`)

Do **not** use Axelar `chains.test-avalanche`. Use `chains.avalanche` (`axelarId: "Avalanche"`, gateway `0xC249632c2D40b9001FE907806902f63038B737Ab`).

```bash
export FUJI_RPC_URL="https://api.avax-test.network/ext/bc/C/rpc"
export FUJI_AXELAR_GATEWAY="0xC249632c2D40b9001FE907806902f63038B737Ab"
export STELLAR_SOURCE_CHAIN="stellar-2026-q1-2"
export AVALANCHE_DEST_CHAIN="Avalanche"
export ADMIN_ADDRESS="<your-fuji-admin-address>"

cd contracts/avalanche-pass
forge script script/Deploy.s.sol:DeployPaidGrantedPass \
  --rpc-url "$FUJI_RPC_URL" \
  --private-key "$FUJI_DEPLOYER_PRIVATE_KEY" \
  --broadcast
```

Save the deployed contract address as `FUJI_PASS_CONTRACT_ADDRESS`. Dispatch remains paused until step 3 binds the trusted Soroban router.

## 2. Deploy `paid_granted_router.wasm` on Stellar Testnet

Build the optimized WASM if not already built:

```bash
cd contracts/stellar-router
stellar contract build
```

Deploy to Stellar Testnet (`Test SDF Network ; September 2015`):

```bash
stellar contract deploy \
  --wasm target/wasm32v1-none/release/paid_granted_router.wasm \
  --source-account <deployer-alias> \
  --network testnet
```

Save the returned C-address as `STELLAR_ROUTER_CONTRACT_ID`.

## 3. Bind Peers & `routeHash`

First compute the exact `routeHash` matching both Solidity and TypeScript:

```bash
node -e '
import("@paid-to-granted/protocol").then(({ computeRouteHash }) => {
  console.log(computeRouteHash({
    sourceChain: "stellar-2026-q1-2",
    destinationChain: "Avalanche",
    stellarRouterId: process.env.STELLAR_ROUTER_CONTRACT_ID,
    avalanchePassAddress: process.env.FUJI_PASS_CONTRACT_ADDRESS,
  }));
});
'
```

### 3a. Bind router on Avalanche Fuji (`PaidGrantedPass.configureTrustedRouter`)

```bash
cast send "$FUJI_PASS_CONTRACT_ADDRESS" \
  "configureTrustedRouter(string)" \
  "$STELLAR_ROUTER_CONTRACT_ID" \
  --rpc-url "$FUJI_RPC_URL" \
  --private-key "$FUJI_ADMIN_PRIVATE_KEY"
```

### 3b. Initialize router on Stellar Testnet (`PaidGrantedRouter.initialize`)

```bash
stellar contract invoke \
  --id "$STELLAR_ROUTER_CONTRACT_ID" \
  --source-account <operator-alias> \
  --network testnet \
  -- initialize \
  --config '{
    "operator": "<OPERATOR_ACCOUNT_ADDRESS>",
    "gateway": "CB2JYOOZPHO43R57TC5PXV22QICKIDC5NKRF62BZG2J6JYFUIQPIAYY3",
    "gas_service": "CCLZOCGHHC6F6JCZHEUP53LDQHRBPPCNRYXOVFZFS3O63OGRC47CKCGV",
    "destination_chain": "Avalanche",
    "destination_pass": "'"$FUJI_PASS_CONTRACT_ADDRESS"'",
    "route_hash": "<ROUTE_HASH_HEX_WITHOUT_0x>"
  }'
```

### 3c. Update `config/networks/testnet.json`

Record:
- `application.avalanche.passContractAddress`
- `application.avalanche.passDeployBlock`
- `application.avalanche.adminAddress`
- `application.stellar.routerContractId`
- `application.stellar.routerDeployLedger`
- `application.stellar.routerWasmHash`
- `application.stellar.operatorAccountId`
- `application.stellar.payoutAccountId`

## 4. Verify Live Access Check Fails Safely Before First Grant

```bash
curl -i "http://localhost:4000/v1/access/<ungranted-fuji-wallet>"
# Expected: HTTP 200 {"active":false,...}

# With unreachable RPC:
# Expected: HTTP 503 {"error":"access_unavailable",...} (never active:false)
```
