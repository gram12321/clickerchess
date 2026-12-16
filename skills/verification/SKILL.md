---
name: verification
description: Required before reporting a ClickerChess code change complete; run relevant checks and distinguish verified facts from assumptions.
---

# Verify before completion

- Inspect the repository's scripts, dependencies, and instructions to select checks that actually exist. Never claim a command passed unless it was run and succeeded.
- Run the smallest relevant test or type/lint/build check first. Expand to neighboring checks when the change crosses boundaries or the focused result reveals a problem.
- For UI and browser behavior, verify the user-visible flow at the relevant viewport and input mode when browser tooling is available. For canvas rendering, cover resize and interaction as applicable; unit tests do not prove GPU/browser rendering.
- For persistence changes, test fresh, valid saved, and malformed or unavailable saved data as relevant. Keep backend assumptions out of checks when no backend exists.
- Review the final diff and check for generated files, unrelated edits, broken skill links, inaccessible controls, and documentation drift.
- Report the exact checks run, pass/fail outcome, and any unverified areas. Do not imply that an unavailable check was performed.

## References and adaptation

Original project adaptation informed by [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05). See also [Playwright best practices](https://playwright.dev/docs/best-practices) when browser testing is configured.
