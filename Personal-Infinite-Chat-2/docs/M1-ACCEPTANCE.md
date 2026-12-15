# M1 Acceptance Record

**Status: PASS — foundation milestone only**  
**GitHub Actions:** Run 49490363431  
**Verified commit:** e9c9ca901a4494fe6b4df178253f57fd8529a5d8  
**Platform:** Windows Latest, Node 24.23.0, npm 11.21.3  
**Artifact:** [pic2-electron-build](https://github.com/luckierboria-coder/General-Projects/actions/runs/49490363431/artifacts/16855142819) — ID 16855142819, 100,558 bytes

## Results

| Check | Result | Evidence |
|---|---|---|
| npm ci | PASS | 164 packages installed |
| Package TypeScript build | PASS | `tsc -b --pretty false` |
| Electron TypeScript check | PASS | `tsc -p apps/desktop/tsconfig.json --noEmit` |
| Unit/integration tests | PASS | 6 files, 9 tests |
| Agent + MCP STDIO round trip | PASS | Real child-process MCP test server |
| SQLite FTS5/profile isolation | PASS | Database tests |
| Permission trust boundary | PASS | Untrusted annotation cannot auto-authorize |
| Provider model metadata | PASS | Mock Provider model-list test |
| SIWC tool payload shape | PASS | `additional_tools` structured payload test |
| Electron build | PASS | Main, preload and renderer |
| Bundle layout | PASS | `main/index.js`, `preload/index.mjs`, `renderer/index.html` |
| Artifact upload | PASS | Artifact ID above |

## Agent/MCP integration path verified

1. CI starts a real MCP Server as a STDIO child process using the explicitly test-only direct-launch override.
2. MCP Host completes initialize and `tools/list`.
3. Mock Provider emits a structured `tool_call` event; no text-JSON parsing is used.
4. Agent Runtime validates the arguments against the MCP JSON Schema (Draft 2020-12).
5. Permission policy checks the Server trust level and tool annotations.
6. MCP Host sends `tools/call` and receives the result.
7. Agent Runtime appends a structured `function_call_output` item.
8. Provider continues and emits the final answer.

## Security boundaries verified

- Direct MCP process spawning is denied by default. CI uses an explicit test-only override.
- MCP Server trust defaults to `untrusted`; readOnlyHint alone cannot grant automatic access.
- Sensitive environment keys such as API keys, tokens, passwords and cookies are rejected.
- Tool schemas are size/depth/node bounded; external JSON Schema references are rejected.
- Production MCP process execution remains disabled until the Windows AppContainer Process Broker is implemented and tested.

## Explicitly not covered by this acceptance

- No live ChatGPT Plus OAuth sign-in or real SIWC model request was executed. The SIWC Responses adapter builds the documented `additional_tools` input; real user authorization testing remains pending.
- No production MCP Server can be launched yet; the M1 STDIO process test uses a test-only override.
- No local filesystem, shell, PowerShell, Git or process-control tools are implemented.
- No Context Engine, automatic compaction, long-term Memory Engine or multi-account UI is implemented.
- Electron bundle build is verified, but this artifact is not a Windows installer and no interactive desktop runtime smoke test has been recorded.

M1 is accepted as the **foundation milestone** only. These exclusions remain scheduled in M2–M6 and must not be described as implemented.
