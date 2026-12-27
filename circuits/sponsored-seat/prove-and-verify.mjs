import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { buildPoseidon } from "circomlibjs";
import * as snarkjs from "snarkjs";

const BUILD_DIR = path.resolve("build");
const CONTRACT_ID = "CCTS7WHONUCALO4LAWPFJJPXTK5QUQYZD3FH2PPA3DBMNHMMIGKQ53LG";
const COHORT_LABEL = "cohort_groth16_real_v1";

function frToHex32(val) {
  return BigInt(val).toString(16).padStart(64, "0");
}

function g1ToHex64(point) {
  return frToHex32(point[0]) + frToHex32(point[1]);
}

// Soroban BN254 G2 (EIP-197) order: x_c1 || x_c0 || y_c1 || y_c0
function g2ToHex128(point) {
  return (
    frToHex32(point[0][1]) +
    frToHex32(point[0][0]) +
    frToHex32(point[1][1]) +
    frToHex32(point[1][0])
  );
}

async function main() {
  const poseidon = await buildPoseidon("bn128");
  const F = poseidon.F;
  const h2 = (a, b) => F.toObject(poseidon([a, b]));
  const h3 = (a, b, c) => F.toObject(poseidon([a, b, c]));

  // Real cohort of 4 eligible student secrets (never placed on-chain)
  const cohortId = 20261227n;
  const secrets = [
    109837465192837465n,
    298374651928374651n,
    398374651928374652n,
    498374651928374653n,
  ];
  const leaves = secrets.map((s) => h2(s, cohortId));

  // Level 1 nodes
  const n0 = h2(leaves[0], leaves[1]);
  const n1 = h2(leaves[2], leaves[3]);
  // Merkle root
  const root = h2(n0, n1);

  // Student index 1 proves eligibility without revealing secret
  const idx = 1;
  const secret = secrets[idx];
  const nullifier = h3(secret, cohortId, 1n);

  const input = {
    root: root.toString(),
    nullifier: nullifier.toString(),
    cohortId: cohortId.toString(),
    secret: secret.toString(),
    pathElements: [leaves[0].toString(), n1.toString()],
    pathIndices: ["1", "0"],
  };

  console.log("1. Generating real BN254 Groth16 proof with snarkjs...");
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    input,
    path.join(BUILD_DIR, "sponsored_seat_js/sponsored_seat.wasm"),
    path.join(BUILD_DIR, "sponsored_seat_final.zkey"),
  );

  const vKey = JSON.parse(fs.readFileSync(path.join(BUILD_DIR, "verification_key.json"), "utf8"));
  const offchainOk = await snarkjs.groth16.verify(vKey, publicSignals, proof);
  if (!offchainOk) {
    throw new Error("Off-chain snarkjs Groth16 verification failed!");
  }
  console.log("2. Off-chain snarkjs Groth16 verify: TRUE");
  console.log("   Public signals [root, nullifier, cohortId]:", publicSignals);

  fs.writeFileSync(path.join(BUILD_DIR, "proof.json"), JSON.stringify(proof, null, 2));
  fs.writeFileSync(path.join(BUILD_DIR, "public.json"), JSON.stringify(publicSignals, null, 2));

  const vkArg = JSON.stringify({
    alpha: g1ToHex64(vKey.vk_alpha_1),
    beta: g2ToHex128(vKey.vk_beta_2),
    gamma: g2ToHex128(vKey.vk_gamma_2),
    delta: g2ToHex128(vKey.vk_delta_2),
    ic: vKey.IC.map(g1ToHex64),
  });

  const proofA = g1ToHex64(proof.pi_a);
  const proofB = g2ToHex128(proof.pi_b);
  const proofC = g1ToHex64(proof.pi_c);
  const pubInputs = publicSignals.map(frToHex32);
  const nullifierHex = frToHex32(nullifier);

  const caller = execFileSync("stellar", ["keys", "address", "paid-granted-testnet-deployer"], {
    encoding: "utf8",
  }).trim();

  console.log("3. Registering REAL Circom verifying key on Stellar Testnet...");
  const setOut = execFileSync(
    "stellar",
    [
      "contract", "invoke",
      "--id", CONTRACT_ID,
      "--source", "paid-granted-testnet-deployer",
      "--network", "testnet",
      "--send=yes",
      "--",
      "set_verifying_key",
      "--admin", caller,
      "--cohort_id", COHORT_LABEL,
      "--vk", vkArg,
    ],
    { encoding: "utf8", maxBuffer: 2 * 1024 * 1024 },
  );
  console.log(setOut);

  console.log("4. Verifying REAL Groth16 proof on-chain via native BN254 pairing check...");
  const verifyOut = execFileSync(
    "stellar",
    [
      "contract", "invoke",
      "--id", CONTRACT_ID,
      "--source", "paid-granted-testnet-deployer",
      "--network", "testnet",
      "--send=yes",
      "--",
      "verify_and_consume",
      "--caller", caller,
      "--cohort_id", COHORT_LABEL,
      "--nullifier", nullifierHex,
      "--proof_a", proofA,
      "--proof_b", proofB,
      "--proof_c", proofC,
      "--public_inputs", JSON.stringify(pubInputs),
    ],
    { encoding: "utf8", maxBuffer: 2 * 1024 * 1024 },
  );
  console.log(verifyOut);

  console.log("5. Testing replay rejection with same nullifier...");
  try {
    execFileSync(
      "stellar",
      [
        "contract", "invoke",
        "--id", CONTRACT_ID,
        "--source", "paid-granted-testnet-deployer",
        "--network", "testnet",
        "--send=no",
        "--",
        "verify_and_consume",
        "--caller", caller,
        "--cohort_id", COHORT_LABEL,
        "--nullifier", nullifierHex,
        "--proof_a", proofA,
        "--proof_b", proofB,
        "--proof_c", proofC,
        "--public_inputs", JSON.stringify(pubInputs),
      ],
      { encoding: "utf8" },
    );
    throw new Error("ERROR: replay was accepted!");
  } catch (err) {
    console.log("   EXPECTED REPLAY REJECT:", String(err.stderr || err.message).match(/HostError:.*/)?.[0]);
  }

  console.log("6. Testing tampered public input rejection (wrong cohort root)...");
  try {
    const tamperedPub = [frToHex32(BigInt(publicSignals[0]) + 1n), pubInputs[1], pubInputs[2]];
    execFileSync(
      "stellar",
      [
        "contract", "invoke",
        "--id", CONTRACT_ID,
        "--source", "paid-granted-testnet-deployer",
        "--network", "testnet",
        "--send=no",
        "--",
        "verify_and_consume",
        "--caller", caller,
        "--cohort_id", COHORT_LABEL,
        "--nullifier", "33".repeat(32),
        "--proof_a", proofA,
        "--proof_b", proofB,
        "--proof_c", proofC,
        "--public_inputs", JSON.stringify(tamperedPub),
      ],
      { encoding: "utf8" },
    );
    throw new Error("ERROR: tampered root was accepted!");
  } catch (err) {
    console.log("   EXPECTED INVALID PROOF REJECT:", String(err.stderr || err.message).match(/HostError:.*/)?.[0]);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
