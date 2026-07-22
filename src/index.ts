/**
 * index.ts
 *
 * Public API surface for expo-ota-guard.
 */

export { isDeviceInRollout, fnv1aHash } from "./bucketing";
export { computeHealthSnapshot, HealthEventLog } from "./healthTracker";
export { evaluateRollout } from "./rolloutGuard";
export * from "./types";
