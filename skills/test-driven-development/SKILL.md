---
name: test-driven-development
description: Use when changing ClickerChess behavior to establish a focused failing test before implementing and refactoring the change.
---

# Test-driven development

1. Identify the externally observable behavior and the narrowest test layer that can prove it.
2. Add or adjust one focused test that expresses the expected result; run it and confirm it fails for the intended reason.
3. Implement the smallest change that makes the test pass. Do not weaken assertions or alter unrelated behavior to obtain a pass.
4. Run the focused test again, then nearby tests or checks if the change crosses boundaries.
5. Refactor only while tests remain green; finish with the verification skill.

Prefer pure TypeScript tests for domain logic and state transitions when present, component tests for UI behavior, and browser tests for real layout, keyboard/pointer interactions, persistence integration, or canvas rendering. Keep domain-logic tests independent of PixiJS or Three.js internals.

If the repository has no test runner configured, do not invent commands or add tooling silently; use an existing check if available and report the gap.

## References and adaptation

Original adaptation informed by the supplied [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05) leads. Further reading: [Testing Library guiding principles](https://testing-library.com/docs/guiding-principles/) and [Vitest](https://vitest.dev/guide/) (only if already adopted).
