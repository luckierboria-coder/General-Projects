# 兼容性 / Compatibility

| 接入 / Surface | 状态 / Evidence |
|---|---|
| Official JS SDK stdio | 初始化、工具发现与调用 / initialize, list and call tested |
| Streamable HTTP, SSE | 本机 SDK 测试通过 / loopback SDK tested |
| OAuth, advanced capabilities | 待实现或验证 / pending |
| ChatGPT, Claude, Gemini, Codex Web/Desktop, Cursor, Antigravity | 网页及客户端均未实测 / unverified |
| [Codex CLI 0.179.0](M1_ACCEPTANCE.md) | stdio 读文件、pwd、拒绝越界和组合命令，严格模式无工具 / read, pwd and denial checks, no tools in strict mode |
| 通用 Browser Bridge · MV3 | Partial · Chrome 工具栏授权、双来源模拟页、按轮确认 / toolbar action, two fixture origins, linked approvals |
| 真实网页 / Live AI websites | Unverified · 包括 ChatGPT Plus / Instant、Claude、Gemini、Codex、Grok、DeepSeek、Qwen、Kimi、WorkBuddy 及其他网站 / all providers, no allowlist |
| Edge | 注册参数已测，浏览器实测待完成 / registration plan only |
| Firefox、Safari、移动端 / mobile | 当前无对应扩展包 / no extension build |
| @modelcontextprotocol/server-filesystem 2.5.0 | Linux Node 24 stdio read_text_file and pinned resource verified / 文本工具及单文件资源已验证 |
| Resources, templates, prompts | 同名双服务夹具通过 / tested with two fixture peers |
| Resource notifications | Streamable HTTP + SSE fixture sessions / 测试服务双会话验证 |
| notifications/tools/list_changed | 双服务 stdio 夹具验证 / two fixture peers over stdio |
| Progress and cancellation | stdio, Streamable HTTP, legacy SSE / 测试服务验证 |
| Electron D01 | Windows + Linux CI · 选择器替身，实际读文件、pwd、停止 / picker stub, real SDK read, pwd and stop |
| Electron D02 | Windows + Linux CI · 可选目录列表与正文搜索 / opt-in listing and text search via SDK |
| D03 · Electron + MCP | Windows / Linux · 文件详情、JS 语法检查和活动记录 / metadata, JS checks and activity verified |
| MCP Roots · 0.11 | stdio、HTTP、SSE 内置工具授权和撤销 / scoped built-ins, no third-party forwarding |
| MCP Roots · 0.12 | 双服务隔离与在途撤销，Linux 官方 Filesystem 2.5.0 / peer isolation, in-flight withdrawal and official Linux filesystem check |
| MCP Elicitation · 0.13 | 已审核布尔和枚举表单，SDK 夹具 / approved boolean and enum forms, SDK fixtures |
| Sampling · 0.14 | 单次文本，SDK 模拟回复，未调用付费模型 / one text request, scripted SDK replies, no paid model |
| Electron · UAMB-016 | 手动检查本地 Node stdio 服务，Linux 官方 Filesystem 2.5.0 实测 / on-demand stdio checks, real Filesystem 2.5.0 on Linux |
| Electron · UAMB-017 | Windows / Linux · 会话审批、取消、撤销，原生对话框替身 / session approval, cancellation and revocation with native dialog stubs |
| Electron · UAMB-018 | SDK 测试服务，Linux Codex CLI 0.179.0 → HTTP → Filesystem 2.5.0 读取 / SDK fixture and separate Linux controller round trip |
