# 路线 — 简体中文

| 阶段 | 交付与验收 | 状态 |
|---|---|---|
| M0.0 | Electron 桌面壳、SQLite schema/migrations、默认本地档案、账号隔离、消息持久化/顺序、FTS5、自动测试、Windows 构建 | Windows CI 全部通过；用户机器运行验收待做 |
| M0.1 | 官方 SIWC 授权、Windows DPAPI、模型发现及流式响应 | Windows CI 已通过；真实 Plus 验收待做 |
| M0.2a | 持久化聊天工作区、账号选择、归档、历史搜索、中断状态恢复 | 已实现并通过 Windows CI 49261212047 |
| M0.2b | 聊天发送、流式持久化、模型选择、取消和重试 | Windows CI 49445247266 通过；真实账号待验收 |
| M0.2c | 独立并发、导入导出、备份恢复与完整性检查 | Windows CI 49445846705 通过 |
| M1 | token 预算、上下文组装、自动压缩/延续；多轮压缩仍保留全部原文并通过长对话回归 | Windows CI 49446320738 通过 |
| M2 | 全文+语义+时间检索、记忆提取/更新/废弃、消息溯源、可控跨聊天共享 | 轻量本机检索与共享通过 Windows CI 49446903823；真实账号待验收 |
| M3 | 并发、隐私、备份/恢复、迁移、长时间运行和用户验收 | Windows CI 49447513751 全部通过；用户机器跨版本升级和真实账号验收待完成 |
| M0.3 | 迁移工作区授权、目录/文件读取、逐次确认写入/进程/PowerShell及取消 | PR #4 已整合 PR #1 基础；Windows CI 49456609378 通过 |
| M0.4 | 通过 Plus 文本流实现单次提议、用户审阅、执行与结果回传 | 人工闭环通过 Windows 离线打包测试；原生结构化工具事件依赖上游，真实 Plus 待验收 |
| M0.5 | Provider 能力声明、工具授权 UX 与审计；仅在官方接口支持时评估 Plus tool calling，不修改 SIWC vendor | 未开始 |
| B | Web/跨设备前端复用核心；SIWC 请求必须由用户控制的运行时发起，支持同一用户的多台自有设备分别官方授权，聊天、摘要和记忆按客户端隔离；托管资格另行核实 | 暂缓开发；保留在路线图，恢复时间未定 |

| M0.6.1 | Codex App Server 进程管理、固定版本、stdio JSON-RPC、Windows 二进制 digest 与启动 probe | Windows CI [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062) 全部通过：47 项测试、真实 0.177.4 二进制 SHA 校验/JSON-RPC initialize、桌面构建、安装包和安装/重装/卸载 |
| M0.6.2 | 安全 SIWC token lease / broker、刷新、账号隔离、App Server 重启与 thread resume | 阻塞：当前固定 DevKit 没有公开 token lease API，方案审计中 |
| M0.6.3 | Codex Agent 事件流、文件/命令审批、workspace-write 沙箱、PIC UI 集成 | 未开始 |
| M0.6.4 | Plus 实机文件读取、修改、PowerShell、编译、取消和额度验证 | 未开始 |

## 架构原则

分层为 UI、Conversation Service、Context Engine、Memory Engine、Storage、Model Provider、Agent Orchestrator、Local Agent、Credential Store 和可选 Sync。A 使用本地数据层与本地运行时；B 只替换展示与存储传输适配层，不重写上下文引擎。Local Agent 仅在用户本机运行；当前 SIWC 使用人工审阅的文本提议。所有查询必须带 profile scope；同一对话消息写入事务化；不同对话可并发。

“无限”指逻辑历史不设固定条数上限，实际受磁盘、模型上下文窗口和服务商限制。检索/摘要可能遗漏，因此原文不可变、记忆需溯源。默认不上传历史，不自动切换付费通道。

---

# Roadmap — English

| Phase | Delivery and acceptance | Status |
|---|---|---|
| M0.0 | Electron shell, SQLite schema/migrations, default local profile, account isolation, persistent/sequenced messages, FTS5, automated tests and Windows build | Windows CI passed; user-machine runtime acceptance remains |
| M0.1 | Official SIWC authorization, Windows DPAPI, model discovery and streaming | Windows CI passed; live Plus acceptance pending |
| M0.2a | Persistent chat workspace, account selection, archive, history search and interrupted-state recovery | Implemented and passed Windows CI 49261212047 |
| M0.2b | Chat sending, stream persistence, model selection, cancellation and retry | Windows CI 49445247266 passed; live-account acceptance pending |
| M0.2c | Independent concurrent chats, import/export, backup/restore and integrity checks | Windows CI 49445846705 passed |
| M1 | Token budgeting, context assembly, automatic compaction/continuation; long-chat regression proves raw history survives repeated compaction | Windows CI 49446320738 passed |
| M2 | Full-text, semantic and temporal retrieval, memory extraction/revision/supersession, message provenance and controlled cross-chat sharing | Lightweight local retrieval and sharing passed Windows CI 49446903823; live-account acceptance pending |
| M3 | Concurrency, privacy, backup/restore, migration, endurance and user acceptance | Windows CI 49447513751 passed all steps; cross-version upgrades on user machines and live-account acceptance remain |
| M0.3 | Port workspace authorization, directory and file reads, per-call-approved writes/processes/PowerShell and cancellation | PR #1 foundation integrated in PR #4; Windows CI 49456609378 passed |
| M0.4 | One text proposal at a time over the Plus stream with review, execution and result submission | Packaged offline test passed for the human-reviewed loop; native structured events depend on upstream, live Plus acceptance pending |
| M0.5 | Provider capability declarations, tool-approval UX and audit; evaluate Plus tool calling only if an official supported interface exists; do not modify the SIWC vendor | Not started |
| B | Web/cross-device frontend reuses the core; SIWC requests must originate from a user-controlled runtime, with independent official authorization on multiple devices owned by the same user, isolation of chats, summaries and memories per client, and separate review of hosted eligibility | Development deferred; retained on the roadmap with no restart date |

| M0.6.1 | Codex App Server process manager, pinned version, stdio JSON-RPC, Windows binary digest and startup probe | Windows CI [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062) passed: 47 tests, real 0.177.4 binary digest/JSON-RPC initialize, desktop build, installer and install/reinstall/uninstall |
| M0.6.2 | Secure SIWC token lease/broker, refresh, account isolation, App Server restart and thread resume | Blocked: pinned DevKit exposes no public token lease API; evaluating options |
| M0.6.3 | Codex Agent event stream, file/command approvals, workspace-write sandbox and PIC UI integration | Not started |
| M0.6.4 | Live Plus acceptance for file read/edit, PowerShell, builds, cancellation and quota behavior | Not started |

## Architecture principles

Layers: UI, Conversation Service, Context Engine, Memory Engine, Storage, Model Provider, Agent Orchestrator, Local Agent, Credential Store and optional Sync. A uses local storage and runtime; B changes only presentation and storage-transport adapters, not the context engine. Local Agent runs only on the user's machine; current SIWC uses human-reviewed text proposals. Every query must carry profile scope; writes within one conversation are transactional; different conversations can run concurrently.

“Infinite” means no fixed logical message-count limit, subject to disk, model context windows and provider limits. Retrieval/summaries may omit details, so raw history is immutable and memories require provenance. No history upload by default and no automatic paid-channel fallback.
