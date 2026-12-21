# Connection verification and recovery

The desktop bridge exposes a read-only Local Files connection_check tool. Supply a short fresh challenge and check the returned challenge and UTC timestamp. A successful call proves the current Local Files tool round trip, not the status of every MCP service.

If a model reports a tool problem:
1. Preserve the actual tool error, including its HTTP status if present.
2. For a transient connection error, make a fresh read-only connection_check call when available. If unavailable, an existing read-only tool such as list_roots can test the Local Files connection. If the failure persists, report that the connection is unverified rather than claiming the PC is offline.
3. HTTP 429 indicates remote throttling. Respect Retry-After when available and avoid rapid retries. Do not restart a healthy desktop bridge because a remote probe was throttled.
4. If a mutating command returned an ambiguous transport failure, verify its outcome through an appropriate read-only operation before considering another attempt. Never blindly replay the command.
5. Compare models using the same harmless tool and same bridge session. Record model, time, tool, and error category; do not collect prompts, credentials, file contents or session secrets.

The Windows Local Files controller retries actual child failures using increasing delays capped at five minutes, until the operator explicitly stops it. A stable run resets the backoff. Remote model routing and SSE admission are outside the bridge's control: this is not a model-specific patch and cannot guarantee availability. Browser and Meta Manager require independent end-to-end checks.

The proof tool is desktop-only; the restricted hosted stdio tool catalog is unchanged.
