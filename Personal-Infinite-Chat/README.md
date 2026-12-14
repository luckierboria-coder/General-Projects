# Personal Infinite Chat (PIC) — 简体中文

本地优先的 AI 聊天客户端。目标是无限延续对话、永久保存完整历史、检索长期记忆；不承诺无限模型调用。每位使用者拥有独立本地数据和自己的模型授权；单个用户可同时开启多个互相隔离的聊天。

## 当前状态

M0.0 桌面基础框架与 SQLite 数据层已实现。Windows GitHub Actions 已完成一次完整的类型检查、数据库测试、Electron 构建、原生 SQLite 重建和 Windows unpacked 打包；最近一次已确认 CI：[Run 49248489178](https://github.com/luckierboria-coder/General-Projects/actions/runs/49248489178)。其后又增加默认本地档案初始化和数据库重开迁移测试，等待下一轮 CI。当前 UI 是工程壳，不是可用聊天客户端；真实 SIWC 登录、模型请求和用户端运行尚未验证。

## 开发环境（Windows）

- Git
- Node.js 24.23.0（见 .nvmrc）
- npm 11
- 首次安装：在本目录执行 npm run setup。该命令会检出固定版本的 SIWC DevKit、按 package-lock 执行 npm ci，并为 Electron 重建 better-sqlite3。
- 开发运行：npm run dev
- 类型检查：npm run typecheck
- 数据库测试：npm test
- 构建：npm run build
- Windows unpacked 打包：npm run package:win

SQLite 数据库位于 Electron userData 目录的 pic.sqlite。当前 schema v1 包含本地用户档案、Provider 账号元数据、独立会话与消息、摘要、记忆来源、设置和 FTS5 全文索引。OAuth/API 凭证不写入此业务数据库。聊天 UI 尚未接通这些存储 API。

## 技术栈

Electron 45、electron-vite 6、React 19、TypeScript 7、better-sqlite3 13、SQLite FTS5。A（Windows 桌面端）先行；B（网站/跨设备）以后复用核心服务和数据模型。模型能力按各用户实际授权返回的模型目录发现，不硬编码网页端模型能力。

## 许可与 SIWC

本项目自有代码适用仓库 MIT 许可。OpenAI Sign in with ChatGPT DevKit 固定在 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a，其上游许可为 Noncommercial；当前集成路线仅适用于非商业开发和分发。完整边界见 THIRD-PARTY-NOTICES.md。不得将 DevKit 代码重新标注为 MIT。商业用途前必须取得许可或替换组件。

## 文档

- AGENTS.md：Agent 开发约束与环境命令
- ROADMAP.md：阶段目标及验收
- PROGRESS.md：当前真实进度与验证记录
- THIRD-PARTY-NOTICES.md：第三方许可

---

# Personal Infinite Chat (PIC) — English

A local-first AI chat client for indefinitely continued conversations, permanent full-history storage and searchable long-term memory. It does not promise unlimited model requests. Each user owns separate local data and model authorization; one user can run multiple isolated conversations concurrently.

## Current status

The M0.0 desktop shell and SQLite data layer are implemented. Windows GitHub Actions has completed type checking, database tests, Electron build, native SQLite rebuild and Windows unpacked packaging; the latest confirmed CI is [Run 49248489178](https://github.com/luckierboria-coder/General-Projects/actions/runs/49248489178). Default local-profile initialization and a reopen/migration test were added afterward and are awaiting the next CI run. The current UI is an engineering shell, not a usable chat client. Live SIWC sign-in, model requests and user-machine runtime have not been verified.

## Development environment (Windows)

- Git
- Node.js 24.23.0 (see .nvmrc)
- npm 11
- First-time setup: run npm run setup in this directory. It checks out the pinned SIWC DevKit, runs npm ci from package-lock and rebuilds better-sqlite3 for Electron.
- Development: npm run dev
- Type check: npm run typecheck
- Database tests: npm test
- Build: npm run build
- Windows unpacked package: npm run package:win

The SQLite database is pic.sqlite in Electron's userData directory. Schema v1 contains local profiles, Provider account metadata, isolated conversations and messages, summaries, memory provenance, settings and an FTS5 full-text index. OAuth/API credentials are not stored in this business database. The chat UI is not yet wired to these storage APIs.

## Stack

Electron 45, electron-vite 6, React 19, TypeScript 7, better-sqlite3 13 and SQLite FTS5. A (Windows desktop) comes first; B (website/cross-device) will later reuse core services and data models. Discover models from each user's actual authorized model catalog; do not hard-code web ChatGPT capabilities.

## Licensing and SIWC

First-party code is covered by the repository MIT license. The OpenAI Sign in with ChatGPT DevKit is pinned to commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a and is under an upstream Noncommercial license; the current integration path is for noncommercial development and distribution only. See THIRD-PARTY-NOTICES.md. Do not relabel DevKit code as MIT. Obtain permission or replace the component before commercial use.

## Documentation

- AGENTS.md: agent constraints and environment commands
- ROADMAP.md: phases and acceptance
- PROGRESS.md: actual status and verification
- THIRD-PARTY-NOTICES.md: third-party licenses
