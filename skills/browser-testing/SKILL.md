---
name: browser-testing
description: Use when validating ClickerChess behavior in a real browser, including responsive layout, keyboard/pointer interaction, persistence, or canvas rendering.
---

# Browser testing

- Inspect available scripts and browser-test infrastructure first. Use the existing runner and local app instructions; do not assume Playwright or add a new package without need.
- Test a user-visible flow through accessible roles, labels, and meaningful outcomes instead of coupling tests to implementation selectors.
- Cover relevant viewport sizes and input methods. If a feature includes scene interactions, verify supported keyboard and pointer/touch operation as appropriate.
- When testing local storage, isolate test data and verify initial, saved, and reset states without depending on a backend.
- For canvas work, check that the scene appears, responds to implemented input, and resizes; also verify semantic controls and relevant state remain available. Treat browser rendering checks separately from deterministic domain-logic tests.
- Make tests deterministic: control clocks/randomness where necessary, wait for observable conditions rather than arbitrary delays, and clean up test state.
- On failure, capture actionable evidence and use systematic debugging; do not hide failures with broad retries or weakened assertions.

## References and adaptation

Original adaptation informed by the supplied [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05). If Playwright is present, follow its [best practices](https://playwright.dev/docs/best-practices) and [web-first assertions](https://playwright.dev/docs/test-assertions).
