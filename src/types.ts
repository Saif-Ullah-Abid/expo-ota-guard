/**
 * types.ts
 *
 * Shared types for the health tracking and rollout guard system.
 */

export interface SessionHealthEvent {
  /** ISO timestamp of when this session started. */
  timestamp: string;
  /** The update ID that was active during this session. */
  updateId: string;
  /** Whether the session ended in a crash (true) or normally (false). */
  crashed: boolean;
}

export interface HealthSnapshot {
  updateId: string;
  totalSessions: number;
  crashedSessions: number;
  crashFreeRate: number; // 0.0 - 1.0
}

export interface RolloutDecision {
  /** Whether the update should be fetched/applied on this device right now. */
  shouldApplyUpdate: boolean;
  /** Whether an already-applied update should be rolled back. */
  shouldRollback: boolean;
  /** Human-readable reason, useful for logs/telemetry. */
  reason: string;
}

export interface RolloutGuardConfig {
  /** Target rollout percentage for the current update, 0-100. */
  rolloutPercentage: number;
  /**
   * Minimum number of sessions to observe on an update before its health
   * data is considered statistically meaningful enough to act on.
   */
  minSessionsBeforeEvaluation: number;
  /**
   * If crash-free rate drops below this threshold (after the minimum
   * sample size is met), the update is considered unhealthy and eligible
   * for automatic rollback.
   */
  crashFreeRateThreshold: number; // e.g. 0.98 = 98% crash-free required
}

export const DEFAULT_ROLLOUT_GUARD_CONFIG: RolloutGuardConfig = {
  rolloutPercentage: 100,
  minSessionsBeforeEvaluation: 20,
  crashFreeRateThreshold: 0.98,
};
