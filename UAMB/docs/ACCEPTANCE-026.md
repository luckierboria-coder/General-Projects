# UAMB 0.7.0 · 需求核对与测试结论 / Acceptance review

2026-12-23 · [原始需求](USER_REQUIREMENTS.md) · [原路线](../ROADMAP.md) · [中文使用说明](../app/中文使用说明.md) · [构建证据](https://github.com/luckierboria-coder/General-Projects/actions/runs/51223388319)

**结论**　可在兼容的模拟网页跑通经授权的多轮工具调用。未达到全平台正式发行标准。此次交付为 Windows x64 未签名测试包。
Authorized multi-turn calls passed on compatible fixture sites. The Windows x64 build is unsigned. Production acceptance is incomplete.

## 本次六项要求 / Six requested outcomes

| 范围 / Scope | 实现与实测 / Implemented and exercised | 缺口 / Gaps |
|---|---|---|
| MCP | 本机客户端与网关。stdio、令牌 HTTP、SSE 同时运行。按服务隔离工具、文本资源和提示词。配置导入、常用位置扫描、启动停止、断开重连和旧授权失效。官方 Filesystem 2.5.0 读回实测。 / Client and server, transport concurrency, namespaced grants, import, reconnect and official Filesystem read. | HTTP 与 SSE 使用带认证的回环服务。外网生产端点、OAuth、所有第三方实现未验证。原网关的 Sampling、Roots、Elicitation 为受限代理，未在自动网页端全面代理。 / No production WAN or OAuth validation. Limited reverse capabilities in the existing gateway only. |
| 网页 / Web | Chromium MV3，按来源保存可选 CSS 配置。Edge 和 Chrome 模拟网页完成识别、自动填入和发送。 / Per-origin selectors and browser fixtures. | ChatGPT、Claude、Gemini、DeepSeek、豆包、千问及其他在线 AI 账号均无完整自动任务证据。无跨域 iframe、封闭组件和所有富文本编辑器保证。 / No live provider certification. |
| 自动执行 / Automation | 桌面授权，目标标签启动，自动发送清单、解析请求、调用服务、回传结果、处理下一轮和完成信号。无需逐次确认。 / One grant, user activation, automatic task loop. | 一次一个前台任务。精确网址、稳定页面、可识别回复及模型遵守协议是前提。15 分钟、100 次以内。刷新和切换标签中止。 / One stable foreground chat, bounded calls, no unattended resume. |
| 本机工具 / Tools | 16 个工作目录工具。固定命令、SQLite 只读、创建 DOCX、XLSX、PPTX、DXF、STL。任意已审核兼容 MCP 服务可配置。 / Workspace tools, fixed jobs, SQLite reads, file creation and configurable services. | 文档和模型文件读回不代表控制 Office、AutoCAD 或 SolidWorks。未验证专业软件原生操作、通用浏览器 Agent、持久终端、任意数据库写入。 / File interchange only. Native application control, persistent terminals and broad database support unverified. |
| 桌面 / Desktop | 便携版中文任务面板、服务列表、逐工具勾选、审批、历史事件、最终答复、笔记、取消与紧急停止。 / Desktop manager, scoped approval, history, notes and stop. | 任务状态不跨重启恢复。配置和笔记明文保存。没有完整的多账号管理及凭据保险库。 / No durable job recovery, full account management or vault. |
| 交付 / Delivery | Windows x64 包、中文指南、校验值、CI。 / Portable build, Chinese guide, checksum and CI. | 未签名，无官方安装程序、自动更新验收或生产发布。 / No signing, installer certification or production release. |

## 历史计划复核 / Original milestones

| 里程碑 | 当前状态 / Current status |
|---|---|
| M0 | 保留 MIT 来源及上游差异审计。分支依赖未整合，尚非独立 Fork。 / Source lineage audited. Stacked branches pending integration. |
| M1 | 原网关继续回归。工具、资源、模板、提示词、进度和部分反向能力有测试证据。OAuth、完整协商及高级能力互操作未验收。 / Gateway regressions and limited reverse capabilities tested. OAuth and full interoperability open. |
| M2 | Browser Bridge 模拟网页自动流程通过。需真实账号和站点条款允许下的测试。 / Browser fixtures passed. Live tests pending. |
| M3–M5 | ChatGPT、Claude、Gemini 网页及桌面端逐模式验收未完成。 / Web and desktop model modes pending. |
| M6 | 先前 Codex CLI 有真实工具证据。Cursor、Antigravity、Codex Web/Desktop 未验收。 / Prior Codex CLI only. |
| M7 | MCP 配置、导入和启停已接入。尚无完整 Skills 安装、签名、更新回滚及绑定。 / Service management present. Skill lifecycle incomplete. |
| M8 | 有事件历史与中止，缺持久队列、定时执行、断点恢复。 / Events and cancellation only. No durable scheduling. |
| M9 | 可手动保存和复用项目笔记。缺自动摘要、聊天归档、记忆索引和跨平台长期检索。 / Explicit notes only. No unified memory index. |
| M10 | 多服务并行与手动标签隔离已测。自动模式单任务。缺多账号并发、跨进程锁和完整身份校验。 / No concurrent autonomous accounts or cross-process locking assurance. |
| M11 | 其他网站可试通用适配，真实模型兼容性未逐站确认。 / Other providers unverified. |
| M12 | 双平台便携构建。完整桌面安装、升级、卸载、签名、性能与安全复审待完成。 / Portable builds only. Installer, update, performance and security gates open. |

## 验收注意事项 / Evidence limits

- CI 的 Edge 测试调用已打包的管理模块，选择目录和授权用测试替身。Chrome 使用本机 stdio 回声服务。二者均通过扩展按钮触发同一启动函数。未实测用户物理快捷键或付费账号。 / Edge tests use the packaged manager with stubbed user choices. Both browsers exercise the popup trigger, not a physical keyboard or paid account.
- 第三方 MCP 可执行其程序权限内的操作。没有全应用沙箱或对提示注入的绝对防护。请查阅[安全说明](SECURITY.md)。 / Third-party code runs with user privileges. Review security boundaries before use.
