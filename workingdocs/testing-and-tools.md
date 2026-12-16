# Testing and tools

## Current status

The app uses pnpm 12.29.0. Local verification used Node.js 26.15.0. The
manifest pins the package-manager version and declares React 19.3.1, TypeScript
7.0.2, and Vite 8.4.4. No test runner, linter, or browser automation is
configured; no supported-browser matrix has been established.

## Configured commands

| Command | Purpose | Verification |
|---|---|---|
| `pnpm dev` | Start the Vite development server | Verified; the browser rendered the chessboard |
| `pnpm typecheck` | Run the TypeScript compiler without emitting files | Verified successfully |
| `pnpm build` | Type-check and create the production browser bundle | Verified successfully |
| `pnpm preview` | Serve the built production bundle locally | Configured; not run in this task |

Run the development server from the repository root. Script definitions and
dependency ranges are maintained in [package.json](../package.json), with
resolved versions in [pnpm-lock.yaml](../pnpm-lock.yaml).

## Future tooling

Add testing, linting, and browser automation only when they address concrete
application needs. Record new commands after checking the project configuration
and distinguish configured commands from checks actually run.

## Reference tooling reviewed

The following links are comparison material only. Their scripts are specific
to their own applications and are not ClickerChess commands:

| Reference | Relevant example | Not adopted |
|---|---|---|
| [industriClicker package manifest](https://github.com/gram12321/industriClicker/blob/f550434f4c341005c986c433287d83058fd1364e/package.json) and [Vitest configuration](https://github.com/gram12321/industriClicker/blob/f550434f4c341005c986c433287d83058fd1364e/vitest.config.mts) | TypeScript checking and Vitest scripts | Its economy report and Expo/React Native setup are project-specific |
| [callofports package manifest](https://github.com/gram12321/callofports/blob/73b34ff4c8360ce83bf201ac524957044a59d495/package.json) | TypeScript checking; map and route generation | Map/route generators and native packaging workflows are domain/platform-specific |
| [winemaker04 package manifest](https://github.com/gram12321/winemaker04/blob/3d596006ef6baaa426ea96f4c5eb9072297b0f1a/package.json) | TypeScript checks, Vitest, and Vite build scripts | Its application/server setup is not a ClickerChess decision |
| [Simulus01 package manifest](https://github.com/gram12321/Simulus01/blob/c39631701b0a1dcbb8ae0d13993747f5ca929336/package.json) | ESLint and Vite build scripts alongside TypeScript | Its dependencies and scripts are not ClickerChess decisions |
| [winemaker05 Playwright configuration](https://github.com/gram12321/winemaker05/blob/5e9d7af18de5fd3d6a82c2cf35dc75e2e8da654e/playwright.config.ts) | Example browser-test configuration | Reference example only; Playwright is not a ClickerChess dependency |

Playwright is only an optional browser-testing category to consider later;
the reference configuration does not establish that ClickerChess needs it.

Keep product behavior in [gameflow.md](gameflow.md) and current project facts
in [PROJECT_INFO.md](PROJECT_INFO.md).
