/**
 * healthTracker.ts
 *
 * Aggregates raw session health events (did this session crash or not)
 * into a per-update health snapshot: total sessions, crashed sessions,
 * and the resulting crash-free rate.
 *
 * This is intentionally storage-agnostic - it operates on an in-memory
 * array of events. In a real app, events would be persisted (e.g. via
 * AsyncStorage or sent to a lightweight backend) and loaded back in here.
 * Keeping this pure and storage-agnostic makes it trivial to unit test
 * and to swap the storage layer without touching the health logic.
 */

import { SessionHealthEvent, HealthSnapshot } from "./types";

export function computeHealthSnapshot(
  events: SessionHealthEvent[],
  updateId: string
): HealthSnapshot {
  const relevant = events.filter((e) => e.updateId === updateId);

  const totalSessions = relevant.length;
  const crashedSessions = relevant.filter((e) => e.crashed).length;

  const crashFreeRate =
    totalSessions === 0 ? 1 : (totalSessions - crashedSessions) / totalSessions;

  return {
    updateId,
    totalSessions,
    crashedSessions,
    crashFreeRate,
  };
}

/**
 * Simple in-memory event log with a persistence hook, so a real app can
 * plug in AsyncStorage (or any store) without changing calling code.
 */
export class HealthEventLog {
  private events: SessionHealthEvent[] = [];

  constructor(initialEvents: SessionHealthEvent[] = []) {
    this.events = [...initialEvents];
  }

  record(event: SessionHealthEvent): void {
    this.events.push(event);
  }

  all(): SessionHealthEvent[] {
    return [...this.events];
  }

  snapshotFor(updateId: string): HealthSnapshot {
    return computeHealthSnapshot(this.events, updateId);
  }
}
