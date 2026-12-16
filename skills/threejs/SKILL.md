---
name: threejs
description: Use when evaluating or implementing Three.js rendering in ClickerChess, including a future React/TypeScript scene, animation, accessibility, testing, or performance work. Three.js is only a candidate; do not assume it is installed or selected.
---

# Three.js for ClickerChess

Use this guidance only when Three.js is selected for the task, or when the task is explicitly to evaluate it. The rendering engine is undecided (Three.js and PixiJS are candidates); inspect the current project and its dependencies before proposing integrations or adding packages. Do not silently choose an engine. Keep domain logic and application state in ordinary TypeScript, independent of the renderer, so behavior can be tested without WebGL. This project has no backend or authentication requirement.

## Choose the rendering approach

- Prefer DOM/CSS, SVG, or a 2D renderer for flat 2D visuals. Add 3D only when perspective, spatial depth, or 3D animation materially improves the experience enough to justify added GPU, accessibility, and testing complexity.
- Compare candidate renderers against actual requirements: scene complexity, animation, device support, bundle cost, accessibility, and maintainability. Keep any textual UI and controls as normal React/HTML even if visuals are rendered in a canvas.
- If Three.js is chosen, decide whether the scene is managed declaratively with React Three Fiber (R3F) or imperatively with Three.js. Use the existing project architecture and supported dependency versions; avoid mixing ownership of the same scene/resources across both approaches.

## React and rendering lifecycle

- For imperative Three.js, create the renderer, scene, listeners, and animation loop in a React effect; return cleanup that exactly reverses setup. React Strict Mode intentionally exercises setup/cleanup during development, so setup must be repeatable.
- Prefer `renderer.setAnimationLoop(...)` for a Three.js render loop. Stop it with `renderer.setAnimationLoop(null)` on teardown. Animate with elapsed time or frame delta, not a fixed per-frame increment, so speed does not depend on refresh rate.
- With R3F, use `useFrame` for frame-rate updates and refs/direct mutation for transient animation; avoid React state updates on every frame. R3F hooks must run beneath `<Canvas>`. For mostly static scenes, consider demand rendering and request a frame when imperative changes need to appear.
- Pause or reduce work when it is not needed or the scene is not visible, where appropriate. Avoid timers or global listeners that outlive the mounted scene.

## Resource ownership and cleanup

- On unmount, stop loops and remove listeners/observers; dispose controls and renderer if the component owns them, then remove its canvas if it created it.
- Three.js GPU objects have explicit lifetimes: dispose owned geometries, materials, textures, and render targets when no longer used. Disposing a material does not dispose its textures. Do not dispose shared or cached assets while another scene object still uses them.
- Follow R3F's ownership/disposal behavior when using it; shared resources need deliberate ownership rather than unconditional disposal by every consumer.
- Keep cleanup paired with creation, and verify repeated mount/unmount does not accumulate canvases, listeners, or GPU resources.

## Responsive rendering

- Let CSS size the canvas through a responsive parent. Measure the canvas/container (prefer `ResizeObserver` for a resizable game layout), set renderer dimensions only when needed, and update the camera aspect and projection after a size change.
- Treat CSS display size and drawing-buffer resolution as separate concerns. Limit device-pixel ratio or adapt resolution on constrained devices; high-DPI rendering can multiply pixel and GPU costs.
- Test narrow/mobile layouts, orientation changes, and panels whose dimensions change without a window resize. Keep DOM controls usable when the canvas is unavailable or resizing.

## Accessibility

- Do not make a canvas the only way to perceive important information or use implemented functionality. When a scene conveys information or accepts input, provide semantic HTML equivalents and native controls where appropriate; for example, if it depicts spatial items, expose relevant labels and state in text rather than relying on visual position alone.
- If an interaction is implemented, make its functionality available to keyboard and assistive-technology users as well as any pointer/touch users. Ensure important status and feedback are not communicated through color, animation, or spatial position alone.
- If the canvas is purely decorative and equivalent accessible UI is present, hide that decorative layer from assistive technology; otherwise provide a meaningful text equivalent and accessible controls. Follow WCAG requirements for non-text content and keyboard access.

## Testing and performance

- Test domain logic and state transitions as pure TypeScript, separately from rendering. Test React controls and input/output independently from GPU rendering.
- If R3F is selected, consider its `@react-three/test-renderer` for scene structure and interaction tests. Keep browser-level smoke tests for actual WebGL rendering, responsive sizing, accessibility of implemented controls, and fallback/error behavior; a component renderer does not prove real GPU behavior.
- Profile representative low-end/mobile hardware before optimizing. Reuse geometries/materials/textures, avoid per-frame allocations and unnecessary React rerenders, and use instancing only when repeated-object counts justify it. Prefer on-demand rendering for idle scenes and constrain pixel ratio before reducing visual quality elsewhere.
- Validate that application behavior remains correct when rendering is delayed, unavailable, or reduced; the renderer should present application state, not own domain logic.

## Official references

- [Three.js responsive design](https://threejs.org/manual/pages/responsive.html)
- [Three.js resource cleanup](https://threejs.org/manual/pages/cleanup.html) and [disposing of objects](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)
- [Three.js `WebGLRenderer`](https://threejs.org/docs/pages/WebGLRenderer)
- [React `useEffect` and cleanup](https://react.dev/reference/react/useEffect)
- [React Three Fiber hooks](https://r3f.docs.pmnd.rs/api/hooks), [performance scaling](https://r3f.docs.pmnd.rs/advanced/scaling-performance), [performance pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls), and [testing](https://r3f.docs.pmnd.rs/api/testing)
- [W3C WCAG 2.2: Non-text Content](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) and [Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard)
