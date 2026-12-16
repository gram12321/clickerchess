---
name: react-typescript
description: Use when implementing or reviewing ClickerChess React components, hooks, TypeScript types, or browser-side application logic.
---

# React and TypeScript

- Follow the installed React/TypeScript versions and established project patterns; inspect package manifests and nearby files before using APIs or adding dependencies.
- Prefer typed boundaries for props, events, and game state. Model meaningful states explicitly and avoid `any` or unchecked assertions when a narrow type or runtime validation is appropriate.
- Keep components focused. Derive display values from state rather than maintaining duplicated state; use effects for synchronization with external systems, not ordinary data flow.
- Keep domain logic, if defined, and durable application state independent from visual components and renderer-specific objects. Keep local-storage reads/writes behind a small boundary, validate data read from storage, and handle missing or malformed saved data safely.
- Give effects symmetric cleanup for listeners, timers, subscriptions, and imperative renderer setup. Account for React Strict Mode's development setup/cleanup cycle.
- Use semantic HTML controls, labels, visible focus, and keyboard behavior. Canvas or pointer-only interaction must not be the only way to operate the game.
- Add or update focused tests for behavior, not implementation details. Use browser tests when behavior depends on real layout, input, or graphics APIs.

## References and adaptation

Original ClickerChess-focused guidance, adapted from the supplied [gram12321/industriClicker](https://github.com/gram12321/industriClicker), [gram12321/callofports](https://github.com/gram12321/callofports), and [gram12321/winemaker05](https://github.com/gram12321/winemaker05) research leads. Official references: [React](https://react.dev/learn), [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html), and [React effect lifecycle](https://react.dev/learn/lifecycle-of-reactive-effects).
