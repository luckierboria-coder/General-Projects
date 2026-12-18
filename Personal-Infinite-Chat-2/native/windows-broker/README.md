# PIC2 Windows Process Broker — M2.0 prototype

## Implemented
- Creates or opens a dedicated AppContainer profile and obtains its SID.
- Creates a Windows Job Object with KILL_ON_JOB_CLOSE.
- Emits a machine-readable self-test result.

## Not implemented
- A restricted launch primitive now uses STARTUPINFOEX + SECURITY_CAPABILITIES to create a child suspended, assign it to a Job Object, then resume it.
- The child receives a minimal environment containing only SystemRoot/WINDIR; it does not inherit the parent environment or ChatGPT/API credentials.
- No workspace ACL is granted to the AppContainer SID, so the child cannot yet access authorized user workspace files.
- The launch primitive is not yet wired to MCP Host or exposed as a production execution interface.
- No broker IPC protocol, stdout/stderr streaming, general task timeout controller or cancellation API exists. The self-test itself has a bounded 15-second wait.
- No filesystem or network isolation claim is made.

Production MCP process launch must remain disabled. The next increment must add minimal ACL grants with rollback, broker IPC, stdout/stderr streaming, timeout/cancellation, and runtime boundary tests. The current launch primitive must remain disconnected from production MCP until those tests pass. Never add an unrestricted fallback.

## Build
- cmake -S . -B build -A x64
- cmake --build build --config Release
- ctest --test-dir build -C Release --output-on-failure
