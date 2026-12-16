# ClickerChess project information

This page records the current verified project direction. It does not describe
an application implementation.

## Status

- Stage: product direction and working documentation; no application scaffold
  or implemented gameplay yet.
- Target: a browser-based game using React and TypeScript.
- Persistence direction: local-only storage for now. The specific browser
  storage API has not been selected here.
- Authentication: none planned at this stage.
- Backend: none currently. Supabase is only a possible future option if a
  concrete need for a database arises.
- Graphics: both 2D and 3D remain under consideration. PixiJS and Three.js are
  candidates, not selected dependencies.

## Confirmed technical direction

| Topic | Current direction | Not established |
|---|---|---|
| Runtime | Browser | Supported browser matrix and deployment |
| Application language | TypeScript | Compiler settings and language version |
| UI framework | React | Version and project setup |
| Persistence | Local-only | Storage API, schema, and save migration |
| Rendering | 2D or 3D is open | Renderer/library and rendering architecture |
| Server-side data | Not needed for the current direction | Whether a future database is needed |
| Accounts | Not planned now | Any future authentication design |

## Commands and verification

No application package manifest, scripts, test runner, or build commands have
been established in this documentation scope. Do not infer commands from the
framework choices; add verified commands when the app setup exists.

## Updating this page

Keep stable product choices here only when confirmed. Put open product choices
in [design.md](design.md), shared terms in [CONTEXT.md](CONTEXT.md), and
implementation facts in [gameflow.md](gameflow.md) after checking the code.
