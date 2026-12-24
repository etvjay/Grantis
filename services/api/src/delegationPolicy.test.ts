import assert from "node:assert/strict";
import test from "node:test";
import { evaluateDelegationPolicy, type DelegationPolicy } from "./delegationPolicy.js";

const ROUTE_HASH =
  "0xbbeef3e9c69438532cb7fbf05979ad885a6f5f9d77e2f9e6199e49cd917d35c5" as const;

const BASE_POLICY: DelegationPolicy = {
  policyId: "pol_studio_1",
  merchantHandle: "@studio",
  allowedRouteHash: ROUTE_HASH,
  allowedDurationSeconds: 2_592_000,
  dailyGrantCap: 2,
  expiresAtIso: "2027-01-01T00:00:00.000Z",
  revoked: false,
};

test("evaluateDelegationPolicy allows valid grant within daily cap and rejects violations", () => {
  const ok1 = evaluateDelegationPolicy(BASE_POLICY, {
    routeHash: ROUTE_HASH,
    durationSeconds: 2_592_000,
    grantsUsedToday: 0,
    nowIso: "2026-12-24T12:00:00.000Z",
  });
  assert.deepEqual(ok1, { allowed: true, policyId: "pol_studio_1", remainingToday: 1 });

  const capHit = evaluateDelegationPolicy(BASE_POLICY, {
    routeHash: ROUTE_HASH,
    durationSeconds: 2_592_000,
    grantsUsedToday: 2,
    nowIso: "2026-12-24T12:00:00.000Z",
  });
  assert.deepEqual(capHit, { allowed: false, reason: "daily_cap_reached" });

  const revoked = evaluateDelegationPolicy(
    { ...BASE_POLICY, revoked: true },
    {
      routeHash: ROUTE_HASH,
      durationSeconds: 2_592_000,
      grantsUsedToday: 0,
      nowIso: "2026-12-24T12:00:00.000Z",
    }
  );
  assert.deepEqual(revoked, { allowed: false, reason: "policy_revoked" });

  const expired = evaluateDelegationPolicy(BASE_POLICY, {
    routeHash: ROUTE_HASH,
    durationSeconds: 2_592_000,
    grantsUsedToday: 0,
    nowIso: "2027-01-02T00:00:00.000Z",
  });
  assert.deepEqual(expired, { allowed: false, reason: "policy_expired" });

  const badRoute = evaluateDelegationPolicy(BASE_POLICY, {
    routeHash: `0x${"11".repeat(32)}`,
    durationSeconds: 2_592_000,
    grantsUsedToday: 0,
    nowIso: "2026-12-24T12:00:00.000Z",
  });
  assert.deepEqual(badRoute, { allowed: false, reason: "route_mismatch" });
});
