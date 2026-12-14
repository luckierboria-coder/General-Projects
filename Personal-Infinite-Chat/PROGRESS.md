# 进度 — 简体中文

## 2026-12-14 — M0.0 工程环境与第一步实现

- 建立 Windows 桌面工程：Electron 45.7.0、electron-vite 6.0.0、React 19.3.1、TypeScript 7.0.2、better-sqlite3 13.2.0。
- 固定 Node.js 24.23.0；生成并提交 package-lock.json；本地 setup 使用 SIWC 固定 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a + npm ci。
- 建立 Windows GitHub Actions：类型检查、数据库测试、桌面构建、原生 SQLite 模块重建、Windows unpacked 打包。
- 首轮完整成功记录：[CI Run 49248489178](https://github.com/luckierboria-coder/General-Projects/actions/runs/49248489178)，commit 68682dfa754af2edc12a50169ad0b8c9d7e3eac5。Windows runner 上 npm ci、typecheck、tests、electron-vite build、electron-rebuild 和 electron-builder 均通过；生成 178,703,651-byte unpacked artifact。
- SQLite schema v1 已实现：local_profiles、provider_accounts、conversations、messages、conversation_summaries、memory_items、memory_sources、settings、FTS5 messages_fts；消息序号事务化；账号表不保存 OAuth/API secret。
- 桌面壳、preload typed IPC 和初始 UI 已建立；启动时创建默认本地档案。
- 后续加固：appendMessage 改用 immediate transaction；迁移测试改为真实文件关闭/重开验证；setup 改为 npm ci。上述追加变更已提交，等待新一轮 CI。
- 尚未完成：真实 SIWC OAuth、Windows safeStorage 凭证加密、模型列表、实际流式请求、可用聊天 UI、上下文压缩、长期记忆检索。未进行真实账号授权或用户端验收。
- 活动分支：feature/pic-m0-foundation。当前阶段是 M0.0；CI 构建成功不等于 OAuth/聊天功能完成。

下一步：验证追加变更 CI；随后实现 M0.1 的 Windows CredentialEncryption（Electron safeStorage/DPAPI）和 SIWC 账号连接流程，先做凭证不落业务数据库的测试，再进行用户主动授权的真实账号测试。

---

# Progress — English

## 2026-12-14 — M0.0 development environment and first implementation

- Established the Windows desktop toolchain: Electron 45.7.0, electron-vite 6.0.0, React 19.3.1, TypeScript 7.0.2 and better-sqlite3 13.2.0.
- Pinned Node.js 24.23.0; generated and committed package-lock.json; local setup uses SIWC pinned commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a plus npm ci.
- Added Windows GitHub Actions for type checking, database tests, desktop build, native SQLite rebuild and Windows unpacked packaging.
- First full successful run: [CI Run 49248489178](https://github.com/luckierboria-coder/General-Projects/actions/runs/49248489178), commit 68682dfa754af2edc12a50169ad0b8c9d7e3eac5. npm ci, typecheck, tests, electron-vite build, electron-rebuild and electron-builder all passed on the Windows runner; produced a 178,703,651-byte unpacked artifact.
- Implemented SQLite schema v1: local_profiles, provider_accounts, conversations, messages, conversation_summaries, memory_items, memory_sources, settings and FTS5 messages_fts. Message sequencing is transactional; the account table stores no OAuth/API secrets.
- Added the desktop shell, typed preload IPC and initial UI; startup creates a default local profile.
- Follow-up hardening: appendMessage now uses an immediate transaction; migration tests reopen a real database file; setup now uses npm ci. These follow-up changes are committed and await the next CI run.
- Not yet implemented: live SIWC OAuth, Windows safeStorage credential encryption, model listing, real streamed requests, usable chat UI, context compaction or long-term memory retrieval. No real account authorization or user-machine acceptance has occurred.
- Active branch: feature/pic-m0-foundation. Current phase is M0.0; a successful CI build does not mean OAuth/chat features are complete.

Next: validate the follow-up changes in CI; then implement M0.1 Windows CredentialEncryption (Electron safeStorage/DPAPI) and SIWC account connection. First test that credentials never enter the business database, then perform a user-authorized live-account test.
