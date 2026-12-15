# 进度 — 简体中文

## 2026-12-14 — M0.1b API Key 通道（Windows CI 全部通过）

- 新增 OpenAI 官方 JavaScript SDK 7.74.0 的直接依赖，使用官方 Models API 验证 API Key 和发现模型，使用 Responses API SSE 流式测试。
- 新增独立 API Key Vault：密钥经 Windows safeStorage/DPAPI 加密，独立文件原子写入；SQLite 只存 provider_accounts 元数据及末四位。renderer 仅在密码输入框中短暂接收密钥，发送 IPC 后立即清空；不使用 localStorage、不写日志。
- 支持多个 API Key 档案、添加前验证、选择、删除、模型发现、明确点击后执行有计费的测试请求、取消请求和账单用量入口。
- API Key 归属 OpenAI API 组织，API 用量与 ChatGPT Plus 订阅独立计费；添加密钥时只请求模型目录，不发起生成请求。
- 新增 vault 加密静态测试、坏文件/重复密钥/无效密钥测试、API 认证失败不落盘、SQLite 元数据不含密钥、模型目录隔离和流式响应测试。
- CI：[49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953) 全部通过：依赖安装、类型检查、15 项离线回归测试、Electron 构建、better-sqlite3 原生模块重建、Windows 打包及打包后 DPAPI/IPC/数据库启动冒烟测试。Windows artifact 178,715,267 bytes，SHA-256 d8cfc4831213d7f7d352cdbd5ee9e28dc490934d3da56186aa831a80e1414a91。
- CI 过程中修复 Node 24 strip-only 对 parameter properties 的限制，以及测试运行时 .js/.ts 源码模块解析差异；最终 CI 在 commit 2fc8981f53a552ecb6202b1243a65fa2a47425ec 通过。
- 尚未完成：真实 API Key 端到端验证；SIWC Plus 真实登录；完整多聊天 UI、持久化消息、上下文压缩和记忆检索。

## 2026-12-14 — M0.1a 账号连接实验版（Windows CI 通过）

新增官方 SIWC DevKit 主进程适配、Windows DPAPI 加密、手动登录/续授权/选择/断开、按选定账号加载模型、固定测试消息的流式请求及取消、窄化 IPC、隐私告知和用量管理。并发切换锁定，切换后清空模型目录；测试请求不保存聊天记录，不自动调用，不访问网页历史。新增离线账号服务测试及 Windows 打包启动/DPAPI/IPC 冒烟测试。M0.1a 的真实 OAuth、流式响应仍需用户本人授权实测；独立 API Key 通道已进入 M0.1b。CI：[49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947) 全部步骤成功，生成 Windows artifact 178,710,070 bytes。

显式 CommonJS sandbox preload、取消时序与账号标识修订见 e92a8096a2d791919d70c6bee388badd59797a7b。M0.1a 代码编译、离线测试、打包和无网络启动冒烟均通过；未完成真实 Plus 账号授权及模型调用验收。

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

## 2026-12-14 — M0.1b API-key channel (Windows CI passed)

- Added OpenAI's official JavaScript SDK 7.74.0 as a direct dependency. The official Models API verifies API keys and discovers models; the Responses API provides SSE streaming diagnostics.
- Added a separate API Key Vault. Keys are encrypted with Windows safeStorage/DPAPI and written atomically to a separate file. SQLite stores only provider-account metadata and the final four characters. The renderer receives a key transiently in a password field, clears it immediately after IPC submission, and never uses localStorage or logs.
- Supports multiple API-key profiles, verification before saving, selection, deletion, model discovery, an explicitly initiated billable test request, cancellation and a billing/usage entry point.
- API-key usage belongs to the OpenAI API organization and is billed separately from ChatGPT Plus. Adding a key only requests the model catalog; it does not generate output.
- Added static vault-encryption tests, malformed-file/duplicate/invalid-key tests, no-persistence on failed authentication, SQLite metadata secret-exclusion, model-catalog isolation and streaming tests.
- CI [49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953) passed all steps: dependency installation, type checking, 15 offline regression tests, Electron build, better-sqlite3 native rebuild, Windows packaging and packaged DPAPI/IPC/database startup smoke test. Windows artifact: 178,715,267 bytes; SHA-256 d8cfc4831213d7f7d352cdbd5ee9e28dc490934d3da56186aa831a80e1414a91.
- CI fixes included Node 24 strip-only parameter-property restrictions and .js/.ts source-module resolution differences in tests. Final CI passed on commit 2fc8981f53a552ecb6202b1243a65fa2a47425ec.
- Still pending: live API-key end-to-end validation; real SIWC Plus sign-in; full multi-chat UI, persistent messages, context compaction and memory retrieval.

## 2026-12-14 — M0.1a account connection lab (Windows CI passed)

Added the official SIWC DevKit main-process adapter, Windows DPAPI encryption, manual sign-in/reconsent/selection/disconnect, account-specific model discovery, a fixed-prompt streamed diagnostic and cancellation, narrow IPC, privacy notice and usage management. Account switching is locked during requests and invalidates the model catalog. Diagnostics are not saved as chat history; no automatic inference or web-history access. Added offline account-service tests and a packaged Windows startup/DPAPI/IPC smoke test. Live OAuth and streaming still require user-authorized testing; the separate API-key channel is now in M0.1b. CI [49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947) passed all steps and produced a 178,710,070-byte Windows artifact.

The explicit CommonJS sandbox preload, cancellation timing and account identity fixes are recorded in e92a8096a2d791919d70c6bee388badd59797a7b. M0.1a passed compilation, offline tests, packaging and no-network startup smoke checks; live Plus authorization and inference remain unverified.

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


## 2026-12-15 — Local Agent 第一阶段接入（Windows CI 待验证）

- 新增 LOCAL-AGENT.md，冻结本机工具层、Provider/Orchestrator/Local Agent 边界、工具清单、逐次授权规则及未实现项。
- 新增 LocalAgentService：工作区按 local profile 存储；用户通过 Electron 原生目录选择器授权，默认无工作区。
- 新增五个工具 Schema：pic_list_directory、pic_read_file、pic_write_file、pic_execute_process、pic_execute_powershell。
- 文件路径限制在授权工作区；拒绝路径穿越、敏感凭证路径、.git、二进制读取及超限文件。文本读写上限 1 MiB。
- 文件写入、直接进程和 PowerShell 均由主进程弹出逐次确认；直接进程使用 spawn(shell:false) 与 argv 数组。PowerShell 明确视为任意代码执行。
- 进程输出限制 256 KiB、超时最长 5 分钟，支持取消。子进程没有 OS 级沙箱，可能访问工作区外资源；确认框和文档已明确披露。
- 新增类型化 IPC、设置界面、profile-scoped 工作区持久化及 Local Agent 自动化测试。
- Provider 限制：固定 SIWC DevKit 未暴露 Responses API tools 参数，未修改 vendor；Plus 模型自动工具调用保持禁用。API Key Responses API tool-calling 闭环待 M0.2b。
- 当前状态：源码已提交前准备；Windows GitHub Actions 尚待本次提交触发及验证。不得将工具注册等同于模型工具调用已完成。

## 2026-12-15 — Local Agent first-stage integration (Windows CI pending)

- Added LOCAL-AGENT.md, freezing the local tool layer, Provider/Orchestrator/Local Agent boundaries, tool inventory, per-call authorization rules and known gaps.
- Added LocalAgentService. Workspaces are stored per local profile and authorized through Electron's native folder picker; no workspace is authorized by default.
- Added five tool schemas: pic_list_directory, pic_read_file, pic_write_file, pic_execute_process and pic_execute_powershell.
- File paths are restricted to authorized workspaces. Traversal, credential-like paths, .git, binary reads and oversized files are rejected. Text reads/writes are limited to 1 MiB.
- File writes, direct process launches and PowerShell each require a main-process approval prompt. Direct processes use spawn(shell:false) with argv arrays. PowerShell is explicitly treated as arbitrary code execution.
- Process output is capped at 256 KiB, timeout at five minutes, and cancellation is supported. Child processes are not OS-sandboxed and may access resources outside a workspace; the prompt and docs disclose this.
- Added typed IPC, a settings panel, profile-scoped workspace persistence and automated Local Agent tests.
- Provider limitation: the pinned SIWC DevKit does not expose the Responses API tools parameter; vendor code was not modified. Model-driven tool calling remains disabled for Plus. The API-key Responses API tool-calling loop is pending M0.2b.
- Current status: source prepared for commit; Windows GitHub Actions must still run and pass. Tool registration is not equivalent to completed model tool calling.
