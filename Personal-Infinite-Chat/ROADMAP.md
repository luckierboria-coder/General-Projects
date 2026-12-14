# 路线 — 简体中文

| 阶段 | 交付与验收 |
|---|---|
| M0.0 | 桌面框架、SQLite 数据层、账号隔离设计、自动测试 |
| M0.1 | 官方 SIWC 登录、刷新/撤销、模型发现、独立 API Key 通道；真实账号返回完整流式响应才通过 |
| M0.2 | 多聊天界面、并发队列/取消、崩溃恢复、导入导出；Windows 安装包 |
| M1 | 预算化上下文组装与自动压缩；模拟超过窗口、多轮压缩仍保留全部原文；模型调用真实验证 |
| M2 | 全文+语义+时间检索、消息溯源、记忆更新/废弃、可控跨聊天共享；用长历史回归集测试 |
| M3 | 并发、隐私、备份/恢复、迁移、长时间运行验收 |
| B | 后续网站/跨设备前端复用协议和核心；SIWC 仍由每位用户控制的运行时直接调用；远程托管接入待官方资格确认 |

核心分层：UI、Conversation Service、Context Engine、Memory Engine、Storage、Model Provider、Credential Store、可选 Sync。A 用本地数据层与本地模型运行时；B 只更换界面/存储传输适配层，不重写上下文引擎。以用户和对话 ID 隔离检索，按账号限定并发，不利用账号切换绕限额。

无限是逻辑历史无固定上限，受磁盘和模型窗口约束；检索/摘要可能遗漏，保留原文和可审计来源。默认不上传历史，不提供自动付费回退。

---

# Roadmap — English

| Phase | Delivery and acceptance |
|---|---|
| M0.0 | Desktop shell, SQLite data layer, account isolation design and automated tests |
| M0.1 | Official SIWC sign-in, refresh/revocation, model discovery and separate API-key channel; pass only after a complete streamed live-account response |
| M0.2 | Multi-chat UI, concurrent queue/cancellation, crash recovery, import/export and Windows installer |
| M1 | Budgeted context assembly and automatic compaction; simulate exceeding the window and repeated compaction without loss of raw history; verify live calls |
| M2 | Full-text, semantic and time retrieval, message provenance, memory revision/supersession, controlled cross-chat sharing; long-history regression suite |
| M3 | Concurrency, privacy, backup/restore, migration and endurance acceptance |
| B | Future website/cross-device frontend reuses protocols and core; SIWC requests originate from each user's controlled runtime; hosted integration pending official eligibility verification |

Layers: UI, Conversation Service, Context Engine, Memory Engine, Storage, Model Provider, Credential Store and optional Sync. A uses local data and runtime; B replaces only presentation/storage transport adapters, not the context engine. Scope retrieval by user and conversation IDs and limit concurrency per account; never rotate accounts to evade limits.

Infinite means no fixed logical history limit, subject to disk and model windows. Retrieval/summary may omit details; preserve raw text and auditable sources. No history upload by default and no automatic paid fallback.
