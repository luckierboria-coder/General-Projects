# UAMB · Universal Agent MCP Bridge
**0.8.0 · [原版控制台与 AI 接入 / Upstream console and AI connections](app/PORTABLE.md)** · [中文使用说明](app/中文使用说明.md)


**网页优先 / Web first** · [通用扩展安装与自测 / Web setup](app/web/README.md) · [最新路线审核 / Roadmap review](docs/ACCEPTANCE-026.md) · [公开页检查 / Public checks](docs/COMPATIBILITY_MATRIX.md)
[中文使用说明](app/中文使用说明.md) · [自动任务验收 / Automation evidence](docs/ACCEPTANCE-026.md)

0.7 的自动任务在便携版中启用。选定工具、目标网址和任务后逐项核对本次授权，在目标标签页按 Alt+Shift+U，扩展自动发送清单、调用及结果。Chrome 和 Edge 已通过模拟网页测试。在线 AI 对话尚未验收。
Portable 0.7 adds per-task authorization and automatic multi-turn execution. Grant specific tools for an exact chat URL and press Alt+Shift+U in that tab. Browser fixtures passed. Live AI conversations still need verification.


[Windows / Linux x64 本地桌面预览 · UAMB Local 0.7](app/PORTABLE.md) · [构建 / Build](docs/BUILD_GUIDE.md#portable)

[桌面注册与连接检测 / Desktop registration and connection test](docs/BUILD_GUIDE.md#web-setup)

Web 0.6 可生成授权工具清单，打开弹窗时识别代码块或独立段落中的本轮请求。用户逐次批准，核对结果后复制或填入空白编辑框。同标签刷新后可核对身份并恢复未使用的轮次。无网站白名单，真实平台兼容性待验收。
Web 0.6 lists authorized tools and detects current requests in code blocks or standalone paragraphs on popup open. Approve each call and review before inserting. Reconfirm an unused turn after a same-tab reload. No site allowlist. Live platforms remain unverified.

[仅共享工具 / Share tools only](docs/BUILD_GUIDE.md#share-tools)

[M1 验收与 Codex CLI 配置 / Acceptance and Codex CLI setup](docs/M1_ACCEPTANCE.md)
[桌面 MCP 授权与健康检查 / Desktop approvals and health](docs/BUILD_GUIDE.md#peer-approval)

0.15 预览版提供 stdio、令牌认证的本机 Streamable HTTP 和 SSE、只读文件和可选终端诊断。使用 Node.js 24，无需模型密钥。桌面概览页已接入本地网关，见[启动步骤](docs/BUILD_GUIDE.md)。
The local preview exposes read-only files and optional diagnostics over stdio or authenticated loopback Streamable HTTP and SSE with Node.js 24. No model key required. The desktop overview now launches the gateway.

[客户端配置 / Client configuration](app/GATEWAY.md) · [构建 / Build](docs/BUILD_GUIDE.md) · [测试 / Tests](docs/TEST_REPORT.md) · [安全 / Security](docs/SECURITY.md) · [MIT](app/LICENSE) · [进度 / Progress](PROGRESS.md) · [交接 / Handoff](HANDOFF.md)

可选的本地第三方 Node.js stdio 服务需要预先审核。参阅[服务注册与授权](app/GATEWAY.md)。
Optional local Node.js stdio servers require prior approval. See [registration and grants](app/GATEWAY.md).

0.5 支持按会话授权的资源、单参数模板、单文件和提示词。配置示例见 [GATEWAY.md](app/GATEWAY.md)。
0.5 adds scoped resources, single-parameter templates, pinned files and prompts. See the client guide for grants.

0.6 · 支持显式资源订阅、按会话分发的目录通知及下游重连。参阅[配置说明](app/GATEWAY.md)。
0.6 adds opt-in subscriptions, session-scoped catalog notifications and worker recovery.

0.7 · 接收下游工具变更后，网关同步刷新会话可见的工具列表及其参数校验规则。
0.7 refreshes visible tools and their argument validators together on downstream tool changes.

0.8 · 支持按请求转发进度和取消。参见[使用示例](app/GATEWAY.md)。
0.8 adds request-scoped progress and cancellation. See the client guide for an SDK example.

0.9 · 桌面启动前勾选“允许列目录及搜索正文”，或传入 `--browse`。参阅[配置及分页示例](app/GATEWAY.md)。
Enable List and search contents before desktop startup, or pass `--browse`. See the gateway guide for paging and scope examples.

0.10 · 浏览权限下提供文件详情。JavaScript 语法检查可单独开启。工具调用支持按会话设置日志级别。[配置示例](app/GATEWAY.md)
File metadata uses the browse grant. JavaScript syntax checks are opt-in. Tool sessions support MCP logging levels.

0.11 · [可选 MCP Roots 严格模式](app/GATEWAY.md) 只向客户端提供其声明且本机已授权的挂载。默认关闭。
Optional strict MCP Roots mode limits built-in tools to exact matches within local grants. Disabled by default.

0.12 · 命令行严格模式可在已审核的工具注册表中为每个服务绑定一个目录。[配置示例](app/GATEWAY.md)
In strict CLI mode, bind one approved directory per tools-only peer.

0.13 · 可信单工具服务可通过支持 MCP Elicitation 的客户端请求确认或固定选项。[表单示例](app/GATEWAY.md)
A trusted single-tool peer can ask a form-capable MCP client for boolean or enum values. See the gateway guide.

0.14 · [文本 Sampling](app/GATEWAY.md) 默认关闭，仅按注册表和客户端授权转发一次模型请求。模型由客户端提供，可能产生费用。
Text sampling is off by default. Reviewed peers can request a single text completion from a capable client. Provider charges may apply.
