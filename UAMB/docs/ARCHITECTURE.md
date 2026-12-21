# 调用链 / Request flow

MCP client → stdio → app/gateway.mjs → SDK Client → stdio → bundled/local-mcp/server.js.

每个进程仅配置一个只读目录。网关仅代理 read_file，诊断工具独立调用固定 Node 子进程。上游 Electron 入口保持独立。
Each process has one read-only root. Only read_file is forwarded. Fixed diagnostics spawn Node directly. Electron remains a separate entry point.
