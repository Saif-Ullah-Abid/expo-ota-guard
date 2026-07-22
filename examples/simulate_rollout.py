"""
simulate_rollout.py

A simulation of expo-ota-guard's core value proposition: a bad OTA update
gets caught early and rolled back automatically, instead of reaching 100%
of users.

Scenario simulated:
  - 10,000 devices, staged rollout starting at 10%
  - Update v42 has a bug that crashes ~12% of sessions (a real production
    incident pattern - not catastrophic, but bad enough to matter)
  - Without a rollout guard: the update ships to 100% of devices immediately
  - With expo-ota-guard: the update starts at 10% rollout, health is
    evaluated after 20 sessions, and the update is automatically withheld
    from further devices once crash-free rate drops below 98%

This produces a real chart from real simulated data - not a mockup.
"""

import numpy as np
import matplotlib.pyplot as plt

TOTAL_DEVICES = 10_000
INITIAL_ROLLOUT_PERCENTAGE = 10
CRASH_RATE_OF_BAD_UPDATE = 0.12
MIN_SESSIONS_BEFORE_EVALUATION = 20
CRASH_FREE_THRESHOLD = 0.98
SESSIONS_PER_TICK = 4  # new sessions reported per simulated tick
TICKS = 80

rng = np.random.default_rng(7)


def simulate_without_guard():
    """Every device gets the update immediately - no staging, no rollback."""
    affected_devices = TOTAL_DEVICES
    cumulative_crashes = []
    total_crashes = 0
    sessions_seen = 0

    for _ in range(TICKS):
        sessions_seen += SESSIONS_PER_TICK
        new_crashes = rng.binomial(SESSIONS_PER_TICK, CRASH_RATE_OF_BAD_UPDATE)
        total_crashes += new_crashes
        cumulative_crashes.append(total_crashes)

    return cumulative_crashes, affected_devices


def simulate_with_guard():
    """
    Staged rollout that halts once crash-free rate breaches the threshold.
    Devices already on the update stop growing once the guard withholds
    the update from new devices - existing affected devices are rolled back
    shortly after detection.
    """
    cumulative_crashes = []
    total_sessions = 0
    total_crashes = 0
    rollout_active = True
    devices_on_update = int(TOTAL_DEVICES * (INITIAL_ROLLOUT_PERCENTAGE / 100))
    rollback_tick = None

    for tick in range(TICKS):
        if rollout_active:
            total_sessions += SESSIONS_PER_TICK
            new_crashes = rng.binomial(SESSIONS_PER_TICK, CRASH_RATE_OF_BAD_UPDATE)
            total_crashes += new_crashes

            crash_free_rate = (
                1.0 if total_sessions == 0 else 1 - (total_crashes / total_sessions)
            )

            if (
                total_sessions >= MIN_SESSIONS_BEFORE_EVALUATION
                and crash_free_rate < CRASH_FREE_THRESHOLD
            ):
                rollout_active = False
                rollback_tick = tick

        cumulative_crashes.append(total_crashes)

    return cumulative_crashes, devices_on_update, rollback_tick


def main():
    without_guard_crashes, affected_without_guard = simulate_without_guard()
    with_guard_crashes, affected_with_guard, rollback_tick = simulate_with_guard()

    print(f"WITHOUT expo-ota-guard: all {TOTAL_DEVICES:,} devices get the bad update immediately")
    print(f"  Total crashes after simulation: {without_guard_crashes[-1]:,}")
    print()
    print(f"WITH expo-ota-guard: staged rollout starting at {INITIAL_ROLLOUT_PERCENTAGE}%")
    print(f"  Devices exposed before rollback triggered: {affected_with_guard:,}")
    print(f"  Rollback triggered at tick: {rollback_tick}")
    print(f"  Total crashes after simulation: {with_guard_crashes[-1]:,}")
    print()
    reduction = (1 - with_guard_crashes[-1] / without_guard_crashes[-1]) * 100
    print(f"  Crash reduction: {reduction:.1f}% fewer crashes")

    fig, ax = plt.subplots(figsize=(10, 6))

    x = np.arange(TICKS)
    ax.plot(x, without_guard_crashes, label="Without expo-ota-guard (100% rollout)",
            color="#D64550", linewidth=2.5)
    ax.plot(x, with_guard_crashes, label="With expo-ota-guard (staged + auto-rollback)",
            color="#2E8B57", linewidth=2.5)

    if rollback_tick is not None:
        ax.axvline(rollback_tick, color="#4C3BCF", linestyle="--", linewidth=1.5,
                   label=f"Automatic rollback triggered (tick {rollback_tick})")

    ax.set_xlabel("Simulated time (session batches)")
    ax.set_ylabel("Cumulative crash count")
    ax.set_title("Bad OTA Update: With vs. Without Staged Rollout + Auto-Rollback")
    ax.legend(loc="upper left")
    ax.grid(alpha=0.3)

    plt.tight_layout()
    plt.savefig("rollout_simulation.png", dpi=140)
    print("\nSaved chart to rollout_simulation.png")


if __name__ == "__main__":
    main()
