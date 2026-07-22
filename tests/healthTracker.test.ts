import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeHealthSnapshot, HealthEventLog } from "../src/healthTracker";
import { SessionHealthEvent } from "../src/types";

function makeEvent(updateId: string, crashed: boolean): SessionHealthEvent {
  return { timestamp: new Date().toISOString(), updateId, crashed };
}

describe("computeHealthSnapshot", () => {
  it("returns crash-free rate of 1 when there are no sessions yet", () => {
    const snapshot = computeHealthSnapshot([], "update-1");
    assert.strictEqual(snapshot.totalSessions, 0);
    assert.strictEqual(snapshot.crashFreeRate, 1);
  });

  it("correctly computes crash-free rate for a mix of sessions", () => {
    const events = [
      makeEvent("update-1", false),
      makeEvent("update-1", false),
      makeEvent("update-1", true),
      makeEvent("update-1", false),
    ];

    const snapshot = computeHealthSnapshot(events, "update-1");

    assert.strictEqual(snapshot.totalSessions, 4);
    assert.strictEqual(snapshot.crashedSessions, 1);
    assert.strictEqual(snapshot.crashFreeRate, 0.75);
  });

  it("only considers events matching the given updateId", () => {
    const events = [
      makeEvent("update-1", true),
      makeEvent("update-2", false),
      makeEvent("update-2", false),
    ];

    const snapshot = computeHealthSnapshot(events, "update-2");

    assert.strictEqual(snapshot.totalSessions, 2);
    assert.strictEqual(snapshot.crashedSessions, 0);
    assert.strictEqual(snapshot.crashFreeRate, 1);
  });
});

describe("HealthEventLog", () => {
  it("records events and returns them via all()", () => {
    const log = new HealthEventLog();
    log.record(makeEvent("update-1", false));
    log.record(makeEvent("update-1", true));

    assert.strictEqual(log.all().length, 2);
  });

  it("can be seeded with initial events (e.g. loaded from storage)", () => {
    const seeded = [makeEvent("update-1", false), makeEvent("update-1", false)];
    const log = new HealthEventLog(seeded);

    assert.strictEqual(log.all().length, 2);
    assert.strictEqual(log.snapshotFor("update-1").crashFreeRate, 1);
  });

  it("produces an accurate snapshot after mixed recording", () => {
    const log = new HealthEventLog();
    for (let i = 0; i < 8; i++) log.record(makeEvent("update-5", false));
    for (let i = 0; i < 2; i++) log.record(makeEvent("update-5", true));

    const snapshot = log.snapshotFor("update-5");
    assert.strictEqual(snapshot.totalSessions, 10);
    assert.strictEqual(snapshot.crashedSessions, 2);
    assert.strictEqual(snapshot.crashFreeRate, 0.8);
  });
});
