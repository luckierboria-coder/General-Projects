# Personal Infinite Chat (PIC) — 简体中文

本地优先的 AI 聊天客户端。目标是无限延续对话、永久保存完整历史、检索长期记忆；不承诺无限模型调用。每位使用者拥有独立本地数据和自己的模型授权；单个用户可同时开启多个互相隔离的聊天。

## 当前状态

M0.0 桌面基础框架与 SQLite 数据层已实现，并通过 Windows GitHub Actions 完整验收：[CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916)，commit 25181204c5b0e31d843db31bb947694b31fefc7a。npm ci、TypeScript 类型检查、数据库回归测试、Electron 构建、原生 SQLite 模块重建、Windows unpacked 打包均通过。已生成 178,703,891-byte Windows artifact。

M0.1a 已通过 Windows CI：官方 SIWC 登录连接实验、Windows DPAPI 凭证保护、模型目录、固定消息流式诊断、离线回归测试及打包后启动/IPC/DPAPI 冒烟测试全部通过（[CI Run 49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947)）。真实 Plus 账号授权仍待用户实测。M0.1b 已通过 Windows CI：独立 OpenAI API Key DPAPI 加密档案、Models API 验证、模型发现、Responses 流式诊断、离线测试及打包冒烟全部通过（[CI Run 49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953)）。真实 API Key 和 Plus 账号仍需用户实测。M0.2a 已实现持久化聊天列表、账号选择、新建、打开、重命名、归档、历史搜索和中断状态恢复，并通过 [Windows CI 49261212047](https://github.com/luckierboria-coder/General-Projects/actions/runs/49261212047)。聊天发送属于下一阶段 M0.2b。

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

SQLite 数据库位于 Electron userData 目录的 pic.sqlite。当前 schema v1 包含本地用户档案、Provider 账号元数据、独立会话与消息、摘要、记忆来源、设置和 FTS5 全文索引。OAuth/API 凭证不写入此业务数据库。SIWC 凭证由官方 DevKit 的 Windows DPAPI 存储保护；API Key 保存在独立 DPAPI 加密文件，SQLite 只保存档案元数据。连接诊断输出独立于持久化聊天记录。

## 技术栈

Electron 45、electron-vite 6、React 19、TypeScript 7、better-sqlite3 13、SQLite FTS5、OpenAI 官方 JavaScript SDK 7.74.0。A（Windows 桌面端）先行；B（网站/跨设备）以后复用核心服务和数据模型。模型能力按各用户实际授权返回的模型目录发现，不硬编码网页端模型能力。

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

The M0.0 desktop shell and SQLite data layer are implemented and passed the complete Windows GitHub Actions pipeline: [CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916), commit 25181204c5b0e31d843db31bb947694b31fefc7a. npm ci, TypeScript type checking, database regression tests, Electron build, native SQLite rebuild and Windows unpacked packaging all passed. A 178,703,891-byte Windows artifact was generated.

M0.1a passed Windows CI: official SIWC sign-in lab, Windows DPAPI credential protection, model discovery, fixed-prompt streaming diagnostic, offline regression tests and packaged startup/IPC/DPAPI smoke tests ([CI Run 49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947)). A real Plus account still needs user testing. M0.1b passed Windows CI: separate DPAPI-encrypted OpenAI API-key profiles, Models API verification, model discovery, Responses streaming diagnostics, offline tests and packaged smoke checks all passed ([CI Run 49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953)). Live API-key and Plus-account tests remain user tasks. M0.2a implements the persistent chat list, account selection, create/open/rename/archive, history search and interrupted-state recovery. It passed [Windows CI 49261212047](https://github.com/luckierboria-coder/General-Projects/actions/runs/49261212047). Chat sending is scheduled for M0.2b.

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

The SQLite database is pic.sqlite in Electron's userData directory. Schema v1 contains local profiles, Provider account metadata, isolated conversations and messages, summaries, memory provenance, settings and an FTS5 full-text index. OAuth/API credentials are not stored in this business database. SIWC credentials use the official DevKit's Windows DPAPI-backed store; API keys live in a separate DPAPI-encrypted file while SQLite stores metadata only. Connection diagnostic output is kept separate from persistent chat history.

## Stack

Electron 45, electron-vite 6, React 19, TypeScript 7, better-sqlite3 13, SQLite FTS5 and the official OpenAI JavaScript SDK 7.74.0. A (Windows desktop) comes first; B (website/cross-device) will later reuse core services and data models. Discover models from each user's actual authorized model catalog; do not hard-code web ChatGPT capabilities.

## Licensing and SIWC

First-party code is covered by the repository MIT license. The OpenAI Sign in with ChatGPT DevKit is pinned to commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a and is under an upstream Noncommercial license; the current integration path is for noncommercial development and distribution only. See THIRD-PARTY-NOTICES.md. Do not relabel DevKit code as MIT. Obtain permission or replace the component before commercial use.

## Documentation

- AGENTS.md: agent constraints and environment commands
- ROADMAP.md: phases and acceptance
- PROGRESS.md: actual status and verification
- THIRD-PARTY-NOTICES.md: third-party licenses
