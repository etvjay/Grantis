pragma circom 2.2.2;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/mux1.circom";

template SponsoredSeatEligibility(levels) {
    // Public inputs
    signal input root;
    signal input nullifier;
    signal input cohortId;

    // Private inputs
    signal input secret;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    // 1. Compute leaf commitment = Poseidon(secret, cohortId)
    component leafHasher = Poseidon(2);
    leafHasher.inputs[0] <== secret;
    leafHasher.inputs[1] <== cohortId;

    // 2. Enforce deterministic single-use nullifier = Poseidon(secret, cohortId, 1)
    component nullifierHasher = Poseidon(3);
    nullifierHasher.inputs[0] <== secret;
    nullifierHasher.inputs[1] <== cohortId;
    nullifierHasher.inputs[2] <== 1;
    nullifier === nullifierHasher.out;

    // 3. Verify Poseidon Merkle inclusion path from leaf to public root
    component hashers[levels];
    component muxLeft[levels];
    component muxRight[levels];

    signal cur[levels + 1];
    cur[0] <== leafHasher.out;

    for (var i = 0; i < levels; i++) {
        // Binary selector constraint
        pathIndices[i] * (1 - pathIndices[i]) === 0;

        muxLeft[i] = Mux1();
        muxLeft[i].c[0] <== cur[i];
        muxLeft[i].c[1] <== pathElements[i];
        muxLeft[i].s <== pathIndices[i];

        muxRight[i] = Mux1();
        muxRight[i].c[0] <== pathElements[i];
        muxRight[i].c[1] <== cur[i];
        muxRight[i].s <== pathIndices[i];

        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== muxLeft[i].out;
        hashers[i].inputs[1] <== muxRight[i].out;

        cur[i + 1] <== hashers[i].out;
    }

    root === cur[levels];
}

component main {public [root, nullifier, cohortId]} = SponsoredSeatEligibility(2);
