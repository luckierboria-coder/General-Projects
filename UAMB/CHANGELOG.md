# 0.1.0 preview

新增独立 stdio 入口、只读项目文件、可选诊断工具及双平台 CI。
Added standalone stdio entry, read-only project files, opt-in diagnostics and cross-platform CI.

# 0.2.0 preview

支持最多八个命名只读服务，保留原有单目录参数。Up to eight named read workers with backward-compatible single-root invocation.

# 0.3.0 preview

新增本机 HTTP、旧版 SSE、令牌绑定会话和工具授权。Added loopback HTTP, legacy SSE, token-bound sessions and tool grants.

# 0.4.0 preview

按注册表哈希、入口哈希和工具名单授权 Node stdio 服务。每个会话独立启动和关闭。
Approved Node stdio servers with pinned manifests, entry hashes, allowlisted tools and per-session lifecycles.

# 0.5.0 preview

新增按服务和凭据隔离的资源、模板、单文件与提示词代理。
Added per-peer, per-credential routing for resources, templates, pinned files and prompts.

# 0.6.0 preview

按会话订阅资源，合并目录变更通知，并在下游重启后核验订阅。
Per-session resource subscriptions, coalesced catalog refresh and verified restoration after worker restart.

# 0.7.0 preview

工具变更触发授权列表与参数校验同步刷新，拒绝已撤销工具及过期结果。
Refresh approved tools and validators together. Reject withdrawn tools and stale results.

# 0.8.0 preview

转发调用进度和取消，隔离并发请求，过滤迟到更新。
Relay progress and cancellation, isolate concurrent requests and suppress late events.

# D01 · Desktop preview

概览页支持无密钥启动、只读目录授权、可选诊断、复制临时令牌、停止共享。保留上游隧道。
Overview now supports keyless launch, one read-only folder, optional diagnostics, copying an ephemeral token and stopping access. Upstream tunnels remain available.

# 0.9.0 preview · UAMB-D02

按目录授权分页列表与递归文件名、正文搜索。默认关闭，拒绝含上级目录段的文件路径。沿用原只读服务，不启用写入或 Shell。
Opt-in paged listing and recursive filename/text search per mount. Parent path segments are denied. Reuses the original read-only worker without writes or shell.

# 0.10.0 preview · D03

复用原 file_info，新增独立 JS 语法检查、工具审计及会话级 logging/setLevel。保留默认只读和原隧道行为。
Reuse file_info and add parse-only JS checks, redacted tool events and per-session logging/setLevel. Preserve read-only defaults and legacy tunnels.

# 0.11.0 preview · UAMB-011

新增可选 Roots 协商、目录撤销及工具列表刷新。兼容模式维持原行为。
Optional Roots negotiation, withdrawal and tool list refresh. Compatibility mode preserves existing behavior.

# 0.12.0 preview · UAMB-012

第三方工具按请求获取单个已批准的 Roots 目录，支持通知撤销和令牌隔离。默认模式不授予额外项目访问权限。
Approved external tools receive one pinned Root per request. Change notifications withdraw access in the session. Default mode does not grant additional project access.

# 0.13.0 preview · UAMB-013

新增按服务审核的 MCP 表单代理、拒绝与取消处理及跨会话测试。无表单配置的服务保持原有行为。
Added reviewed MCP form forwarding, refusal and cancellation handling, and cross-session tests. Unconfigured peers keep existing behavior.

# 0.14.0 preview · UAMB-014

新增单条文本 Sampling 转发。CLI、注册表和 HTTP 令牌分开授权。客户端可拒绝请求。取消或目录撤权后丢弃迟到结果。
Single-message text sampling uses independent CLI, registry and HTTP grants. Client refusal is respected. Late replies are discarded after cancellation or Roots withdrawal.
