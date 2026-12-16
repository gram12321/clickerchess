---
name: code-review
description: Use to review a ClickerChess change for concrete correctness, regression, maintainability, and accessibility issues before it is considered complete.
---

# Review a change

- Read the task requirements and inspect the complete diff plus nearby code and tests. Review only the requested scope and avoid proposing unrelated refactors.
- Trace changed behavior through its callers and state boundaries. Check edge cases, error paths, data validation, cleanup, and compatibility with the actual installed versions.
- For React/UI changes, check state flow, effect cleanup, semantic controls, keyboard access, and responsive behavior. For rendering changes, confirm the renderer is selected and distinguish presentation from application/domain state.
- Check that tests prove the intended behavior and cover important regressions; do not treat an unrun test as passing.
- Report actionable findings first. For each finding, identify the affected file/area, explain the user-visible or technical impact, and suggest a focused correction. Omit speculative or stylistic preferences.
- If no findings are supported by evidence, say so plainly and note any relevant validation gaps. Do not claim a full audit from a narrow diff review.

## References and adaptation

This original project-specific review workflow reflects the task-provided [gram12321/Winemaker04](https://github.com/gram12321/Winemaker04) note that review is a useful skill route. The supplied [gram12321/Simulus01](https://github.com/gram12321/Simulus01) material was not used for domain-specific rules or examples; no source text is copied.
