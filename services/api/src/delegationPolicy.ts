/**
 * Scoped delegation policy evaluator modeling a Protocol 27-style narrow approval policy.
 * Allows delegated grant dispatch ONLY for one route, one duration, and a capped daily count,
 * with immediate revocation. Never grants custody or treasury transfer rights.
 */
export interface DelegationPolicy {
  policyId: string;
  merchantHandle: string;
  allowedRouteHash: `0x${string}`;
  allowedDurationSeconds: number;
  dailyGrantCap: number;
  expiresAtIso: string;
  revoked: boolean;
}

export interface DelegationRequest {
  routeHash: `0x${string}`;
  durationSeconds: number;
  grantsUsedToday: number;
  nowIso?: string;
}

export type DelegationDecision =
  | { allowed: true; policyId: string; remainingToday: number }
  | { allowed: false; reason: string };

export function evaluateDelegationPolicy(
  policy: DelegationPolicy,
  req: DelegationRequest
): DelegationDecision {
  if (policy.revoked) {
    return { allowed: false, reason: "policy_revoked" };
  }
  const nowMs = Date.parse(req.nowIso ?? new Date().toISOString());
  const expMs = Date.parse(policy.expiresAtIso);
  if (Number.isNaN(nowMs) || Number.isNaN(expMs) || nowMs > expMs) {
    return { allowed: false, reason: "policy_expired" };
  }
  if (req.routeHash.toLowerCase() !== policy.allowedRouteHash.toLowerCase()) {
    return { allowed: false, reason: "route_mismatch" };
  }
  if (req.durationSeconds !== policy.allowedDurationSeconds) {
    return { allowed: false, reason: "duration_mismatch" };
  }
  if (req.grantsUsedToday >= policy.dailyGrantCap) {
    return { allowed: false, reason: "daily_cap_reached" };
  }
  return {
    allowed: true,
    policyId: policy.policyId,
    remainingToday: policy.dailyGrantCap - req.grantsUsedToday - 1,
  };
}
