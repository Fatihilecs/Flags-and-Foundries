# Measuring performance

## On a device

1. Use the main menu and open **Settings → Performance test · 60 s**. Close other demanding apps. Use the same window size, orientation, browser, frame cap and graphics settings for each comparison.
2. Start the test and leave the game in the foreground. Switching tabs, resizing or losing the WebGL context invalidates the run. You can stop the test while the map loads or during play.
3. Wait through loading and warm-up. Measurement begins after the renderer has drawn at least ten frames and at least 2.4 seconds have passed. The simulation is paused during warm-up.
4. Copy the JSON report. If the browser blocks clipboard access, copy the selected text manually. The most recent successful report is available from Settings until you reload. No results are uploaded.
5. Repeat three times and compare medians. Record cold starts separately. To check sustained speed, try consecutive runs after the device warms up. Report the device, browser, screen size and whether hardware acceleration was enabled.

### What runs

A disposable World match uses seed 130713, one local player and 499 bots. A script places construction orders, adds patrol ships and launches missiles. The game simulates damage, movement, acquisitions and diplomacy. Each stage targets 12 seconds.

| Time | Workload |
|---|---|
| 0–12 s | Land expansion and construction |
| 12–24 s | 180 patrol ships enter combat |
| 24–36 s | 12 nuclear missiles launch |
| 36–48 s | Close-up city view with buildings and terrain |
| 48–60 s | Globe and close-range flights, 120 more ships and 6 more missiles |

Ship and missile numbers count deployments over the run. Survivors vary. Each stage changes on a rendered frame, so the final duration may slightly exceed a minute. The simulation uses the normal local tick loop. Slow devices can complete fewer ticks in the same wall-clock time. For exact gameplay comparisons, use the fixed-step tests below.

### How to read a report

| Field | Meaning |
|---|---|
| Average FPS | Completed frame intervals divided by elapsed seconds. The selected frame limit applies. |
| 1% low | 1,000 divided by the mean duration in milliseconds of the slowest 1% of intervals, rounded up to a whole number of intervals. Higher is better. |
| P95 | The 95th percentile of frame time in milliseconds. Lower is better. The budget for 30 FPS is about 33.3 ms. |
| Graph | Each bar spans one second. A long frame contributes to every second it crosses. The dashed line marks 30 FPS. |
| CPU | Time in JavaScript submitting and preparing a rendered frame, including driver waits. |
| GPU | Mean available WebGL timer samples. Unsupported hardware shows a dash. Disjoint samples are discarded. |
| Simulation | Time per simulation step. The JSON includes the total measured ticks. |
| JS heap | Largest sampled JavaScript heap estimate. It excludes native memory and graphics allocations. Availability varies. |
| Draws and objects | Mean instrumented draw calls and submitted 3D instances per measured frame. |
| Resolution | Render buffer dimensions on the last sampled frame. Automatic resolution can change during the test. |

These timings can overlap. Adding them together will overstate frame time. The suggested cap considers the slowest stages and frame times and respects the active limit. It never changes settings. A dash or a null value means the corresponding measurement was unavailable.

## Headless comparisons

Use Node 22 and the locked dependencies. Run each command separately on an otherwise idle machine. An optional output directory saves snapshots outside the timed loops. Keep those snapshots out of version control.

```sh
npm run perf:strategy -- ../faf-results
npm run perf:routes -- ../faf-results 700
npm run perf:battle -- ../faf-results 600
npm run prepare:sea -- --check
```

- **Strategy** runs one warm-up and five timed repetitions of 240 simulation steps for small and large fleets and air defenses. The fixtures use synthetic water and routes to isolate unit targeting.
- **Routes** draws seeded coastal tile pairs for each shipped grid. The final argument sets the count per map. It benchmarks live routing after graph construction. Empty paths are included.
- **Battle** advances a full World simulation by a fixed number of ticks. It reports setup separately. Snapshots include player state, structures, shipping, unit state and RNG state sampled every 100 ticks, plus the final territory and name-depth grids.
- **Sea cache** rebuilds and checks the full area and portal graph against the checked-in files. It prints graph construction and in-memory decompression plus installation times. It excludes download and the rest of match startup. See [rebuilding fixtures](DEVELOPMENT.md#rebuilding-fixtures).

For a comparison with an older revision, run the same three measurement scripts and map reader against its source using the same grids. Use separate output directories, compare corresponding snapshot files byte for byte and alternate the order of the two revisions. Keep CPU measurements separate from browser frame rates.

## Browser checks

Start a production preview and a disposable Chromium profile with WebGL 2 and remote debugging on loopback. Use the same ports as the [smoke test](DEVELOPMENT.md#browser-smoke-test).

```sh
npm run test:ui
npm run test:benchmark
```

Set `PORT` and `CDP_PORT` for non-default ports. The second command accepts `BENCH_LANG`, `BENCH_WIDTH`, `BENCH_HEIGHT` and `BENCH_CAP` (0 unlimited, 1 for 30, 2 for 45, 3 for 60). Set `BENCH_DIR` to an existing directory to save the report and interface captures. Turn on `BENCH_SHOTS=1` only for visual inspections. Capturing in-game frames can interfere with timing.

The regular suite also covers bot turn order, searches crossing the World seam, viewport culling, reusable uploads, GPU timer lifecycle, frame statistics, corrupted navigation data and resource cleanup.

## 0.1.3 test results

All 136 automated tests passed in each local checkout. The following measurements compare the previous simulation with this candidate on the same ARM64 environment using Node 22.16. Times are in milliseconds. Lower is faster.

| Workload | Previous | 0.1.3 |
|---|---:|---:|
| 500 countries, 600 simulation ticks | 34,922 | 20,041 |
| World, 700 route queries | 5,115 | 2,064 |
| Europe, 700 route queries | 2,684 | 1,203 |
| 360 warships and 360 transports, 240 ticks | 753 | 155 |
| 220 defenses and 180 missiles, 240 ticks | 937 | 119 |

Battle and route totals come from one paired run. Unit stress times are medians of five repetitions after warm-up. All eight outputs matched byte for byte, including 1,400 route results, sampled battle states, ownership and name-depth grids. The 500-country simulation took 42.6% less time. These CPU results do not predict device FPS.

Chromium with software WebGL completed all five scenes, cancellation, settings preservation, copying and reopening the last result. Before the final graphics capability query was moved to startup, a diagnostic run at 844 × 390 averaged 5.1 FPS. Hardware-accelerated Android performance and sustained 30 FPS remain unverified.


## Source provenance

The [0.1.2 inventory](PROVENANCE.md) is historical. This revision adds match cleanup and reusable state to three previously unchanged upstream files, [BorderManager](../src/game/BorderManager.ts), [GameData](../src/game/GameData.ts) and [TerritoryRenderingManager](../src/renderer/manager/TerritoryRenderingManager.ts). The [upstream MIT notice](../THIRD_PARTY_MIT.txt) remains in place. The community sea caches are generated from the community grids.
