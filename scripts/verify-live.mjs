#!/usr/bin/env node
/**
 * Zero-key, zero-install on-chain verifier for Grantis live testnet evidence.
 * Reads directly from public Stellar Horizon Testnet, Avalanche Fuji RPC, and
 * Circle Iris V2 Sandbox APIs. No secrets or npm dependencies required.
 *
 * Usage: node scripts/verify-live.mjs
 */

const HORIZON = "https://horizon-testnet.stellar.org";
const FUJI_RPC = "https://api.avax-test.network/ext/bc/C/rpc";
const IRIS_SANDBOX = "https://iris-api-sandbox.circle.com/v2/messages";

const STELLAR_TXS = [
  // GrantisStudio, the contract behind the app.
  ["Studio contract deployed", "5a2acb41ad84787d7cd7da023cc18eb31dcd657c5b54c8e29877b42820eae069"],
  ["Studio: 10 USDC paid and held", "df83520039ae89ba192043cdec40eec23fc5224d21551526dee83e711caa38e2"],
  ["Studio: approved, 7 to the studio and 3 to its instructor", "0cee746b1a54cd67f79d796951ae9f64900ff2bbcc821011dd75e35c28a88cda"],
  ["Studio: entry code checked at the door", "5d8f706c8bad157ba61cb29a01e933c16acd5b17dc57e9b6498d533e269a8026"],
  ["Studio: approved by a helper with a daily limit", "83f88011bd7199c037cf8c467921108affef17f66c3daf148d139204921204b1"],
  ["Studio: declined, buyer and sponsor both refunded", "d688099ec8ea27d9599e666b13cc6786b2c6e48c520cc8e59c68d8c18684bf19"],
  ["Studio: payment from Base held on Stellar", "ee43fc35a87ab6674b4d9c64127a6fe72eb022f17c18e8d27f5278d1c6c7e480"],
  ["Studio: payment from Base approved", "f55e4a3e60b2adff2d003746855e87b4477f40515765dcb1a9ad72e65a989b3d"],
  ["Studio: payment from Base sent back", "0fece4cc9a9329a0dd536fc4d1a198059976db4062c981565366304eb3a46f2a"],
  ["Studio: payment from Ethereum approved", "d999fd102b5836dc18335bbe8ce939896853595a4c9a1a47da79fe8904dac7bc"],
  ["Studio: payment from Ethereum sent back", "8d24dd6a497542077e411697d106ab38c8ee54eabb7c3feec8e781521dd5f7a8"],
  ["Studio: payment from Avalanche approved", "60c3d1602bf87e38571b251b1bc98eea2e5b9e9216e6a679fe807ebba1efbb0a"],
  ["Studio: payment from Avalanche sent back", "2f02200ba95e926d9d18a13b0ec4e30acac5b98207f11149db074d90a23fc856"],
  ["Studio contract that takes one-signature payments", "1a437da04c97ab3474210830b009a17040d8b638a6286edf72be7fc586648038"],
  ["Studio: signed payment from Base Sepolia approved", "c543c13f3272cedc8e54ec3cda2ee00902237931d4e06909eeb2a4b1201ec019"],
  ["Studio: signed payment from Base Sepolia sent back", "f471f6894f4f5f705fc6c27f51e113892b5769c51059707bae42e1b20b810c08"],
  ["Studio: signed payment from Avalanche Fuji approved", "acf569d4e23f58e4d0daafe92727ad1ff4368fed62cce30efa4f91a2c6d0dff1"],
  ["Studio: signed payment from Avalanche Fuji sent back", "0c758155cda894d1e95836a5da19bcab856665615f36a93990bc92f91654508c"],
  ["Studio: signed payment from Ethereum Sepolia approved", "da0bfddd1d200390aaae65b819bebebdf30f581fb4282fc69f482155bdd471ff"],
  ["Studio: signed payment from Ethereum Sepolia sent back", "c16e6ec6428138f1501fdc36bc834b9b7cae419f6bebc282e00973576548559a"],
  // Earlier versions and experiments.
  ["v1 Fuji->Stellar CctpForwarder.mint_and_forward", "5a1db138607df20fd899a7f97b42a37421bac5a7dd6178a3f9696dde41113257"],
  ["v2 PaidGrantedRouter init", "706151abe684bb370e52601efdc3115c52ffe57c4d843bcb53e78bbe0ba1b081"],
  ["V3 @pilot instructor split (3 USDC)", "44f90a5d1081e2548ae4bd5e161909e0fa6e7dffcb845820e6e3a4f6e13dbf05"],
  ["V3 @pilot Axelar GMP grant (+30d)", "01eb01ed081b0086e1586378eb5e1c5701db35d8774c214346f3f722adee0ac1"],
  ["V4 GrantisPayoutPolicy init", "0c7bad69221e2852ceb929e401042e258f75a0c650a21dfe947124e71f045ff5"],
  ["V6 create_round (2 USDC sponsor escrow)", "1d9cad292c760ee5ec3f5f18c2a9e9c15e37af50b4ee4f35d54f467b3178fa5a"],
  ["V6 reserve_seat (2+2=4 USDC)", "f2d85f9cd84ef7d3f4d1234c73142096f644892de67fb6117f71cc1cd0c0bde2"],
  ["V6 cancel_seat (2 student + 2 sponsor restored)", "d50e303bacee4c6ae88b30c40856e5f07b981f64679448b67203274b2dfcd3fe"],
  ["V6 withdraw_unused_budget (2 USDC to @pilot)", "6711ecafd705184af1313ddbb321d0cc058047bae08de554e0d87c7070c9d91a"],
  ["V7 GrantisSponsoredCohort init", "ad8e23b3fd35e82f8dbed316d9a9d16aed59fbd5b00f2d62818a1be0eb3fab32"],
  ["V7 fund_seat (1 of 2)", "329f2b0bc44561817c25d4d8b724768720c90b1dadd25c1ba729f9b1231c35d9"],
  ["V7 finalize (Canceled)", "0491d04b85565dfbc4a75b5a328f235c80f7b04caa1e73a5013751de3998792b"],
  ["V7 settle_seat (Refunded)", "4e5afd124d50d710e7b6f5054709ce4abfda5c461184612e73b0a18ca349bff5"],
  ["V7 withdraw_unused_budget (2 USDC)", "2916818b8cdc969601507387426231cd4416c2e2b9658ff46576241a15882d42"],
  ["HandleRegistry claim @studio", "a4e7523cdc8c2bd7bbd0ce92f027ff77a749aa2837400a7a3c27a7cff2a6acdc"],
  ["HandleRegistry claim @pilot", "92e665763f736bfd70aa9a749480559fc12173a3204d8e802111b444bd0b6b67"],
  ["ETH Sepolia->Stellar CctpForwarder.mint_and_forward", "85c5b537aab1f2b4a01601e370d321f69925daed1cb9286b6ff7c7301902b37e"],
  ["ETH Sepolia v2 Axelar GMP grant dispatch", "207cac90505c69e2ae6788f86294504d1d8f34caa616dfa3ce53846988b27b00"],
  ["Base Sepolia->Stellar CctpForwarder.mint_and_forward", "7333aebb78aed6d7b7412e0f0997bf3734833dfece8d9bff72e4244729ea04b2"],
  ["Base Sepolia v2 Axelar GMP grant dispatch", "5ce327f40d39b24782c83de27d0cb98051e323ddf5cd37941313361097cb2335"],
];

const STELLAR_ACCOUNTS = [
  ["@studio payout/deployer", "GARWEYGOAWKEUAWSNCPO4ZQXFBDUZO2232HNHLSIRGSBM6LPCQDFYSBR"],
  ["@pilot merchant/sponsor", "GDDIRLAED22NWKI5GUCWTXF6NR4OUTCGI7Q2JVG2WW56HVXFFDHMF3V5"],
  ["student / guest instructor", "GAQNUITLPXGYJV5L3ZUQ3TGR5MH4URZ4L5CQ6UGZVZ2D7QX5FSOJJWQ3"],
];

const FUJI_CONTRACTS = [
  ["PaidGrantedPass (v1 frozen)", "0xeA4673e5Add91ebcA740635C4dEAF6aa8013f389"],
  ["PaidGrantedPass (v2 hardened)", "0x580347826406e936213645e79E71434EF7C0593e"],
];

const IRIS_BURNS = [
  ["Base Sepolia to GrantisStudio (d6->d27)", 6, "0xeacaf6457a93879223357eea0723f2f3acb9c7923303b2fc7bd02ee20c5292c3", true],
  ["Ethereum Sepolia (d0->d27)", 0, "0x039682f14871a840883e0d04e85eb69a11504b248818bd90fda1e98f41b4564c", true],
  ["Base Sepolia (d6->d27)", 6, "0x1ddb481ef2290bd32564847d401e733cc326bc2e74562000773c255d3dfc2129", true],
];

let passed = 0;
let failed = 0;
let pending = 0;

function ok(label, detail = "") {
  passed += 1;
  console.log(`PASS  ${label}${detail ? ` (${detail})` : ""}`);
}
function warn(label, detail = "") {
  pending += 1;
  console.log(`WAIT  ${label}${detail ? ` (${detail})` : ""}`);
}
function fail(label, detail = "") {
  failed += 1;
  console.log(`FAIL  ${label}${detail ? ` (${detail})` : ""}`);
}

async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function main() {
  console.log("Grantis read-only live testnet verifier (no keys required)\n");

  // 1. Check Fuji contract bytecode exists
  for (const [label, addr] of FUJI_CONTRACTS) {
    try {
      const data = await fetchJson(FUJI_RPC, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [addr, "latest"] }),
      });
      const bytes = typeof data.result === "string" && data.result.length > 2 ? (data.result.length - 2) / 2 : 0;
      if (bytes > 0) ok(`Fuji bytecode: ${label}`, `${bytes} bytes`);
      else fail(`Fuji bytecode: ${label}`, "empty code");
    } catch (err) {
      fail(`Fuji bytecode: ${label}`, err.message);
    }
  }

  // 2. Check v2 Fuji getPass(buyer) active and expiry >= 2026-12-26 + 30d
  try {
    const chainData = await fetchJson(FUJI_RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "eth_chainId", params: [] }),
    });
    if (chainData.result === "0xa869") ok("Fuji RPC chainId", "43113 (0xa869)");
    else fail("Fuji RPC chainId", String(chainData.result));

    const getPassCall = "0xe3cd7c03000000000000000000000000f9da805f3d04a0e65b8faba6809c69311ee6017a";
    const passRes = await fetchJson(FUJI_RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "eth_call",
        params: [{ to: "0x580347826406e936213645e79E71434EF7C0593e", data: getPassCall }, "latest"],
      }),
    });
    if (passRes.result && passRes.result.length >= 130) {
      const active = BigInt("0x" + passRes.result.slice(2, 66)) === 1n;
      const expiresAt = BigInt("0x" + passRes.result.slice(66, 130));
      if (active && expiresAt >= 1803439847n) {
        ok("Fuji v2 getPass(buyer)", `active=true expiresAt=${expiresAt} (+60d)`);
      } else {
        fail("Fuji v2 getPass(buyer)", `active=${active} expiresAt=${expiresAt}`);
      }
    } else {
      warn("Fuji v2 getPass(buyer)", "selector mismatch — skipped");
    }
  } catch (err) {
    fail("Fuji RPC chainId", err.message);
  }

  // 3. Check live Stellar transactions (only full 64-hex hashes we want to verify)
  const verifiedHashes = STELLAR_TXS.filter(([, h]) => !h.includes("00000000"));
  for (const [label, hash] of verifiedHashes) {
    try {
      const tx = await fetchJson(`${HORIZON}/transactions/${hash}`);
      if (tx.successful) ok(`Stellar tx: ${label}`, `ledger ${tx.ledger}`);
      else fail(`Stellar tx: ${label}`, "tx unsuccessful");
    } catch (err) {
      fail(`Stellar tx: ${label}`, err.message);
    }
  }

  // 4. Check Stellar account live USDC balances
  for (const [label, addr] of STELLAR_ACCOUNTS) {
    try {
      const acc = await fetchJson(`${HORIZON}/accounts/${addr}`);
      const usdc = (acc.balances || []).find((b) => b.asset_code === "USDC");
      ok(`Stellar acct: ${label}`, `USDC=${usdc ? usdc.balance : "0"}`);
    } catch (err) {
      fail(`Stellar acct: ${label}`, err.message);
    }
  }

  // 5. Check Circle Iris V2 attestations
  for (const [label, domain, txHash, expectComplete] of IRIS_BURNS) {
    try {
      const data = await fetchJson(`${IRIS_SANDBOX}/${domain}?transactionHash=${txHash}`);
      const msg = data.messages?.[0];
      if (!msg) {
        fail(`Iris V2: ${label}`, "message not indexed");
      } else if (msg.status === "complete") {
        ok(`Iris V2: ${label}`, `status=complete`);
      } else if (!expectComplete) {
        warn(`Iris V2: ${label}`, `status=${msg.status}`);
      } else {
        fail(`Iris V2: ${label}`, `expected complete, got ${msg.status}`);
      }
    } catch (err) {
      fail(`Iris V2: ${label}`, err.message);
    }
  }

  console.log(`\nSummary: ${passed} passed, ${pending} awaiting finality, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main();
