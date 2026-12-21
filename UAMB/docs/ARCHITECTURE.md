# 调用链 / Request flow

MCP client → stdio → app/gateway.mjs → SDK Client → stdio → bundled/local-mcp/server.js.

每个下游进程仅配置一个只读目录。网关仅代理 read_file，诊断工具独立调用固定 Node 子进程。上游 Electron 入口保持独立。
Each worker has one read-only root. Only read_file is forwarded. Fixed diagnostics spawn Node directly. Electron remains a separate entry point.

每个命名空间独占一个 ReadBackend。启动时验证 tools 和 read_file。连接丢失后下次调用重连，不重放请求。
Each namespace owns one ReadBackend. Startup checks tools and read_file. The next call reconnects after disconnect without replaying previous calls.

HTTP 模式中每个会话有独立的 MCP Server 与传输实例，只共享无状态读取服务。调度先校验令牌和会话归属。配置见 app/GATEWAY.md。
Each HTTP session has a separate MCP server and transport. Stateless read workers are shared. Routing verifies the bearer principal and session owner first. See app/GATEWAY.md.
