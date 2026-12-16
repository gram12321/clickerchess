# Testing and tools

## Current status

No application scaffold or project-level test/build setup is documented here.
The package manager, test runner, linter, build process, and supported browsers
have not been established. No test command is currently verified.

## Candidate checks for a future scaffold

These are tool categories to evaluate once the application structure and needs
are known, not approved dependencies or commands:

| Category | Possible future use | ClickerChess status |
|---|---|---|
| TypeScript check | Catch static type errors | Candidate; no configuration or command |
| Lint | Find style and code-quality issues | Candidate; no linter selected |
| Unit tests | Verify isolated rules and utilities | Candidate; no test runner selected |
| Production build | Verify the browser app can be built | Candidate; no bundler selected |
| Browser tests | Exercise important flows in a browser, if useful | Optional candidate; no framework selected |

Do not copy a script name or command from another project into ClickerChess.
Once a scaffold exists, inspect its own manifest and configuration, choose
checks that fit the app, and record only verified commands below.

## When tooling is introduced

Record each command only after verifying it against the project configuration.
Include the purpose and any relevant environment requirements. Prefer the
smallest applicable test or check for routine changes, and record actual
results rather than implying that unrun checks passed.

Track application test strategy here once testable behavior exists. This could
include TypeScript checking, linting, Vitest unit tests, a Vite production
build, and optional Playwright browser tests, if those choices are justified
and actually configured.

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
