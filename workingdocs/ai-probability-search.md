# Memo: Probability in AI search

## Purpose

This memo records the current practical approach for adding random outcomes to
the ClickerChess evaluation and identifies when a different search method may
be worth considering. It is guidance for measurement, not a commitment to
Monte Carlo tree search.

## Current approach: exact chance branches

The engine currently uses bounded alpha-beta search and enumerates both
outcomes for each of its documented binary chance effects:

```text
expected score = 0.90 × hit score + 0.10 × evade score
expected score = 0.80 × normal-damage score + 0.20 × double-damage score
```

The first equation is ranged evasion: the attack hits or the target evades. The
second is Knight double damage: `KNIGHT_DOUBLE_DAMAGE_CHANCE` is `0.20`, so the
Knight deals normal or double damage. These are game-rule probabilities, not
performance measurements.

The actual game rolls once using the normal game rule. The AI evaluates each
possible consequence before choosing its action. Chance outcomes are searched
with full windows so that a pruned alpha-beta bound is not mistaken for an
exact value in the weighted average. Search depth decreases once for the
action, and the node budget still applies. A displayed principal variation can
show only one continuation through a chance node; it follows the more likely
outcome (a hit for ranged evasion, normal damage for the Knight effect).

Exact branching is a good fit when a random event has few outcomes and only a
small number of chance events occur within the search horizon. One two-outcome
event roughly doubles the affected continuation work. Repeated independent
two-outcome events can create up to `2^n` outcome paths for `n` events before
pruning and other search structure are considered. This is a worst-case shape,
not a performance forecast: event frequency, action availability, depth,
branch type, and pruning all matter.

## Possible next steps before Monte Carlo

If additional probability mechanics are introduced, first describe each
action's possible outcomes and probabilities at the rules boundary, and keep
the real gameplay roll separate from the AI's enumeration. This avoids
duplicating mechanics in the search and supports deterministic evaluation.

Before changing algorithms, measure representative positions in the worker:

- search duration and node count, with and without chance events;
- how often the node budget is reached and the completed search depth;
- how many probability events and outcomes occur within the horizon; and
- whether NPC response time or decision quality is visibly affected.

Potential incremental responses include reducing search depth only in costly
positions, limiting or merging low-impact outcomes, caching equivalent
positions, or adding chance-aware pruning with valid score bounds. Any such
optimization should preserve the probability model and be checked against
exact results on small positions.

## When to consider Monte Carlo

Consider sampling-based search, including Monte Carlo tree search, when
representative gameplay measurements show that exact chance branching
regularly exhausts the node budget or makes NPC turns too slow, and targeted
optimizations or a shallower search no longer meet the desired responsiveness
and decision quality. It is especially relevant if future mechanics introduce
many outcomes or repeated randomness in a single search horizon.

Monte Carlo replaces exhaustive outcome coverage with sampled estimates. It
can make large chance spaces tractable, but results may be noisy and need
enough simulations to compare candidate actions reliably. It is not
automatically faster or stronger for the current ranged-evasion and Knight
double-damage effects. Keep exact weighted branching while the measured cost
is acceptable; revisit the algorithm when data shows a bottleneck rather than
on a hypothetical future mechanic count.

## Related documentation

- [Implemented game behavior](gameflow.md)
- [Project design choices](design.md)
- [Testing and tools](testing-and-tools.md)
