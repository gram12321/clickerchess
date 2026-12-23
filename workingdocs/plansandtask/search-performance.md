# Search performance investigation

## Objective and status

**Status: complete for the reported optimization slice and deeper fixed-budget
differential comparison.** Pre-edit baseline, final unprofiled comparisons,
and the reported correctness checks are recorded below. Broader performance
questions and future optimization ideas remain unselected.

This report records a repeatable baseline and one measured optimization slice
for AI search. It does not claim the results generalize beyond the listed
fixtures and options, or commit to further optimization or an algorithm change.

The [probability-search memo](../ai-probability-search.md) documents bounded
alpha-beta search with exact evaluation of ranged-evasion and Knight
double-damage outcomes. Treat that as context, not a substitute for confirming
the implementation and options used for the measurements.

> **Performance-data status:** The pre-edit measurements and final unprofiled
> comparison below apply only to the listed fixtures and fixed options. They
> are not a general performance guarantee or a comparison with another chess
> engine. The V8 profile is pre-edit and separate from the timing runs.

## Baseline methodology

- Within each before/after run set, hold the build/runtime, search options,
  game setup, and input position constant. Record the revision or working-tree
  identifier for each side of the comparison, plus runtime/browser and version,
  machine, relevant worker settings, search limits, side to move, and random
  seed where applicable.
- Use reproducible, game-valid snapshots. Prefer captured legal-game states or
  fixtures built through the existing rules; record each snapshot's source and
  stable fingerprint. Confirm the position and legal actions before measuring.
- Run controlled repeated samples. If both cold-start and warmed samples are
  collected, report them separately. Keep profiled runs distinct from
  unprofiled timing runs so profiler overhead is not mistaken for search cost.
  Avoid concurrent workload where possible and record conditions that could
  not be controlled.
- Measure search time separately from end-to-end worker or turn latency when
  available. Capture the metrics the implementation actually exposes:
  visited nodes, completed depth, budget/iteration termination, legal-action
  counts, and chance branches or outcomes. Do not infer missing counters.
- Record the returned action, score, completed depth, and principal variation
  when available, alongside timing. This lets performance comparisons retain
  decision and search-completion context.
- Summarize repeated samples with their observed distribution, not only the
  fastest run or a single average. Report tail percentiles only when the sample
  count supports a reliable estimate. Keep unlike fixtures, configurations,
  and environments separate.

## Captured pre-edit baseline and profile

These are the supplied, verified pre-edit measurements. Source artifacts were
`baseline-results.json` and
`baseline-profile-results-profile-calltree.txt` in the session files.

### Environment and conditions

- Windows x64; Node.js 26.15.1 / V8 14.6; Intel Core i7-9750H at 2.60 GHz.
  The machine was shared during measurement.
- The result artifact records Git HEAD
  `95c88c5dc0584e026232af558bea462885ae97c5`; its working tree was dirty, so
  these results describe the captured worktree state, not a clean checkout.
- Search positions and setup were constructed before measured search/analysis
  calls. Timings use external `performance.now` measurements. Simulation
  timings cover `runMatch`; imports, warm-up, and report writing are excluded.
- One warm-up was performed before three measured runs; no separate cold-start
  sample set was collected. The simulation seed was `20261223`.

| Workload | Fixed options | Per-run result |
|---|---|---|
| Search | `maxDepth: 3`, `maxNodes: 192` | All three captured search fixtures reached the node limit at completed depth 1. |
| Analysis | `maxDepth: 2`, `maxNodes: 300`, `maxLines: 3`, `continueAfterTime: true` | Starting position completed depth 2; midgame and ability-heavy fixtures reached the node limit at completed depth 1. |
| Seeded simulation | `maxPlies: 4`, `maxNodes: 64` per turn, `openingPlies: 0` | Four-ply runs; 256 total nodes per recorded simulation. |

### Search and analysis timings

Timings are milliseconds, in capture order. Node counts and depth are from the
captured result snapshots.

| Search fixture | Search timings | Nodes; completed depth |
|---|---|---|
| Starting position | 1378.5 / 1116.1 / 1041.9 | 192; depth 1, node-limited |
| Legal midgame | 2106.9 / 1801.0 / 2405.1 | 192; depth 1, node-limited |
| Synthetic ability-heavy | 1475.1 / 1765.6 / 2094.7 | 192; depth 1, node-limited |

| Analysis fixture | Analysis timings | Nodes; completed depth |
|---|---|---|
| Starting position | 2127.7 / 2298.5 / 1779.2 | 266; depth 2 |
| Legal midgame | 3373.4 / 2520.9 / 1490.1 | 300; depth 1, node-limited |
| Synthetic ability-heavy | 1070.4 / 1430.2 / 1494.5 | 300; depth 1, node-limited |

### Seeded simulation timings

These are simulation-run timings, not additional search-position benchmarks.
The bishop-pressure scenario was used only in simulation.

| Simulation scenario | Timings | Nodes |
|---|---|---|
| Starting position, default setup | 1659.3 / 1740.4 / 2815.1 ms | 256 |
| Bishop-pressure | 418.8 / 425.2 / 474.5 ms | 256 |

### Separate aggregate CPU profile

The V8 CPU profile was a separate run across the workloads, with a reduced
profile budget (search `maxNodes: 96`, analysis `maxNodes: 150`, simulation
`maxPlies: 1` and `maxNodes: 32` per turn). It recorded 5,452 samples and
7,249.4 ms of sampled CPU; the sampling interval is unknown. These are sampled
self-time estimates, not wall-clock timings, and the aggregate profile does
not attribute cost to individual fixtures.

| Function | Sampled self time | Samples |
|---|---:|---:|
| `getCheckThreats` | 1529.8 ms | 1183 |
| `collectActions` | 1507.8 ms | 1159 |
| `previewBoard` | 1435.5 ms | 1074 |

Call stacks also prominently include evaluation mobility checks through
`getLegalActions` and transition legality checks through
`applyAction` → `hasLegalAction` → `getLegalActions`. These profile findings
identify paths for follow-up, not a selected optimization or proof of a
per-fixture bottleneck.

## Final unprofiled comparison (reported)

The supplied final unprofiled benchmark used the same fixtures and fixed
options as the pre-edit run, with three warm runs per workload. Entries show
the pre-edit median, final median, and supplied pre/post ratio; the ratio is
specific to that fixture and configuration.

| Workload | Fixture | Fixed options | Pre-edit median | Final median | Speedup |
|---|---|---|---:|---:|---:|
| Search | Starting | `maxDepth: 3`, `maxNodes: 192` | 1116.06 ms | 114.79 ms | 9.72× |
| Search | Midgame | `maxDepth: 3`, `maxNodes: 192` | 2106.86 ms | 163.69 ms | 12.87× |
| Search | Ability-heavy | `maxDepth: 3`, `maxNodes: 192` | 1765.55 ms | 95.34 ms | 18.52× |
| Analysis | Starting | `maxDepth: 2`, `maxNodes: 300`, `maxLines: 3`, `continueAfterTime: true` | 2127.71 ms | 167.12 ms | 12.73× |
| Analysis | Midgame | `maxDepth: 2`, `maxNodes: 300`, `maxLines: 3`, `continueAfterTime: true` | 2520.90 ms | 366.23 ms | 6.88× |
| Analysis | Ability-heavy | `maxDepth: 2`, `maxNodes: 300`, `maxLines: 3`, `continueAfterTime: true` | 1430.21 ms | 144.29 ms | 9.91× |
| Simulation | Starting | `maxPlies: 4`, `maxNodes: 64` per turn, `openingPlies: 0`, seed `20261223` | 1740.40 ms | 181.44 ms | 9.59× |
| Simulation | Bishop-pressure | `maxPlies: 4`, `maxNodes: 64` per turn, `openingPlies: 0`, seed `20261223` | 425.23 ms | 33.45 ms | 12.71× |

### Final run timings

These are the three final unprofiled measurements in capture order, not sorted,
in milliseconds.

| Workload | Fixture | Final timings (ms; capture order) |
|---|---|---|
| Search | Starting | 122.5 / 110.9 / 114.8 |
| Search | Midgame | 171.0 / 156.6 / 163.7 |
| Search | Ability-heavy | 95.3 / 105.1 / 91.2 |
| Analysis | Starting | 159.6 / 167.1 / 184.0 |
| Analysis | Midgame | 279.0 / 366.2 / 581.5 |
| Analysis | Ability-heavy | 176.9 / 144.3 / 135.8 |
| Simulation | Starting | 181.4 / 183.4 / 178.8 |
| Simulation | Bishop-pressure | 33.4 / 36.1 / 32.6 |

Three samples per workload are not enough to claim reliable tail latency; no
tail-percentile conclusion is drawn from these runs.

Simulation comparisons use the same seeded setup as the pre-edit results. The
final timing run was unprofiled; the aggregate CPU profile above is pre-edit
only.

### Benchmark command

From the repository root:

```powershell
node .\scripts\benchmark-search.mjs
node .\scripts\benchmark-search.mjs --help
```

The default invocation writes no files. `--output <path>` optionally writes
the result to a chosen path. `--profile` is a separate profiling run and should
not be mixed with unprofiled timing results. The script constructs the
reproducible fixtures itself; it does not rely on temporary fixture artifacts.

## Changes represented by the comparison

- King-threat detection uses direct geometry, preserving threat ordering and
  existing legal-action behavior, including promotion and evade handling.
- Existence checks short-circuit and share the defense predicate.
- Leaf evaluation reuses the already computed legal-action list.
- The trusted known-legal successor transition shares implementation with the
  validated public transition API.

## Reported correctness and verification

The following verification outcomes were supplied for this measured slice:

- All eight fixed-budget before/after snapshots deeply matched. Search
  comparisons included status, completed depth, nodes, score, and principal
  variations; analysis included ranked and partial lines; seeded simulations
  matched the complete game, history, and search diagnostics.
- An independent differential snapshot set across approximately 278
  deterministic reachable and synthetic positions matched exact SHA-256
  results for both colors, threats, response tiers, and actions.
- All 111 targeted and neighboring checks passed, including AI, rules,
  simulation, action-cursor, and battlefield checks. Typecheck and production
  build passed; the build retained its existing greater-than-500-kB chunk
  advisory.
- Browser verification passed for worker-API analysis at depth 2 and a seeded
  experiment, plus UI analysis at depth 3 and a seeded four-run, ten-ply,
  ten-node-per-turn experiment. The temporary test report was deleted and the
  Vite server was stopped.

### Deeper fixed-budget differential comparison

An independent comparison used identical snapshots on isolated committed HEAD
`95c88c5` and the current engine. Full search, analysis, and simulation
snapshots matched with zero differences, excluding elapsed time.

| Workload | Fixed options and result |
|---|---|
| Search | `maxDepth: 3`, `maxNodes: 600`; all three positions completed depth 2 with 600 nodes. |
| Analysis | `maxDepth: 2`, `maxNodes: 800`, three lines; starting used 266 nodes, midgame 321, and ability-heavy 443. All completed depth 2. |
| Seeded simulation | Six plies, `maxNodes: 128` per turn; both simulations had six calls and 768 nodes. Completed-depth totals were 6 for starting and 12 for bishop-pressure. |

This deeper run verifies fixed-budget output equivalence; it did not provide
timings or a speedup measurement.

### Interpretation limits

- The before/after comparison uses three warm runs per workload. Timings are
  noisy and were collected on a shared machine.
- In the timed comparison, search completed only depth 1 and two analysis
  fixtures also stopped at depth 1. The deeper differential completed depth 2
  for all listed positions but did not measure elapsed time. Neither run
  establishes full-depth strength or general responsiveness.
- Engine node counts are specific to these ClickerChess workloads and are not
  comparable to Stockfish node counts.
- The final speedups describe only the eight listed workload/configuration
  pairs. The pre-edit aggregate profile is not a post-edit profile, so it does
  not show which individual hot paths account for the measured gains.

## Position fixture status

Exactly these three positions were captured as search fixtures in the pre-edit
benchmark. The recorded SHA-256 values are root `positionKey` fingerprints;
retain the construction and setup details as part of each reproducible fixture.

| Captured search fixture | Details and root fingerprint | Status |
|---|---|---|
| `starting` | Default start; white to move, 32 pieces, 20 legal actions. SHA-256: `6fb8d4efbf98d51e33efe6e86a40e00b330a9cf1e4a53735d3f859a16776c807`. | Captured; pre-edit and final comparisons |
| `midgame` | Legal 20-ply deterministic Queen’s Gambit Declined position with castling and two pawn captures; white to move, 30 pieces, 43 legal actions. SHA-256: `4f51b967ff3c722dc06303e168df3a95ae753b7f89986ba7e3a4e1ba8f09371b`. | Captured; pre-edit and final comparisons |
| `ability-heavy` | Synthetic 12-unit position with both sides’ ranged Bishop/Rook, King evade, Knight double-damage, and modest stat upgrades; white to move, 47 legal actions. SHA-256: `9dc245c1efb23a386d8feaae91ae28ed49afa85183660a59ea72122d1db2048a`. | Captured; pre-edit and final comparisons |

Construction details recorded with the fixture artifact:

- `starting`: `createInitialGame(defaultSetup())`.
- `midgame` replay: `d2-d4`, `d7-d5`, `c2-c4`, `e7-e6`, `b1-c3`, `g8-f6`,
  `c1-g5`, `f8-e7`, `e2-e3`, castle `e8-g8`, `g1-f3`, `h7-h6`, `g5-h4`,
  `b7-b6`, `f1-d3`, `c8-b7`, castle `e1-g1`, `b8-c6`, capture `c4-d5`,
  capture `e6-d5`.
- `ability-heavy` placements: White King `a1`, Queen `d4`, Rook `a4`, Bishop
  `c4`, Knight `f3`, Pawn `c3`; Black King `h8`, Queen `e5`, Rook `h5`,
  Bishop `f8`, Knight `c6`, Pawn `f7`. For both sides, enable ranged Bishops,
  ranged Rooks, King evade, and Knight double damage; set Bishop and Rook range
  and ranged-damage levels to 2, King HP to 1, Knight melee to 1, and Queen
  range to 1.

The other proposed search fixture rows were **not** captured in either
comparison:

| Proposed fixture | Status |
|---|---|
| High-branching position | Future benchmark candidate; coverage through existing tests has not been confirmed here. |
| Tactical result control | Future benchmark candidate or correctness-test case; coverage has not been confirmed here. |
| Single ranged-evasion chance | Future benchmark candidate or correctness-test case; coverage has not been confirmed here. |
| Single Knight double-damage chance | Future benchmark candidate or correctness-test case; coverage has not been confirmed here. |
| Multiple or mixed chance events | Future stress fixture; coverage through tests has not been confirmed here. |
| Low-mobility or terminal control | Future benchmark candidate or correctness-test case; coverage has not been confirmed here. |

The bishop-pressure scenario above is simulation-only, not a captured search
fixture. Do not manufacture an invalid state to obtain a desired branch count.
Validate any future synthetic fixture through the game rules before measuring.

## Staged investigation and optimization

The table records the completed measured slice and gates for future work;
future candidates are not approved implementation choices.

| Stage | Work | Gate to proceed |
|---|---|---|
| Baseline | Confirm the active implementation and options, validate fixtures, collect controlled baseline timings and available search counters. | Pre-edit and final unprofiled results recorded for the same three search fixtures, analysis positions, and simulation scenarios. |
| Profile | Attribute cost using profiling separate from timing runs; identify whether time is dominated by action generation, transitions, evaluation, chance branching, or another measured path. | Pre-edit aggregate profile recorded. Final timing is unprofiled; no post-edit CPU profile or per-function gain attribution is claimed. |
| Local candidates | Reduce repeated threat, defense, legal-action, and transition work where the profile points. | The reported changes were compared under fixed budgets; outputs matched and targeted checks passed. |
| State reuse and caching | Consider reuse across nodes only after verifying that cache identity includes every state component that affects legal actions, outcomes, setup, or repetition. | No transposition table was part of this slice. Any future cache requires complete repetition/setup identity; the [engine handoff](alpha-beta-engine-handoff.md) documents earlier key limitations. |
| Chance-branch handling | Consider only mathematically valid pruning or equivalent reductions that preserve the ranged-evasion and Knight double-damage probability models. Compare against exact evaluation on small, tractable positions. | No chance-model change is reported in this slice; retain exactness safeguards for any future change. |
| Resource or algorithm changes | Revisit budgets, selective depth, or another search method only if measured costs remain unacceptable after targeted candidates. | Fixed comparison options were held constant; no budget or algorithm change is reported. |

## Deferred, unselected opportunities

- Parallel simulation may be evaluated only if execution and aggregation are
  reorder-independent while ordered rating updates remain deterministic and
  cancellation behavior is preserved.
- A repetition-safe transposition table or further move-ordering work may be
  considered separately. Any cache must represent all repetition- and
  setup-relevant state.

These are possible future investigations, not selected changes or design
commitments.

## Correctness safeguards

- Keep the game rules as the source of legal actions and state transitions.
  Verify that searches do not mutate their input and that every returned action
  is legal for the measured position.
- For behavior-preserving changes, compare action, score, completed search
  depth, and principal variation where applicable. Explain tie-only differences
  rather than silently treating them as equivalent.
- Preserve exact chance evaluation unless an explicitly reviewed change says
  otherwise. Use small positions with independently checkable outcomes as
  correctness references; chance branches must use values valid for the
  weighted expectation, not unverified pruned bounds.
- Check terminal wins, losses, and draws, deterministic repeatability, and the
  documented behavior when a search limit interrupts an iteration. Add focused
  regression coverage for any measured case that is changed.
- Do not add transposition caching until the cache key is proven to include
  state relevant to repetition and setup as well as the board position.
- Keep performance and decision-quality results separate. A faster search is
  not sufficient evidence if it changes a selected action or weakens a known
  tactical result without an explicitly accepted tradeoff.

## Work tracker and results

| Responsibility | Owner | Status |
|---|---|---|
| Capture comparable post-edit measurements and profiles | Baseline/profiling agent | Complete for the reported slice and deeper fixed-budget differential comparison |
| Validate chance-position fixtures and correctness expectations against the rules | Rules agent | Complete for the reported fixed-snapshot and differential correctness results |
| Review search/evaluation profile findings and identify evidence-backed candidates | Search/evaluation agent | Complete for the reported changes and measured fixture comparisons; no additional candidate selected |
| Assess transition/state-copy costs and candidates indicated by profiling | Transition agent | Complete for the reported trusted successor-transition change and equivalence checks |
| Maintain this plan and record supplied, verified outcomes without treating estimates as results | Documentation agent | Complete; final results and limitations recorded in this plan |
| Coordinate findings, integrate any selected change, and run correctness/regression/performance verification | Orchestrator | Complete for the reported targeted tests, typecheck, and browser checks |

This report is complete for the supplied optimization-slice and deeper
differential results. Deferred opportunities above remain unselected; no
broader performance guarantee is claimed.

## Related documentation

- [Probability in AI search](../ai-probability-search.md)
- [Lightweight Alpha-Beta engine handoff](alpha-beta-engine-handoff.md)
- [Testing and tools](../testing-and-tools.md)
