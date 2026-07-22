import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isDeviceInRollout, fnv1aHash } from "../src/bucketing";

describe("fnv1aHash", () => {
  it("produces a deterministic result for the same input", () => {
    const a = fnv1aHash("device-123:update-abc");
    const b = fnv1aHash("device-123:update-abc");
    assert.strictEqual(a, b);
  });

  it("produces different results for different inputs (no trivial collisions)", () => {
    const a = fnv1aHash("device-123:update-abc");
    const b = fnv1aHash("device-124:update-abc");
    assert.notStrictEqual(a, b);
  });

  it("always returns a non-negative 32-bit integer", () => {
    for (const input of ["a", "device-999", "", "unicode-test-rocket"]) {
      const hash = fnv1aHash(input);
      assert.ok(hash >= 0);
      assert.ok(Number.isInteger(hash));
    }
  });
});

describe("isDeviceInRollout", () => {
  it("always includes every device at 100% rollout", () => {
    for (let i = 0; i < 50; i++) {
      assert.strictEqual(
        isDeviceInRollout({
          deviceId: `device-${i}`,
          updateId: "update-1",
          rolloutPercentage: 100,
        }),
        true
      );
    }
  });

  it("always excludes every device at 0% rollout", () => {
    for (let i = 0; i < 50; i++) {
      assert.strictEqual(
        isDeviceInRollout({
          deviceId: `device-${i}`,
          updateId: "update-1",
          rolloutPercentage: 0,
        }),
        false
      );
    }
  });

  it("is deterministic - same device + update always gets the same decision", () => {
    const input = {
      deviceId: "device-42",
      updateId: "update-99",
      rolloutPercentage: 30,
    };
    const first = isDeviceInRollout(input);
    const second = isDeviceInRollout(input);
    assert.strictEqual(first, second);
  });

  it("re-buckets the same device independently for a different update", () => {
    const deviceIds = Array.from({ length: 200 }, (_, i) => `device-${i}`);

    const cohortForUpdateA = deviceIds.filter((id) =>
      isDeviceInRollout({ deviceId: id, updateId: "update-A", rolloutPercentage: 50 })
    );
    const cohortForUpdateB = deviceIds.filter((id) =>
      isDeviceInRollout({ deviceId: id, updateId: "update-B", rolloutPercentage: 50 })
    );

    assert.notDeepStrictEqual(cohortForUpdateA, cohortForUpdateB);
  });

  it("distributes devices roughly proportionally to the target percentage", () => {
    const deviceIds = Array.from({ length: 5000 }, (_, i) => `device-${i}`);
    const targetPercentage = 20;

    const inCohortCount = deviceIds.filter((id) =>
      isDeviceInRollout({
        deviceId: id,
        updateId: "update-distribution-test",
        rolloutPercentage: targetPercentage,
      })
    ).length;

    const actualPercentage = (inCohortCount / deviceIds.length) * 100;

    assert.ok(actualPercentage > targetPercentage - 3);
    assert.ok(actualPercentage < targetPercentage + 3);
  });
});
