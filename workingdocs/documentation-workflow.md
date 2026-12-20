# Documentation workflow

This is the entry point for the working documentation. Use the ownership map
below to find the canonical page for each topic.

## Ownership

| Document | Owns |
|---|---|
| [PROJECT_INFO.md](PROJECT_INFO.md) | Current verified project facts, direction, status, and setup state |
| [design.md](design.md) | Open product decisions |
| [CONTEXT.md](CONTEXT.md) | Canonical shared terminology |
| [gameflow.md](gameflow.md) | Verified player-facing and runtime behavior |
| [ai-probability-search.md](ai-probability-search.md) | AI probability-search approach and criteria for reconsidering it |
| [VariableRelationshipMap.md](VariableRelationshipMap.md) | State/data relationships and dependencies |
| [testing-and-tools.md](testing-and-tools.md) | Verified test, build, and development tooling details |
| [known-issues.md](known-issues.md) | Confirmed defects and explicit areas not yet assessed |
| [session-start-prompt.md](session-start-prompt.md) | Brief contributor/agent orientation and links to canonical guidance |
| [versionlog.md](versionlog.md) | Meaningful project milestones and releases |

This table is the complete ownership index.

## Evidence and status language

- Label a choice as approved only after it is explicitly decided.
- Label options as candidates or open questions; do not imply they are selected.
- Call behavior implemented only after verifying it in application code.
- If code or test tooling has not been examined, say so instead of claiming
  there are no issues or tests.
- Keep each fact in its owning document; link to it elsewhere instead of
  repeating substantial guidance or status summaries.
- Do not add package versions, commands, routes, architecture, or gameplay
  details without evidence.

## Updating and reviewing

1. Change the smallest document that owns the fact.
2. Update links and related status statements when a decision changes.
3. Use repository-relative links between documents.
4. Check local links and Markdown formatting after edits.
5. Update [versionlog.md](versionlog.md) only on explicit user request, using
   the guide in that file. The user separately controls commits.

## Reference note

The separation of project facts, terminology, design, behavior, relationships,
and maintenance guidance was informed by the organization of
[gram12321/industriClicker WorkingDocs](https://github.com/gram12321/industriClicker/tree/f550434f4c341005c986c433287d83058fd1364e/docs/WorkingDocs).
The coverage of orientation, glossary, project information, core behavior,
relationships, testing, and version history was also cross-checked against
[gram12321/winemaker04 documentation](https://github.com/gram12321/winemaker04/tree/3d596006ef6baaa426ea96f4c5eb9072297b0f1a/docs)
and [gram12321/Simulus01 documentation](https://github.com/gram12321/Simulus01/tree/c39631701b0a1dcbb8ae0d13993747f5ca929336/docs).
Generic tooling categories are compared in
[testing-and-tools.md](testing-and-tools.md). These are organizational and
tooling references only; no game-specific rules, examples, or wording are
adopted. ClickerChess text and product decisions are independently written.
