# PIC2 Filesystem MCP Server

A workspace-scoped MCP STDIO server. It refuses to start unless `PIC2_WORKSPACE_ROOT` names an existing directory.

## Tools

- `list_directory`: list files/directories; symbolic links are reported, never followed.
- `read_file`: read UTF-8 files up to 256 KiB.
- `search_files`: recursively search names (depth capped at 32).
- `search_content`: search UTF-8 text (1 MiB per file; skips binary files, `.git`, and `node_modules`).
- `write_file`: create or replace a UTF-8 file up to 1 MiB. This is marked destructive and must receive explicit Agent Runtime approval.

## Security boundaries

- All paths are resolved against the canonical workspace root.
- Existing paths are checked after `realpath`, preventing ordinary symlink escape.
- Writes require an existing canonical parent directory inside the workspace.
- The server does not expose delete, shell, arbitrary process execution, or arbitrary environment mutation.
- This is defense in depth, not an OS sandbox. Path validation alone cannot eliminate filesystem TOCTOU races. Production launch must remain behind the Windows AppContainer Broker and Job Object controls; direct MCP process launch is disabled by default in PIC2.

## Build

`npm run build -w @pic2/filesystem-mcp-server`
