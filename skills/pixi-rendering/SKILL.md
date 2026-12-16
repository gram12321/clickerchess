---
name: pixi-rendering
description: Use when evaluating or implementing PixiJS 2D rendering for ClickerChess; apply v8-specific guidance only when the installed version is confirmed as v8.
---

# PixiJS 2D rendering

PixiJS is a candidate, not an assumed project dependency or gameplay decision. Inspect the current manifest, lockfile, architecture, and task requirements before choosing it or writing version-specific code. Prefer DOM/CSS or SVG for a simple scene and interface if they meet the need.

## Integration and design

- Keep any domain logic and canonical application state in renderer-independent TypeScript. If the feature includes selection or rules, keep their decisions outside the renderer; PixiJS renders state and reports input.
- Keep status, accessible labels, and primary controls in semantic React/HTML even when a canvas renders a scene.
- Give the Pixi application and its view a clear React lifecycle owner. Initialize once per mounted instance, handle asynchronous startup and failure, and destroy owned resources and listeners during cleanup. Make setup/cleanup safe under Strict Mode and unmounts.
- Convert pointer coordinates through the renderer's coordinate system; do not assume CSS pixels equal renderer resolution. Support resize and device pixel ratio deliberately.
- Reuse textures and display objects where practical; avoid needless allocations and React state updates on every animation frame. Render on demand when a mostly static scene permits it.
- Test domain logic and state transitions without PixiJS when such logic exists. Add component tests for integration and browser checks for actual canvas rendering, implemented input, resizing, and fallback behavior.

## Version gate: PixiJS v8

Use this section only after confirming PixiJS v8 in the installed dependency tree. Follow the v8 documentation for asynchronous `Application.init()` and the current event/rendering APIs; do not copy initialization or event examples from older major versions. Verify cleanup against the actual API version and test repeated mount/unmount. If a different version is installed, consult that version's documentation instead.

## References and adaptation

Original ClickerChess adaptation, informed by the supplied [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05) leads. Official references: [PixiJS guides](https://pixijs.com/8.x/guides), [Application API](https://pixijs.download/release/docs/app.Application.html), and [React effect cleanup](https://react.dev/reference/react/useEffect).
