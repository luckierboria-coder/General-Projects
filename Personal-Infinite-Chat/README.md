# Personal Infinite Chat (PIC) — 简体中文

本地优先的开源 AI 聊天客户端。目标是无限延续的对话、完整历史和可检索长期记忆，不是无限模型调用。不同用户使用自己的账号和本地数据；同一用户可同时开启多个独立对话。

优先开发 A（Windows 桌面端），B（网站/跨设备）后续复用核心模块。初步技术选型：Electron + TypeScript + React、SQLite、官方 Sign in with ChatGPT (SIWC) 和独立的 OpenAI API 适配器。模型以账号实际返回的目录为准。

当前状态：M0 工程规划，尚无可安装客户端；未验证真实 OAuth 或推理。见 [ROADMAP](ROADMAP.md)、[PROGRESS](PROGRESS.md)、[AGENTS](AGENTS.md)。安装、测试命令在实现后登记。项目继承仓库 MIT 许可证；第三方组件遵循其各自许可。

官方参考：[SIWC 开源客户端](https://developers.openai.com/siwc/token-sharing-open-source)、[官方示例](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)、[条款](https://openai.com/policies/sign-in-with-chatgpt-terms/)。

---

# Personal Infinite Chat (PIC) — English

A local-first open-source AI chat client for indefinitely continued conversations, complete history and searchable long-term memory, not unlimited model requests. Each user uses their own account and local data; multiple independent conversations can run concurrently per user.

Build A (Windows desktop) first; B (website/cross-device) will reuse core modules later. Preliminary stack: Electron + TypeScript + React, SQLite, official Sign in with ChatGPT (SIWC), and a separate OpenAI API adapter. Discover model availability from the authenticated account's catalog.

Status: M0 engineering planning; no installable client and no verified live OAuth or inference yet. See [ROADMAP](ROADMAP.md), [PROGRESS](PROGRESS.md), [AGENTS](AGENTS.md). Installation and test commands will be recorded upon implementation. The repository MIT license applies; third-party components retain their own licenses.

Official references: [SIWC open-source client](https://developers.openai.com/siwc/token-sharing-open-source), [official example](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt), [terms](https://openai.com/policies/sign-in-with-chatgpt-terms/).
