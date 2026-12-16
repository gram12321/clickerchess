---
name: skill-authoring
description: Use when creating or revising agent skills for ClickerChess so each skill has valid metadata, clear triggers, actionable guidance, and working references.
---

# Author a useful skill

- Give the skill a short, unique lowercase-hyphenated `name` and a concise `description` that says when to use it. Put both in valid YAML frontmatter.
- Make the guidance specific, actionable, and bounded. Prefer ordered steps or focused sections over generic principles, and avoid conflicting instructions across skills.
- Keep advice grounded in the actual ClickerChess architecture and dependency versions. Clearly mark conditional guidance; do not present candidate tools as selected.
- Link related skills with repository-relative Markdown paths and verify each target exists. Use the project router as the required entry point for repository work.
- Include source references and make adaptations original; attribute inspiration without reproducing non-user-provided source text.
- Keep content concise, avoid duplicating whole sections from neighboring skills, and update links after renames or removals.
- Validate frontmatter, link targets, and any version-specific claims before finishing.

## References and adaptation

Original authoring guidance informed by the supplied [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), [gram12321/winemaker05](https://github.com/gram12321/winemaker05), and the task-provided [gram12321/Winemaker04](https://github.com/gram12321/Winemaker04) skill-routing notes. See [Agent Skills specification](https://agentskills.io/specification) for metadata and structure. [gram12321/Simulus01](https://github.com/gram12321/Simulus01) was considered only for general documentation/version-history and tooling context; no domain-specific examples or source text were reused.
