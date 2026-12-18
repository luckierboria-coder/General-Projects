# PIC2 Windows Process Broker — M2.0 prototype

## Implemented
- Creates or opens a dedicated AppContainer profile and obtains its SID.
- Creates a Windows Job Object with KILL_ON_JOB_CLOSE.
- Emits a machine-readable self-test result.

## Not implemented
- A restricted launch primitive now uses STARTUPINFOEX + SECURITY_CAPABILITIES to create a child suspended, assign it to a Job Object, then resume it.
- The child receives an explicit allowlisted Unicode environment. AppContainer-specific LOCALAPPDATA is obtained from GetAppContainerFolderPath; TEMP/TMP point to its Temp subdirectory. SystemRoot/WINDIR, ComSpec, PATH (System32 only), SystemDrive, OS and non-secret processor metadata are included. The full parent environment is never inherited, so SIWC/API credentials are not passed through this mechanism.
- No workspace ACL is granted to the AppContainer SID, so the child cannot yet access authorized user workspace files.
- The launch primitive is not yet wired to MCP Host or exposed as a production execution interface.
- No broker IPC protocol, stdout/stderr streaming, general task timeout controller or cancellation API exists. The self-test itself has a bounded 15-second wait.
- No filesystem or network isolation claim is made.

Production MCP process launch must remain disabled. The next increment must add minimal ACL grants with rollback, broker IPC, stdout/stderr streaming, timeout/cancellation, and runtime boundary tests. The current launch primitive must remain disconnected from production MCP until those tests pass. Never add an unrestricted fallback.

## Build
- cmake -S . -B build -A x64
- cmake --build build --config Release
- ctest --test-dir build -C Release --output-on-failure


## AppContainer environment requirement

Microsoft documents that AppContainer children use a redirected profile folder for LOCALAPPDATA and redirected TEMP/TMP locations. When CreateProcessW receives a non-null lpEnvironment, that block replaces the parent environment. Therefore the Broker obtains the profile folder from GetAppContainerFolderPath using the AppContainer SID and explicitly includes LOCALAPPDATA, TEMP and TMP in the child block. The path is not synthesized from a guessed Packages directory.

References:
- https://learn.microsoft.com/en-us/windows/win32/secauthz/implementing-an-appcontainer
- https://learn.microsoft.com/en-us/windows/win32/api/userenv/nf-userenv-getappcontainerfolderpath
- https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw

The implementation is still a prototype. A successful compile is not launch acceptance; the latest AppContainer launch and runtime assertions must pass in Windows CI before enabling any production process execution.
