# Playable AI opponent handoff

## Goal and scope

Connect the existing alpha-beta engine to a local human-versus-computer game. The human plays White and the computer plays Black; two-human play remains available. This is a first playable opponent, not a balance or strength overhaul. See the [engine handoff](alpha-beta-engine-handoff.md) for search behavior and limitations.

The engine rejects positions containing a live evade-enabled unit. In computer mode, neither side may select King evasion; two-human mode retains it. Explain this restriction during setup. Use the existing rules to apply AI actions and the existing bounded worker search to keep the interface responsive.

## Delivery tracker

| Work | Owner | Status |
| --- | --- | --- |
| Confirm updated main, integration contracts, and plan | Orchestrator | Complete |
| AI turn lifecycle, interaction guards, and failure handling | AI controller agent | Complete |
| Mode selection and evasion restriction | Setup UI agent | Complete |
| Independent integration and test review | Review agent | Complete; worker lifecycle checks added |
| Connect screens, verify behavior, and update canonical documentation | Orchestrator | Complete; see verification below |

## Verification

The focused and existing AI, rules, targeting and scene checks passed (34 tests).
The production build and `git diff --check` passed; Vite reported its existing
large-chunk advisory. Browser checks covered an opening human/AI exchange,
restart, the evasion restriction and preservation of two-player setup choices,
and a two-human opening exchange. A full game to completion, promotion and
worker error recovery were not exercised in the browser; worker failures and
late responses have focused automated coverage.

## Acceptance criteria

- Start either a two-human game or a human-White versus computer-Black game.
- AI automatically selects and commits a legal action after a human turn, including promotions, and the normal history reflects it.
- Human actions cannot be committed on the AI turn. Thinking and errors are visible; failure is recoverable without silently changing rules.
- Both sides' King evasion is unavailable in computer mode and remains available in two-human mode. Unsupported positions are never approximated.
- Game end and new game work; obsolete worker responses cannot alter a restarted game, and Strict Mode cannot cause duplicate moves.
- Existing two-human gameplay remains functional. Run focused tests, existing relevant checks, build, and a browser interaction check where available.

## Deferred

Side selection, difficulty settings, stronger evaluation, stochastic search, AI-versus-AI, and balance tuning are separate slices. The orchestrator owns final integration, review, documentation and verification.
