---
name: small-steps
description: Use to implement ClickerChess changes incrementally, keeping each edit focused, reviewable, and verifiable.
---

# Work in small steps

1. Inspect the requested behavior, the owning code, neighboring tests, and current project instructions. Confirm what is already implemented before changing anything.
2. State the smallest useful outcome and identify its dependencies. If requirements or design choices are unclear, use the brainstorming and planning skill before coding.
3. Make one coherent change at a time. Avoid unrelated cleanup, premature abstractions, speculative packages, and broad rewrites.
4. After each meaningful change, run the narrowest relevant check. Keep the failing case, fix, and passing result easy to understand.
5. Re-read the final diff for scope, regressions, accessibility, and stale documentation. Report work and validation accurately.

For new features, keep the game's rules and state independent of UI/rendering where practical. Do not decide between DOM/SVG, PixiJS, and Three.js without checking requirements and current dependencies.

## References and adaptation

Original adaptation informed by the supplied leads [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05). Use the repository's existing conventions rather than assuming any source project's tooling.
