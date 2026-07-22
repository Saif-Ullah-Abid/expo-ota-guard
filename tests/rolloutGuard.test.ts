import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateRollout } from "../src/rolloutGuard";
import { DEFAULT_ROLLOUT_GUARD_CONFIG } from "../src/types";

describe("evaluateRollout", () => {
  it("withholds the update from a device not in the rollout cohort", () => {
    const decision = evaluateRollout({
      deviceId: "device-guaranteed-out",
      updateId: "update-1",
      config: { ...DEFAULT_ROLLOUT_GUARD_CONFIG, rolloutPercentage: 0 },
      currentUpdateHealth: {
        updateId: "update-1",
        totalSessions: 0,
        crashedSessions: 0,
        crashFreeRate: 1,
      },
      isCurrentlyApplied: false,
    });

    assert.strictEqual(decision.shouldApplyUpdate, false);
    assert.strictEqual(decision.shouldRollback, false);
  });

  it("applies the update to a device in cohort when there's no health data yet", () => {
    const decision = evaluateRollout({
      deviceId: "device-1",
      updateId: "update-1",
      config: { ...DEFAULT_ROLLOUT_GUARD_CONFIG, rolloutPercentage: 100 },
      currentUpdateHealth: {
        updateId: "update-1",
        totalSessions: 0,
        crashedSessions: 0,
        crashFreeRate: 1,
      },
      isCurrentlyApplied: false,
    });

    assert.strictEqual(decision.shouldApplyUpdate, true);
    assert.strictEqual(decision.shouldRollback, false);
  });

  it("does NOT roll back an unhealthy-looking update if sample size is too small", () => {
    const decision = evaluateRollout({
      deviceId: "device-1",
      updateId: "update-1",
      config: {
        rolloutPercentage: 100,
        minSessionsBeforeEvaluation: 20,
        crashFreeRateThreshold: 0.98,
      },
      currentUpdateHealth: {
        updateId: "update-1",
        totalSessions: 3,
        crashedSessions: 2,
        crashFreeRate: 1 / 3,
      },
      isCurrentlyApplied: true,
    });

    assert.strictEqual(decision.shouldRollback, false);
  });

  it("triggers a rollback once enough sessions confirm the update is unhealthy", () => {
    const decision = evaluateRollout({
      deviceId: "device-1",
      updateId: "update-1",
      config: {
        rolloutPercentage: 100,
        minSessionsBeforeEvaluation: 20,
        crashFreeRateThreshold: 0.98,
      },
      currentUpdateHealth: {
        updateId: "update-1",
        totalSessions: 50,
        crashedSessions: 5,
        crashFreeRate: 0.9,
      },
      isCurrentlyApplied: true,
    });

    assert.strictEqual(decision.shouldRollback, true);
    assert.match(decision.reason, /crash-free rate/i);
  });

  it("does not roll back a healthy, well-sampled update", () => {
    const decision = evaluateRollout({
      deviceId: "device-1",
      updateId: "update-1",
      config: {
        rolloutPercentage: 100,
        minSessionsBeforeEvaluation: 20,
        crashFreeRateThreshold: 0.98,
      },
      currentUpdateHealth: {
        updateId: "update-1",
        totalSessions: 500,
        crashedSessions: 2,
        crashFreeRate: 0.996,
      },
      isCurrentlyApplied: true,
    });

    assert.strictEqual(decision.shouldRollback, false);
    assert.strictEqual(decision.shouldApplyUpdate, false);
  });

  it("withholds an already-flagged-unhealthy update from new devices entering the cohort", () => {
    const decision = evaluateRollout({
      deviceId: "device-new",
      updateId: "update-1",
      config: { ...DEFAULT_ROLLOUT_GUARD_CONFIG, rolloutPercentage: 100 },
      currentUpdateHealth: {
        updateId: "update-1",
        totalSessions: 100,
        crashedSessions: 20,
        crashFreeRate: 0.8,
      },
      isCurrentlyApplied: false,
    });

    assert.strictEqual(decision.shouldApplyUpdate, false);
    assert.match(decision.reason, /withholding/i);
  });
});
