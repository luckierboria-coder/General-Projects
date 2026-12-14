# 进度 — 简体中文

## 2026-12-14 — M0.0 完成（Windows CI 验证）

- 建立 Windows 桌面工程：Electron 45.7.0、electron-vite 6.0.0、React 19.3.1、TypeScript 7.0.2、better-sqlite3 13.2.0。
- 固定 Node.js 24.23.0；生成并提交 package-lock.json；本地 setup 使用 SIWC 固定 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a + npm ci。
- 建立 Windows GitHub Actions：依赖安装、类型检查、数据库测试、桌面构建、原生 SQLite 模块重建、Windows unpacked 打包。
- 最新完整成功记录：[CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916)，验证 commit 25181204c5b0e31d843db31bb947694b31fefc7a。所有步骤通过；Windows artifact 178,703,891 bytes。
- CI 期间修复了 default UUID 参数类型问题；数据库回归测试验证文件数据库关闭/重开后迁移保持幂等。
- npm 11 安装脚本策略已显式配置：只允许 better-sqlite3 13.2.0 的原生构建脚本；明确拒绝当前不需要的 electron-winstaller 5.4.0 安装脚本，并启用 strict-allow-scripts。
- SQLite schema v1：local_profiles、provider_accounts、conversations、messages、conversation_summaries、memory_items、memory_sources、settings、FTS5 messages_fts；消息序号使用 immediate transaction；账号表不保存 OAuth/API secret。
- 桌面壳、preload typed IPC 和初始 UI 已建立；启动时创建默认本地档案。
- 未完成：真实 SIWC OAuth、Windows safeStorage 凭证加密、模型列表、真实流式请求、完整聊天 UI、上下文压缩、长期记忆检索。尚未在用户机器实测或完成用户验收。
- 活动分支：feature/pic-m0-foundation。M0.0 的工程环境和代码构建验收通过，不代表聊天功能已经完成。

下一步：进入 M0.1，实现 Windows CredentialEncryption（Electron safeStorage/DPAPI）、SIWC 账号连接/断开和账号档案管理；先完成凭证不落业务数据库的自动化测试，再进行用户主动授权的真实账号测试。

---

# Progress — English

## 2026-12-14 — M0.0 complete (Windows CI verified)

- Established the Windows desktop toolchain: Electron 45.7.0, electron-vite 6.0.0, React 19.3.1, TypeScript 7.0.2 and better-sqlite3 13.2.0.
- Pinned Node.js 24.23.0; generated and committed package-lock.json; local setup uses SIWC pinned commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a plus npm ci.
- Added Windows GitHub Actions for dependency installation, type checking, database tests, desktop build, native SQLite rebuild and Windows unpacked packaging.
- Latest complete successful run: [CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916), validation commit 25181204c5b0e31d843db31bb947694b31fefc7a. All steps passed; Windows artifact size: 178,703,891 bytes.
- Fixed a TypeScript UUID-default parameter typing issue during CI; database regression tests now verify migration idempotence after closing and reopening a file-backed database.
- Explicit npm 11 install-script policy: allow only the better-sqlite3 13.2.0 native build script; explicitly deny the currently unnecessary electron-winstaller 5.4.0 install script; enable strict-allow-scripts.
- SQLite schema v1: local_profiles, provider_accounts, conversations, messages, conversation_summaries, memory_items, memory_sources, settings and FTS5 messages_fts. Message sequence allocation uses an immediate transaction; the account table stores no OAuth/API secrets.
- Added the desktop shell, typed preload IPC and initial UI; startup creates a default local profile.
- Not implemented: live SIWC OAuth, Windows safeStorage credential encryption, model listing, real streamed requests, full chat UI, context compaction or long-term memory retrieval. No user-machine runtime test or user acceptance yet.
- Active branch: feature/pic-m0-foundation. M0.0 environment and build acceptance passed; this does not mean chat features are complete.

Next: begin M0.1 with Windows CredentialEncryption (Electron safeStorage/DPAPI), SIWC account connect/disconnect and account profile management. First add automated tests proving credentials never enter the business database, then run a user-authorized live-account test.
