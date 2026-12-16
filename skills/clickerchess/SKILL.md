---
name: clickerchess
description: Required entry point for work in the ClickerChess repository; routes tasks to project-appropriate implementation, testing, debugging, graphics, and documentation skills.
---

# ClickerChess project router

Start here for every task in this repository. Read the relevant existing code, [verified project information](../../workingdocs/PROJECT_INFO.md), and [design decisions](../../workingdocs/design.md) before choosing a route. Those pages own current project facts and open choices; do not silently add a framework, package, service, or rendering engine.

## Route by task

- **Clarify a feature or explore alternatives:** use [brainstorming and planning](../brainstorming-planning/SKILL.md), then [small steps](../small-steps/SKILL.md).
- **Implement React, TypeScript, or browser UI:** use [React and TypeScript](../react-typescript/SKILL.md) and [small steps](../small-steps/SKILL.md).
- **Work on 2D canvas rendering or assess PixiJS:** use [PixiJS rendering](../pixi-rendering/SKILL.md). Apply its PixiJS v8 guidance only after confirming the installed version is v8.
- **Evaluate or implement 3D:** use [Three.js game rendering](../threejs/SKILL.md).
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
- Make focused changes and preserve unrelated work.

## Source and adaptation notes

These are original, concise project adaptations; they do not reproduce source skill text. Research leads include [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), [gram12321/winemaker05](https://github.com/gram12321/winemaker05), [gram12321/Winemaker04](https://github.com/gram12321/Winemaker04), and [gram12321/Simulus01](https://github.com/gram12321/Simulus01). The supplied Winemaker04 notes informed documentation organization and skill routing; the Simulus01 notes informed only generic documentation, version-history, and tooling-awareness guidance. No source text or domain-specific examples were copied. The practices are cross-checked against linked official documentation in the relevant skills. Preserve attribution when these notes are split or reused.
