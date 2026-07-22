/**
 * rolloutGuard.ts
 *
 * The decision engine. Given a device, an update, its rollout config, and
 * observed health data, decides one of three things:
 *
 *   1. Don't apply the update yet - this device isn't in the rollout cohort.
 *   2. Apply the update - device is in cohort AND the update is healthy
 *      (or too new to judge yet).
 *   3. Roll back - the update was applied, but has since been observed to
 *      be unhealthy (crash-free rate below threshold after enough samples).
 *
 * This is the piece that doesn't exist as a built-in `expo-updates` feature
 * today: staged rollout + automatic rollback based on real crash data,
 * rather than an all-or-nothing publish.
 */

import { isDeviceInRollout } from "./bucketing";
import { HealthSnapshot, RolloutDecision, RolloutGuardConfig } from "./types";

export interface EvaluateRolloutInput {
  deviceId: string;
  updateId: string;
  config: RolloutGuardConfig;
  /** Health data for this update, gathered from devices already on it. */
  currentUpdateHealth: HealthSnapshot;
  /** Is this update currently applied on this device already? */
  isCurrentlyApplied: boolean;
}

export function evaluateRollout(input: EvaluateRolloutInput): RolloutDecision {
  const { deviceId, updateId, config, currentUpdateHealth, isCurrentlyApplied } =
    input;

  const inCohort = isDeviceInRollout({
    deviceId,
    updateId,
    rolloutPercentage: config.rolloutPercentage,
  });

  const hasEnoughSamples =
    currentUpdateHealth.totalSessions >= config.minSessionsBeforeEvaluation;

  const isUnhealthy =
    hasEnoughSamples &&
    currentUpdateHealth.crashFreeRate < config.crashFreeRateThreshold;

  // Case 1: Update is already applied and has proven unhealthy -> roll back.
  if (isCurrentlyApplied && isUnhealthy) {
    return {
      shouldApplyUpdate: false,
      shouldRollback: true,
      reason: `Update ${updateId} crash-free rate ${(
        currentUpdateHealth.crashFreeRate * 100
      ).toFixed(1)}% is below threshold ${(
        config.crashFreeRateThreshold * 100
      ).toFixed(1)}% after ${currentUpdateHealth.totalSessions} sessions.`,
    };
  }

  // Case 2: Device isn't in the rollout cohort yet - hold back.
  if (!isCurrentlyApplied && !inCohort) {
    return {
      shouldApplyUpdate: false,
      shouldRollback: false,
      reason: `Device not yet in rollout cohort (${config.rolloutPercentage}% target) for update ${updateId}.`,
    };
  }

  // Case 3: Known-unhealthy update, device not yet on it -> don't apply.
  if (!isCurrentlyApplied && inCohort && isUnhealthy) {
    return {
      shouldApplyUpdate: false,
      shouldRollback: false,
      reason: `Update ${updateId} is already flagged unhealthy; withholding from new devices.`,
    };
  }

  // Case 4: Safe to apply / stay on this update.
  return {
    shouldApplyUpdate: !isCurrentlyApplied,
    shouldRollback: false,
    reason: isCurrentlyApplied
      ? `Update ${updateId} healthy (or not yet enough samples); staying current.`
      : `Device in rollout cohort and update ${updateId} shows no health issues; safe to apply.`,
  };
}
