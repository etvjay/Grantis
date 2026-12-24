#!/usr/bin/env bash
set -euo pipefail

ROUTER_ID="${1:-CC24A5VBX2EGRLH5SREUES6NIULCZL56G2YDHPTY26V7IIUQVUJDTCRD}"
RPC_URL="${STELLAR_RPC_URL:-https://soroban-testnet.stellar.org}"

echo "Checking Soroban instance reachability & live ledger for $ROUTER_ID..."
LATEST=$(curl -sS -X POST "$RPC_URL" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' | node -e "const d = JSON.parse(require('fs').readFileSync(0,'utf8')); console.log(d.result.sequence);")

CFG=$(stellar contract invoke \
  --id "$ROUTER_ID" \
  --source-account paid-granted-testnet-deployer \
  --network testnet \
  --send=no \
  -- get_config 2>/dev/null)

echo "LATEST_LEDGER=$LATEST"
echo "ROUTER_CONFIG=$CFG"
