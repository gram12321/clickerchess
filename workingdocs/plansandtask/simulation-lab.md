# NPC simulation and balance lab — implementation plan

## Goal and scope

**Status: implemented; see verification and limits below.** Build a reproducible, local NPC-versus-NPC simulation system with both a headless command-line runner and an in-game Simulation Lab. Compare existing setup abilities and stat upgrades against a baseline, report how matches and unit actions change, and estimate NPC ratings without modifying the live player leaderboard. Reuse the actual RPG rules and the current NPC roster and search; do not introduce new game rules or NPC personalities. See [gameflow](../gameflow.md), [project information](../PROJECT_INFO.md), and [testing and tools](../testing-and-tools.md).

The initial variant boundary is the existing per-side `Setup`, not a speculative general-purpose ruleset. Future new mechanics must be implemented in the game and its search before the lab can exercise them. Fixed node and depth budgets, seeded game and opening randomness, and recorded configuration support repeatable experiments; simulations deliberately do not use wall-clock NPC time limits. Optional randomized opening actions provide diversity for otherwise deterministic play but are not a new NPC personality.

## Experiment and result contract

- Run paired baseline/variant matches with the same NPCs, starting position, colors, seeds, opening settings, and search budgets. Swap colors for distinct opponents and allow self-play. Upgrades belong to the configured board side, not an NPC, so they do not follow a bot when colors swap. Capture full action histories and resolved setups for replay or export.
- Include the standard initial board and two clearly labeled synthetic, curated scenarios: bishop pressure and a pawn race. Construct units using the active setup; preserve ordinary rule, legality and promotion behavior. Scenario-specific positions are diagnostic, not representative full games or evidence of normal-opening strength.
- Support an automated one-stat-at-a-time sweep over existing upgrade levels for either side or both. Each level compares to the same baseline with the same schedule and seeds; label repeated baseline work and avoid interpreting correlated results as independent experiments. Provide CLI and UI entry points.
- Label game-engine wins and draws separately from unfinished matches stopped at a safety limit. Never count an unfinished game as a draw or rated result. Respect the current NPC resignation behavior and record it separately from king defeat. Report interrupted search iterations and incomplete resignation checks separately because either may exhaust the node budget.
- A running browser experiment is cancelled when leaving the lab; unsaved lab configuration and partial results are discarded on navigation or reload. Completed reports are saved automatically in the game-wide IndexedDB database, remain until deleted, can be reopened after navigation/reload, and two saved reports can be selected for side-by-side comparison. Export a completed report when a portable copy is needed. Browser workers must be terminated on cancellation or page unmount.
- Show results, action and piece statistics, search-limit diagnostics, paired action changes, and provisional offline ratings with sample sizes. Absolute ratings are not human-calibrated and must not be written into the existing ranking database. Report game counts and avoid claims of statistical significance without suitable analysis. Sequential Elo estimates depend on match order and the seeded initial ratings; tiny samples and shallow searches do not establish NPC strength.
- Equal seeds pair baseline and variant experiments but do not guarantee identical play or identical random events after actions or legal choices diverge. Random openings support diversity, not measurement of NPC opening decisions. A fixed node budget does not reproduce live time-limited NPC performance exactly.
- Export snapshots of relevant base rule parameters and NPC profiles/depths along with the full experiment configuration. Exact replay also requires the same code revision; the snapshot is not a complete specification of engine logic.
- Run browser experiments in a cancellable worker; the UI must remain responsive and expose progress, failures, and explicit export of JSON results. The headless runner uses the same simulation code and does not rely on browser persistence.
- Preserve the existing battle, ranking, rule engine and AI behavior. Add no new packages unless an actual missing dependency requires one.

## Delivery tracker and delegation

| Work | Owner | Status / observable result |
| --- | --- | --- |
| Confirm scope, inspect existing implementation, define shared simulation contract | Orchestrator | Complete; in-game lab and CLI selected, no new rules or personalities |
| Implement seeded match simulation and focused domain checks | Match agent | Complete; 8 focused tests passed, with RPG/AI checks also passing |
| Implement paired tournaments, statistics, isolated rating estimates, and CLI | Experiment agent | Complete; 8 focused tests passed, including CLI configuration and report export |
| Implement worker-backed lab, setup controls, accessible results and JSON export | UI agent | Complete; typecheck/build passed, browser verification underway |
| Add curated positions and per-color search diagnostics | Match agent | Complete; 11 match checks passed, integration pending |
| Add one-stat sweeps, per-NPC statistics and CLI support | Experiment agent | Complete; CLI supports editable experiment/sweep templates and UTF-8 output; integration checks passed |
| Integrate curated positions, sweeps and per-NPC comparisons in lab | UI agent | Complete; keyboard-friendly numeric validation, worker progress/cancellation and reporting delivered; browser checks pending |
| Integrate contracts; assess determinism, fairness, performance, edge cases and errors | Orchestrator | Complete; independent review's incomplete-resignation-check diagnostic fixed and regression-tested; preserved concurrent unrelated edits and retained in-progress battlefield/setup across navigation |
| Verify targeted checks, app build, representative CLI and browser interactions; update canonical documentation | Orchestrator | Complete; targeted simulation checks, typecheck/build, CLI smoke runs, browser persistence flows, and canonical documentation updates are recorded below |

Dependencies: shared contracts precede parallel match, experiment and UI work. Tournament execution depends on the match runner; the worker and CLI depend on the experiment runner. Integration and documentation follow completed implementations. Owners must avoid overlapping files and report actual checks and remaining limitations.

## Acceptance and verification

- Same inputs reproduce outcomes, event histories, search statistics and report data; browser export metadata may contain a timestamp. Seeds control both random openings and existing chance abilities, and paired baseline/variant runs preserve the same scheduling. Explore color swaps, self-play, identical variants, differing setup variants, promotion, resignation, safety limits, and invalid input.
- Match statistics match actual action events; unfinished and self-play results are handled correctly in ratings. Per-NPC behavioral and search totals attribute each side to its actual seat, including two seats in self-play. Existing ranked data and live gameplay are unchanged.
- Curated positions expose the intended existing ability and promotion choices. Sweep reports compare the correct level, propagate the same seed schedule and show complete progress without mutating the source config. Include a CLI example and UI path for each.
- The lab offers existing ability and stat upgrades, NPC selection and practical simulation controls; progress, cancellation, validation, errors, saved-run history with open/delete actions, cross-run comparison, a readable report and downloadable results work with keyboard and at narrow widths.
- Run the smallest relevant Node checks, existing AI/RPG/upgrade checks, configured typecheck and build, representative headless runs, and browser validation if available. State any unverified limitations and measured performance rather than inventing estimates.

## Deferred

New gameplay rules, new NPC personalities, automatic changes to live rankings, human-calibration claims, generalized ruleset injection, advanced rating models, and statistical-significance claims remain deferred. Persisted Simulation Lab reports are implemented locally; active battles and unsaved partial runs remain in memory only.

## Verification

- `node --test test\\simulation-match-checks.mjs test\\simulation-experiment-checks.mjs test\\simulation-integration-checks.mjs test\\ai-checks.mjs test\\ai-turn-checks.mjs test\\ai-upgrade-checks.mjs test\\rpg-checks.mjs test\\stat-upgrade-checks.mjs test\\ranking-domain-checks.mjs` passed: 81 tests, including 28 simulation checks. The adjacent analysis/worker/cache checks separately passed: 20 tests.
- `pnpm build` passed, including typechecking. Vite reported its large-chunk advisory for the 3D battlefield bundle.
- The documented headless experiment and sweep template/output commands ran successfully; the small examples produced two paired color games per scenario and a three-level sweep. These are smoke tests, not balance measurements.
- Browser checks exercised normal and curated starts, a bishop-upgrade comparison, a two-level pawn-HP sweep, matchup and move-history details, per-NPC/search diagnostics, JSON blob contents, worker cancellation, keyboard input, and a narrow viewport. The production preview also completed a worker-backed comparison. An active battle and setup choices survived navigation through the lab.
- Persistence browser checks completed a short experiment, confirmed automatic saving, reloaded the page and reopened the saved run, created a second run, displayed the side-by-side comparison, and deleted one selected run. The checks used intentionally tiny budgets and unfinished matches as storage smoke tests, not balance evidence.
- Local documentation file links and `git diff --check` passed. A `python` link-check attempt was unavailable, so the same link check was run with Node. The browser download UI itself was not observable through the integrated browser; the generated downloadable JSON blob, name and histories were inspected instead.
- A local 30-ply search benchmark at 50 nodes/move took about 11.6 seconds under concurrent work; this is illustrative, not a performance guarantee. A full statistically meaningful tournament, human calibration, all browsers, and replay of random outcomes as a visual board animation were not verified or claimed.
