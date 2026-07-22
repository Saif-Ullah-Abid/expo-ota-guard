/**
 * bucketing.ts
 *
 * Deterministic staged-rollout bucketing.
 *
 * The problem: `expo-updates` will fetch and apply a new OTA update for
 * every single device the moment a `expo update:publish` is run. There is
 * no built-in concept of "roll this out to 10% of devices first". If a bad
 * bundle ships, every user gets it at once.
 *
 * This module solves the bucketing half of that problem: given a stable
 * per-device identifier and a target rollout percentage, deterministically
 * decide whether *this* device is inside the rollout cohort for *this*
 * update. The same device always lands in the same bucket for the same
 * update ID, so a device doesn't flip in and out of the cohort across
 * repeated checks (which would make health metrics meaningless).
 */

/**
 * A small, dependency-free string hash (FNV-1a, 32-bit).
 * We don't need cryptographic strength here - only a stable, well
 * distributed hash so bucket assignment doesn't cluster.
 */
export function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5; // FNV offset basis

  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // FNV prime multiplication, done with shifts to stay in 32-bit int space
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }

  // Force unsigned 32-bit
  return hash >>> 0;
}

export interface BucketDecisionInput {
  /** A stable per-device identifier (e.g. Expo's installationId). */
  deviceId: string;
  /** The unique id of the update/manifest being rolled out. */
  updateId: string;
  /** Target rollout percentage, 0-100. */
  rolloutPercentage: number;
}

/**
 * Returns true if this device falls inside the rollout cohort for this
 * specific update, given the target rollout percentage.
 */
export function isDeviceInRollout(input: BucketDecisionInput): boolean {
  const { deviceId, updateId, rolloutPercentage } = input;

  if (rolloutPercentage >= 100) return true;
  if (rolloutPercentage <= 0) return false;

  // Combine deviceId + updateId so the SAME device gets independently
  // (but deterministically) bucketed for EACH new update - otherwise the
  // same 10% of devices would always be first in line forever.
  const combined = `${deviceId}:${updateId}`;
  const hash = fnv1aHash(combined);

  // Map hash -> [0, 100) bucket
  const bucket = hash % 100;

  return bucket < rolloutPercentage;
}
