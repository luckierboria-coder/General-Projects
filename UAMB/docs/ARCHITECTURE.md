# 调用链 / Request flow

MCP client → stdio → app/gateway.mjs → SDK Client → stdio → bundled/local-mcp/server.js.

每个下游进程仅配置一个只读目录。网关仅代理 read_file，诊断工具独立调用固定 Node 子进程。上游 Electron 入口保持独立。
Each worker has one read-only root. Only read_file is forwarded. Fixed diagnostics spawn Node directly. Electron remains a separate entry point.

每个命名空间独占一个 ReadBackend。启动时验证 tools 和 read_file。连接丢失后下次调用重连，不重放请求。
Each namespace owns one ReadBackend. Startup checks tools and read_file. The next call reconnects after disconnect without replaying previous calls.

HTTP 模式中每个会话有独立的 MCP Server 与传输实例，只共享无状态读取服务。调度先校验令牌和会话归属。配置见 app/GATEWAY.md。
Each HTTP session has a separate MCP server and transport. Stateless read workers are shared. Routing verifies the bearer principal and session owner first. See app/GATEWAY.md.

0.4 · tool-server.mjs 统一处理 tools/list 和 tools/call。registry.mjs 按会话创建独立 Plugin，首次发现或调用时连接，最多扫描八页。不重放已中断调用。
The tool router owns per-session plugins. Discovery or invocation opens an approved stdio process and scans up to eight pages. Interrupted requests are never replayed.

0.5 · catalog.mjs 在上游握手前发现获准的下游目录。静态资源与模板使用 uamb URI，提示词用服务名前缀。没有已验证条目时不声明资源或提示词能力。
Catalog discovery runs before the client handshake. Resources and templates use gateway URIs. Prompts carry a peer prefix. Resource and prompt capabilities require verified entries.

0.6 · catalog-events.mjs 为每个会话维护订阅和连接映射。支持 listChanged 的已授权服务即使目录暂空也可声明对应能力。刷新后只比较当前会话可见的目录。下游重连会重新发现目录，不重放业务调用。
Each session owns its subscriptions and peer map. A granted peer with listChanged may expose an initially empty catalog. Only visible catalog changes trigger notifications. Reconnect repeats discovery without replaying business calls.

0.7 · ToolDirectory 为每个会话的每个外部进程维护独立的工具列表。发现中收到重复通知时丢弃中间结果。调用前后都核对同一工具及其校验规则，避免返回过期结果。
Each session worker has its own ToolDirectory. Notifications during discovery invalidate intermediate scans. The gateway checks tool identity and validation rules before dispatch and again before returning results.

0.8 · progress.mjs 为每个会话管理活动令牌。通过 SDK 的请求上下文发送通知，保留 HTTP 请求关联。下游 SDK 单独分配令牌。每个请求最多排队 64 条更新，拥塞时保留最新值。
Each progressScope tracks active tokens for one client session. The request context associates notifications with the correct HTTP stream. The downstream SDK assigns its own token. Each request queues at most 64 updates and coalesces the tail under backpressure.
