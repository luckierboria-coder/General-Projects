# 兼容性 / Compatibility

| 接入 / Surface | 状态 / Evidence |
|---|---|
| Official JS SDK stdio | 初始化、工具发现与调用 / initialize, list and call tested |
| Streamable HTTP, SSE | 本机 SDK 测试通过 / loopback SDK tested |
| OAuth, advanced capabilities | 待实现或验证 / pending |
| ChatGPT, Claude, Gemini, Codex Web/Desktop, Cursor, Antigravity | 真实对话及桌面客户端未验收 / live chats and desktop clients unverified |
| [Codex CLI 0.179.0](M1_ACCEPTANCE.md) | stdio 读文件、pwd、拒绝越界和组合命令，严格模式无工具 / read, pwd and denial checks, no tools in strict mode |
| 通用 Browser Bridge · MV3 | Partial · Chrome 工具栏授权、双来源模拟页、按轮确认 / toolbar action, two fixture origins, linked approvals |
| 真实对话 / Live AI conversations | Unverified · 包括 ChatGPT Plus / Instant、Claude、Gemini、Codex、Grok、DeepSeek、Qwen、Kimi、WorkBuddy 及其他网站 / all providers, no allowlist |
| Edge | Windows Edge 扩展本机诊断通过 / Windows Edge native diagnostic verified |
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

## Web 0.3 · 公开页面 / Public pages

[首次检查](https://github.com/luckierboria-coder/General-Projects/actions/runs/50945486776/job/157271765904) · [复查](https://github.com/luckierboria-coder/General-Projects/actions/runs/50946084673/job/157273750389) · [自测说明](../app/web/README.md)

Windows CI · Chrome · 匿名访问。首次有 7 站识别到候选编辑框并打开扩展，但本机诊断等待超时。复查补充 Windows 命令解释器环境和错误阶段记录。探测只查看顶层可见编辑框，不能确定用途。固定的 Node 版本请求仅输入扩展，未登录、未在网页填写或发送任何内容。
Anonymous Chrome on Windows CI. Seven pages reached the popup and timed out waiting for the diagnostic on the first run. The repeat supplies the Windows interpreter environment and records failure stages. Visible top-level editors are candidates only. The harness enters a fixed Node version request inside the extension. No sign-in, site input or submission.

| 复查结果 / Repeat | 网页 / Sites |
|---|---|
| 富文本框，扩展本机诊断通过 / Rich editor and local diagnostic passed | Gemini、Grok、Kimi、Perplexity、腾讯元宝 |
| 文本框，扩展本机诊断通过 / Textarea and local diagnostic passed | Qwen (chat.qwen.ai)、Z.ai、智谱清言 (chatglm.cn) |
| HTTP 403 | ChatGPT、Claude、DeepSeek、Mistral Le Chat、Meta AI |
| 加载后 3.5 秒未发现可用输入框 / No eligible editor after 3.5 s | 豆包 Doubao、Poe |
| 跨来源跳转，停止检查 / Cross-origin redirect | Microsoft Copilot |

8/16 通过扩展内诊断，即弹窗来源匹配且本机返回预期 Node 版本。其余入口兼容性未知。真实对话验收 0 家。
8/16 matched the popup origin and returned the expected local Node version. Other outcomes are inconclusive. No live conversations certified.

### 手动验收 / Manual acceptance

1. 进入聊天页，点扩展里的“体验”，查看草稿再自行发送。Open Demo, review the draft and send manually.
2. 等回复完整后重新打开扩展，检查本轮 ID 和 node_version。首次跳转须确认账号和会话未变。Reopen after generation. Check the turn ID and node_version. Reconfirm identity and conversation after the first URL change.
3. 确认执行一次，核对版本，填入空白框或复制并发送。检查下一轮是否使用 next。Approve once, verify the version and insert or copy it. Send manually and verify the next turn ID.
4. 分别记录自动识别、手动粘贴、填入和多轮结果。勿记录令牌和私人对话。Report automatic detection, paste fallback, insertion and follow-up separately. Omit tokens and private chats.

## Web 0.4 · Chrome

[模拟页验证](TEST_REPORT.md)覆盖段落、JSON 围栏和开放组件内已聚焦的空编辑器。未复测上方 16 个公开入口。真实对话仍待验证。
Fixtures cover paragraphs, JSON fences and focused empty editors in open shadow roots. The 16 public probes above were not repeated. Live chat verification is pending.

## Web 0.5

Chrome 模拟页已验证同网址双标签隔离及刷新后重新确认。[测试记录](TEST_REPORT.md)。16 个公开入口的数据仍为 0.3，真实账号对话和无标记账号切换未验收。
Chrome fixtures passed same-URL isolation and reload reconfirmation. Public probes remain from 0.3. Live accounts and unmarked identity switches are unverified.

## Web 0.6

Windows、Linux 的 Electron CI 验证 Chrome、Edge 注册和检查。Linux Chrome 模拟页验证真实 Native Messaging。Edge 浏览器通信、真实模型对话和安装版桌面程序未验收。
Windows and Linux Electron CI verified Chrome and Edge registration. Linux Chrome fixtures exercised actual native messaging. Edge messaging, live model conversations and installed desktop builds remain unverified.

## UAMB-025 · 本地桌面 / Local desktop

Windows Edge 159.0.4402.55 扩展调用本机宿主返回 Node v24.24.0。Windows 和 Linux x64 便携版通过 CI 启动检查。未验证 Edge AI 对话、Linux Edge、macOS、ARM 和安装向导。
Windows Edge returned the local Node version. Both x64 portable builds passed startup CI. Edge AI chats, Linux Edge, macOS, ARM and installers remain unverified.

## UAMB-026 · 0.7

[最新验收表](ACCEPTANCE-026.md) · Edge 与 Chrome 在模拟聊天页通过自动多轮。没有将 0.3 的 16 站匿名页面检查外推为真实模型兼容性。自动模式与手动恢复流程分开验证。
Automatic turns passed on Edge and Chrome fixtures. The earlier 16 anonymous probes do not certify live models. Manual reload recovery is separate.
