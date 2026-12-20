# Setup unit stat upgrades — implementation plan

## Goal and agreed rules

Add setup-screen stat upgrades alongside existing ability upgrades. For each side and piece type, upgrade maximum HP, melee damage and ranged damage by +0.1 per level, and ranged attack range by +1 square per level. An upgrade affects all matching pieces of that side, such as both Bishops or all Pawns. Effective maximum HP, melee damage and ranged damage are capped at 99; there is no budget or cost. Range has no gameplay level cap. Apply choices before a game, not during battle. Implementation is complete; see verification below. See [verified game behavior](../gameflow.md).

Use integer hundredths for HP and damage arithmetic: 1.00 is 100 internal units and a +0.1 upgrade is +10. Convert for display at clear boundaries. This resolution supports future hundredths without changing the agreed +0.1 upgrade step. These combat units are distinct from the existing centipawn evaluation scale; a stat hundredth is not automatically worth one evaluation centipawn.

## Proposed modifier design

Keep shared base values, including ranged damage 1 and range 2, and add per-side, per-piece-type modifiers. For example, White Queen ranged damage is 1.00 + 0.10 = 1.10, independently of Black's Queen. Zero modifiers preserve current behavior. A central effective-stat contract must supply the same values to setup, action generation, attack execution, previews, king safety, AI, and displays; merely keeping constants and adding modifiers to the UI would not be sufficient. Unit state may store resolved effective stats or refer to immutable game setup, provided every consumer uses the same source of truth.

Range counts whole squares along existing piece directions and remains blocked by the first unit. The board limits useful distance to seven squares; this does not impose a gameplay upgrade-level cap. Ensure numeric inputs and calculations remain finite and safe even with no gameplay cap, without silently imposing a balance limit.

## Implementation choices

- Ranged stat modifiers do not grant the ranged ability; retain configured modifiers if an ability is toggled off and back on.
- Promotion uses the destination piece type's upgrades, as existing abilities do.
- Setup controls are reversible and both sides are independently configurable, including in computer mode.

## Implementation considerations

- Setup currently models boolean abilities; add numeric upgrade levels and validation without losing independent side settings. Apply HP modifiers to starting maximum and current HP, and define promotion handling as above.
- Use fixed-point hundredths consistently for damage, health, lethal comparisons, previews, repetition and events; review en passant and Knight double damage. Format values for logs and displays rather than exposing internal units.
- Replace direct use of ranged constants in generation, actual attacks, threat detection and previews with effective values. Preserve blocking and directions; cover every stochastic outcome for king safety. Replace the current numeric threat-priority sentinel with explicit ordered categories: sufficiently high melee damage could otherwise outrank a lethal threat.
- Include all state affecting current and future actions in repetition identity, including promotion-relevant configuration where necessary. Review copies, worker serialization and AI simulation. AI material evaluation accounts for upgraded HP, damage and useful ranged reach as well as HP proportion; heuristic scores are bounded below terminal scores.
- Update accessible descriptions, health bars, combat logs and 2D/3D displays. The health bar's step rendering needs particular attention with fractional maximum HP. Larger effective range and unrestricted stats can affect search cost and balance; check worker responsiveness.
- No new dependency or persistence is required by this plan.

## Delivery tracker and suggested delegation

| Task | Suggested owner | Status / observable result |
| --- | --- | --- |
| Inspect existing rules and setup | Planning agent and orchestrator | Complete; findings incorporated here |
| Agree targeting, increments, precision and economy | User / product owner | Complete; effective HP and damage capped at 99 |
| Define numeric setup and unit stat contracts | Rules agent | Complete; defaults reproduce current gameplay and independent side configuration |
| Implement combat, threat previews, promotion and position identity | Rules agent | Complete; same stats drive real and simulated outcomes |
| Build accessible setup controls and update battle displays | UI agent | Complete; keyboard-operable controls and correct numeric values |
| Review AI, rendering, integration and edge cases | AI agent and orchestrator | Complete; focus on fractional HP, longer range and performance |
| Integrate, validate and update canonical documentation | Orchestrator | Complete; no overlapping edits; reconcile contracts before parallel implementation |

## Acceptance and verification

- With zero upgrades the existing game behaves as before. Each configured side and affected type receives exactly the selected upgrades; starting HP equals maximum HP. Verify promotion and ranged eligibility against the agreed rules.
- Exercise repeated fractional damage, exact lethal boundaries, Knight double damage, ranged blocking and range boundaries, king safety and preview versus actual outcomes. Include very high damage to verify lethal threats still outrank nonlethal threats, and verify repetition identity distinguishes combat-relevant and promotion-relevant configuration.
- Check setup reset, both sides, computer play and analysis, 2D/3D stat displays, logs, health bars, keyboard interaction and narrow layouts. Include focused automated rules tests and browser checks where available.
- Run the available project typecheck/build and relevant existing tests; report actual results and any checks not run. Update [gameflow](../gameflow.md) and other canonical documentation only after implementation is verified.

## Verification

The documented Node game, AI, analysis and scene checks plus upgrade checks passed (56 tests). Typecheck and production build passed; Vite reported a large-chunk advisory. Browser inspection confirmed a White Queen with one ranged-damage and range level displays 1.1 damage and range 3.
