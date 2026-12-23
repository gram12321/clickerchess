---
name: clickerchess
description: Required entry point for work in the ClickerChess repository; routes tasks to project-appropriate implementation, testing, debugging, graphics, and documentation skills.
---

# ClickerChess project router

Start here for every task in this repository. Read the relevant existing code, [verified project information](../../workingdocs/PROJECT_INFO.md), and [design decisions](../../workingdocs/design.md) before choosing a route. Those pages own current project facts and open choices; do not silently add a framework, package, service, or rendering engine.

## AI check

Start user-facing work with `AI check: <1-5> - <brief reason>`, where 1 is clear and low-risk and 5 is broad or ambiguous. Follow it with exactly one statement matching the requested scope:

1. `This is a research, feedback, or design task. I will not edit project files.`
2. `This task involves documentation or skills. I will review the relevant guidance before editing.`
3. `This task involves code changes. I will review the relevant documentation and implementation before editing.`

For work combining documentation and code, use statement 3. If the scope changes, communicate the change rather than relying on an outdated statement.

## Orchestration

For non-trivial documentation, code, skill, test, research, or review work, act as the orchestrator by default:

- Delegate substantive work to subagents; keep your own work primarily to scoping, coordination, integration, and verification. Give agents clear, bounded responsibilities and avoid overlapping edits.
- Default to GPT-6 Luna for subagents; use GPT-6.1 Terra for more complex tasks. If a model or delegation is unavailable, follow the host's available capabilities and report the limitation.
- Create a short Markdown task tracker listing each task, its responsible agent, and status. Update it as work progresses; use the session workspace when available, or a project-local tracker when appropriate.
- If requirements are unclear, stop and ask for instructions before proceeding. Otherwise, continue until the requested work is complete and verified.
- Retain responsibility for reviewing agent results, resolving conflicts, and reporting actual verification. Follow higher-priority instructions and the user's explicit scope.

## Route by task

- **Clarify a feature or explore alternatives:** use [brainstorming and planning](../brainstorming-planning/SKILL.md), then [small steps](../small-steps/SKILL.md).
- **Implement React, TypeScript, or browser UI:** use [React and TypeScript](../react-typescript/SKILL.md) and [small steps](../small-steps/SKILL.md).
- **Work on 2D canvas rendering or assess PixiJS:** use [PixiJS rendering](../pixi-rendering/SKILL.md). Apply its PixiJS v8 guidance only after confirming the installed version is v8.
- **Evaluate or implement 3D:** use [Three.js game rendering](../threejs/SKILL.md) for browser-side rendering and game integration. For Blender asset creation, modeling, materials, animation, optimization, or engine export, use the user-installed `blender-director` skill to route through the Blender specialist skills. Its guide and skill index are in `~/.agents/skills/BLENDER_SKILLS_GUIDE.md`; invoke relevant Blender specialist skills as needed. Blender MCP availability is separate and must not be assumed.
- **Write or change tests:** use [test-driven development](../test-driven-development/SKILL.md); for real-browser interaction use [browser testing](../browser-testing/SKILL.md).
- **Investigate a defect:** use [systematic debugging](../systematic-debugging/SKILL.md), then verify the fix.
- **Review a change:** use [code review](../code-review/SKILL.md) and report actionable findings before broad praise or summaries.
- **Finish any code change:** use [verification before completion](../verification/SKILL.md). Report only checks actually run and their outcomes.
- **Update project docs:** use [documentation maintenance](../documentation-maintenance/SKILL.md).
- **Create or revise agent skills:** use [skill authoring](../skill-authoring/SKILL.md).

## Project guardrails

- When domain rules and state are defined, keep them separate from persistence, React UI, and rendering. Rendering presents application state and should not become its source of truth.
- Inspect manifests and existing architecture before relying on a package or version. Do not invent commands or dependencies where none are configured.
- Keep interactions accessible with semantic controls and keyboard support; canvas visuals alone are not an equivalent interface.
- Keep persistence local unless the task explicitly changes requirements. Do not add Supabase, authentication, or a backend speculatively.
- The user owns commits and version-log updates. Perform each only when explicitly requested; follow the [version log guide](../../workingdocs/versionlog.md) for log entries.
- Make focused changes and preserve unrelated work.

## Source and adaptation notes

Default reference repositories for relevant documentation, skills, and tools:

- [industriClicker](https://github.com/gram12321/industriClicker)
- [callofports](https://github.com/gram12321/callofports)
- [winemaker05](https://github.com/gram12321/winemaker05)
- [winemaker04](https://github.com/gram12321/winemaker04)
- [Simulus01](https://github.com/gram12321/Simulus01)

Consult these when relevant, not as evidence of ClickerChess implementation or permission to import their game mechanics. These skills are original, concise adaptations and do not reproduce source text. The Winemaker04 research informed documentation organization and skill routing; Simulus01 informed generic documentation, version-history, and tooling-awareness guidance. Preserve attribution when these notes are split or reused.
