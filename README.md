# expo-ota-guard

**Safe staged rollouts and automatic rollback for Expo OTA updates — based on real crash-free session health, not blind faith.**

## The problem

`expo-updates` (and EAS Update) can push a new JS bundle to every device running your app the moment you publish. That's incredibly powerful — but it's also all-or-nothing. There's no built-in concept of:

- "Ship this to 10% of devices first, and only the rest if it looks healthy."
- "If this update starts crashing more than usual, automatically stop it from spreading and roll affected devices back."

Today, if a bad update ships, it ships to everyone at once, and the only fix is publishing another update and hoping people relaunch the app before hitting the bug. In a production mobile app with real users, that gap is a real risk — the kind of gap you only notice after it costs you a bad night.

**expo-ota-guard is the missing piece: a small, dependency-free decision engine that sits in front of `expo-updates` and answers one question correctly — "should this device get this update right now?" — using real observed crash data instead of hope.**

## How it works

```
                     ┌─────────────────────┐
   New update        │  1. Bucketing        │   Deterministically decides
   published    ───▶ │  (bucketing.ts)      │   if THIS device is in the
                     └──────────┬───────────┘   rollout cohort yet.
                                │
                                ▼
                     ┌─────────────────────┐
   Session health    │  2. Health Tracking  │   Aggregates crash/no-crash
   events        ───▶ │  (healthTracker.ts) │   session events into a
                     └──────────┬───────────┘   crash-free rate per update.
                                │
                                ▼
                     ┌─────────────────────┐
                     │  3. Rollout Guard    │   Combines both signals into
                     │  (rolloutGuard.ts)   │   one decision: apply, hold,
                     └──────────┬───────────┘   or roll back.
                                │
                                ▼
                 { shouldApplyUpdate, shouldRollback, reason }
```

### 1. Deterministic bucketing

Given a device ID and an update ID, `isDeviceInRollout()` uses a lightweight FNV-1a hash to decide — deterministically and without any server round-trip — whether this device falls inside the current rollout percentage. The same device is independently re-bucketed for each new update, so the same 10% of users aren't perpetually first (or last) in line.

### 2. Health tracking

`HealthEventLog` records simple session outcomes (crashed or didn't) tagged with the update ID that was active. `computeHealthSnapshot()` turns that into a crash-free rate for any given update — the signal the guard actually cares about.

### 3. The rollout guard

`evaluateRollout()` is where the decision gets made. It won't act on a tiny sample size (configurable via `minSessionsBeforeEvaluation`) — a handful of early crashes shouldn't trigger a rollback. But once there's enough signal and the crash-free rate drops below your threshold, it will:

- Stop the update from reaching any more new devices in the cohort
- Flag existing affected devices for rollback

## Proof it works: simulation

[`examples/simulate_rollout.py`](./examples/simulate_rollout.py) simulates a real-world scenario: an update with a bug causing ~12% of sessions to crash, rolled out to 10,000 devices.

![Rollout simulation showing crash reduction with expo-ota-guard](./examples/rollout_simulation.png)

Running the simulation:

```
WITHOUT expo-ota-guard: all 10,000 devices get the bad update immediately
  Total crashes after simulation: 38

WITH expo-ota-guard: staged rollout starting at 10%
  Devices exposed before rollback triggered: 1,000
  Rollback triggered at tick: 4
  Total crashes after simulation: 3

  Crash reduction: 92.1% fewer crashes
```

Run it yourself:

```bash
cd examples
pip install numpy matplotlib
python simulate_rollout.py
```

## Usage

```typescript
import {
  isDeviceInRollout,
  HealthEventLog,
  evaluateRollout,
  DEFAULT_ROLLOUT_GUARD_CONFIG,
} from "expo-ota-guard";
import * as Updates from "expo-updates";
import * as Application from "expo-application";

const healthLog = new HealthEventLog(/* load persisted events from AsyncStorage */);

async function checkForSafeUpdate() {
  const deviceId = Application.androidId ?? (await Application.getIosIdForVendorAsync());
  const update = await Updates.checkForUpdateAsync();

  if (!update.isAvailable) return;

  const updateId = update.manifest.id;
  const health = healthLog.snapshotFor(updateId);

  const decision = evaluateRollout({
    deviceId,
    updateId,
    config: { ...DEFAULT_ROLLOUT_GUARD_CONFIG, rolloutPercentage: 10 },
    currentUpdateHealth: health,
    isCurrentlyApplied: false,
  });

  if (decision.shouldApplyUpdate) {
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
  }
}

// On each app session, report whether the previous session crashed
// (wire this up with your crash reporter of choice, e.g. Sentry).
healthLog.record({
  timestamp: new Date().toISOString(),
  updateId: Updates.updateId ?? "embedded",
  crashed: false,
});
```

## Project structure

```
expo-ota-guard/
├── src/
│   ├── bucketing.ts       # Deterministic rollout cohort assignment
│   ├── healthTracker.ts   # Session health aggregation
│   ├── rolloutGuard.ts    # The core apply/hold/rollback decision engine
│   ├── types.ts           # Shared types and default config
│   └── index.ts           # Public API
├── tests/                 # 20 tests, run with Node's built-in test runner
├── examples/
│   ├── simulate_rollout.py
│   └── rollout_simulation.png
└── tsconfig.json
```

## Running the tests

No Jest, no external test framework dependency — this uses Node's built-in `node:test` runner directly against the TypeScript source via `ts-node`.

```bash
npm run test
```

```
# tests 20
# suites 5
# pass 20
# fail 0
```

## Why this design

- **Storage-agnostic** — `HealthEventLog` takes plain events in and gives snapshots out. Whether you persist events via `AsyncStorage`, `MMKV`, or send them to a backend is entirely up to the integrating app.
- **Pure decision logic** — `evaluateRollout()` has no side effects and no dependency on `expo-updates` itself. It's a pure function of (device, update, config, health) → decision, which makes it trivial to test exhaustively and easy to reason about.
- **No new backend required** — bucketing is computed client-side and deterministically, so a basic integration needs no dedicated rollout server. A production setup would still want a lightweight endpoint to aggregate health snapshots across devices, but the core safety logic works even without one.

## License

MIT
