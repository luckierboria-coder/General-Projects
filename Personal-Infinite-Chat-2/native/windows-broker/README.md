# PIC2 Windows Process Broker — M2.0 prototype

## Implemented
- Creates or opens a dedicated AppContainer profile and obtains its SID.
- Creates a Windows Job Object with KILL_ON_JOB_CLOSE.
- Emits a machine-readable self-test result.

## Not implemented
- This prototype launches no child process.
- No workspace ACL is granted to the AppContainer SID.
- No STARTUPINFOEX / SECURITY_CAPABILITIES launch path exists.
- No IPC protocol, stdout/stderr streaming, timeout controller or cancellation API exists.
- No filesystem or network isolation claim is made.

Production MCP process launch must remain disabled. The next increment must add minimal ACL grants, suspended AppContainer process creation, Job assignment before resume, and runtime boundary tests. Never add an unrestricted fallback.

## Build
- cmake -S . -B build -A x64
- cmake --build build --config Release
- ctest --test-dir build -C Release --output-on-failure
