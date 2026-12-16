---
name: systematic-debugging
description: Use to investigate ClickerChess defects by reproducing them, tracing evidence to a cause, and validating a targeted fix.
---

# Systematic debugging

- Reproduce the reported failure and record the smallest reliable input or sequence. If it is intermittent, collect multiple observations before changing code.
- Read relevant code and tests, then trace data from input through state, rendering, and persistence as applicable. Separate observed facts from hypotheses.
- Form one plausible cause at a time and choose a low-cost check that can disprove it. Inspect logs, types, test output, and browser behavior rather than guessing.
- Add a regression test when practical; otherwise preserve a repeatable manual reproduction.
- Fix the cause at its owning boundary, not just the visible symptom. Avoid broad changes until evidence shows the scope requires them.
- Re-run the regression case and relevant neighboring checks; inspect the final diff for unintended changes.

For graphics issues, distinguish application-state bugs from renderer, lifecycle, or resizing problems. Confirm the selected engine and version before using its APIs. Never treat a screenshot alone as proof that implemented interactions or domain logic work.

## References and adaptation

Original adaptation based on the supplied research leads [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05). No source text is copied.
