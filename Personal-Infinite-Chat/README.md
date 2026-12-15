# Personal Infinite Chat (PIC) — 简体中文

本地优先的 AI 聊天客户端。目标是无限延续对话、永久保存完整历史、检索长期记忆；不承诺无限模型调用。每位使用者拥有独立本地数据和自己的模型授权；单个用户可同时开启多个互相隔离的聊天。

## 当前状态

M0.0 桌面基础框架与 SQLite 数据层已实现，并通过 Windows GitHub Actions 完整验收：[CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916)，commit 25181204c5b0e31d843db31bb947694b31fefc7a。npm ci、TypeScript 类型检查、数据库回归测试、Electron 构建、原生 SQLite 模块重建、Windows unpacked 打包均通过。已生成 178,703,891-byte Windows artifact。

M0.1a 已通过 Windows CI：官方 SIWC 登录连接实验、Windows DPAPI 凭证保护、模型目录、固定消息流式诊断、离线回归测试及打包后启动/IPC/DPAPI 冒烟测试全部通过（[CI Run 49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947)）。真实 Plus 账号授权仍待用户实测。M0.1b 已通过 Windows CI：独立 OpenAI API Key DPAPI 加密档案、Models API 验证、模型发现、Responses 流式诊断、离线测试及打包冒烟全部通过（[CI Run 49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953)）。真实 API Key 和 Plus 账号仍需用户实测。M0.2a 已实现持久化聊天列表、账号选择、新建、打开、重命名、归档、历史搜索和中断状态恢复，并通过 [Windows CI 49261212047](https://github.com/luckierboria-coder/General-Projects/actions/runs/49261212047)。M0.2b 增加模型选择、流式聊天、停止和重试。M0.2c 增加并发设置、归档和回收站、JSON 备份及完整性检查。真实账号验收见下方。

2026-12-15，M3 Windows 安装与本机恢复已通过 Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751)：类型检查、29 项离线测试、Electron 构建、打包运行冒烟、NSIS 安装器构建、安装/重装/卸载验证全部成功。产物：unpacked 189,015,222 bytes；installer 139,529,668 bytes。安装包未签名；用户机器跨版本升级、真实账号和最终验收仍待完成。

Local Agent 本机执行基础层已在独立来源分支实现并通过来源分支 Windows CI [49449693291](https://github.com/luckierboria-coder/General-Projects/actions/runs/49449693291)，但 PR [#1](https://github.com/luckierboria-coder/General-Projects/pull/1) 与当前聊天引擎分支存在文件冲突，尚未合入；模型自动工具调用闭环尚未完成。

## 长对话

PIC 在本机计算 Token 预算，保留近期完整轮次，并按相关性取回较早的消息。达到预算阈值后在本机提取带来源序号的摘要，完整原文继续可搜索。界面显示最近一次请求的预算与摘要版本。摘要提取不发起额外模型调用。

已知模型使用对应 BPE 编码和已知窗口。未知模型按 8,192 Token 窗口、预留 2,048 Token 和保守估算；与实际服务端计算仍可能有差异。为控制发往服务商的数据量，PIC 的单次输入预算最高 64,000 Token。

## 长期记忆

在聊天工具栏打开「记忆」。可从已完成消息保存带来源的记忆，设置分类和重要性，按相关度与日期搜索，编辑或删除记忆。编辑会建立新版本。历史版本保留供查看，后续聊天仅使用有效版本。

开启本机提取后，可以用「记住：」「偏好：」「项目：」「决定：」「待办：」「参数：」标记消息内容。跨聊天共享默认关闭。启用共享后可选择同设备、同账号范围或项目范围，并设置参与上下文的类别。检索结合 SQLite 全文、轻量双语概念匹配和字词相似度，支持部分同义表达。跨领域语义覆盖受本地词表限制。

## 聊天数据管理

聊天归档后仍能通过搜索查看。移到回收站后从普通搜索隐藏，可恢复到归档。设置中可备份原始聊天记录及进行完整性检查。每个 JSON 文件上限 128 MiB，含聊天明文。导入将聊天恢复为独立的归档副本，保留回收站状态，移除账号绑定且不覆盖已有聊天。

## 安装、升级与本机恢复

在 Windows 上下载 CI 的 `personal-infinite-chat-windows-installer`，解压后运行其中的 Setup.exe。可从 Windows 设置卸载。安装和重装均沿用该 Windows 用户的应用数据目录；应用和凭证由各设备分别保存。安装包尚未签名。

设置中的「备份本机数据库」保存聊天、摘要、记忆、聊天设置和账号元数据。备份含明文数据库，凭证文件另存于本机。选择同一安装实例创建的备份并重启 PIC 可恢复数据库。恢复前的数据库保留在应用数据目录的 `pic-before-recovery-*` 文件夹。

## 真实账号验收

1. 从进度文档的 Windows CI 下载并运行安装包，启动 PIC。
2. 在 Connections 里走官方 ChatGPT 授权，用已授权账号新建聊天并加载模型。选择实际列出的模型，发送短消息，确认实时输出。再发送一条，点停止，确认部分回复保留，并重试。退出重开应用后确认记录仍可读取。
3. 如需验证同一 ChatGPT 账号的多设备使用，在第二台自有 Windows 设备重复安装与官方授权。在两台设备分别生成短回复，然后搜索另一台设备上的测试消息，确认找不到。授权各自在本机加密保存。每台设备的聊天、摘要和记忆各自保存。同一 ChatGPT 账号只用于模型授权，不会合并或自动同步设备数据。
4. 在 Connections 添加自己的 API Key，另建 API 聊天并加载模型。阅读计费确认后再发送短消息，验证输出、取消和重试。该请求按所选模型向 API 组织计费。

## Local Agent（集成中）

PIC 将通过本机主进程提供受控工具：用户显式授权工作目录；模型可读取授权目录中的文件；写文件、启动程序和 PowerShell 每次都弹出确认。直接进程不使用 shell 拼接命令，但子进程没有 OS 级沙箱，可能访问工作区外资源。凭证文件和 `.git` 不通过读取工具暴露给模型。

当前实现位于 [PR #1](https://github.com/luckierboria-coder/General-Projects/pull/1) 来源分支，尚未合入当前交付分支。模型 tool-call 自动循环和工具结果回灌尚未实现。详细工具规格见 PR #1 中的 `Personal-Infinite-Chat/LOCAL-AGENT.md`；集成状态和交接步骤见 `CLOUD-WORK-HANDOFF.md`。

## 开发环境（Windows）

PIC 复用用户已有的通用 Codex Cloud 环境，不创建 PIC 专用环境；项目依赖由本目录的锁文件、setup 脚本和 CI 管理。

- Git
- Node.js 24.23.0（见 .nvmrc）
- npm 11
- 首次安装：在本目录执行 npm run setup。该命令会检出固定版本的 SIWC DevKit、按 package-lock 执行 npm ci，并为 Electron 重建 better-sqlite3。
- 开发运行：npm run dev
- 类型检查：npm run typecheck
- 数据库测试：npm test
- 构建：npm run build
- Windows unpacked 打包：npm run package:win

SQLite 数据库位于 Electron userData 目录的 pic.sqlite。当前 schema v2 包含本地用户档案、Provider 账号元数据、独立会话与消息、摘要、记忆来源、设置和 FTS5 全文索引。OAuth/API 凭证不写入此业务数据库。SIWC 凭证由官方 DevKit 的 Windows DPAPI 存储保护；API Key 保存在独立 DPAPI 加密文件，SQLite 只保存档案元数据。连接诊断输出独立于持久化聊天记录。

## 技术栈

Electron 45、electron-vite 6、React 19、TypeScript 7、better-sqlite3 13、SQLite FTS5、OpenAI 官方 JavaScript SDK 7.74.0。A（Windows 桌面端）先行；B（网站/跨设备）以后复用核心服务和数据模型。模型能力按各用户实际授权返回的模型目录发现，不硬编码网页端模型能力。

## 许可与 SIWC

本项目自有代码适用仓库 MIT 许可。OpenAI Sign in with ChatGPT DevKit 固定在 commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a，其上游许可为 Noncommercial；当前集成路线仅适用于非商业开发和分发。完整边界见 THIRD-PARTY-NOTICES.md。不得将 DevKit 代码重新标注为 MIT。商业用途前必须取得许可或替换组件。

## 文档

- AGENTS.md：Agent 开发约束与环境命令
- ROADMAP.md：阶段目标及验收
- PROGRESS.md：当前真实进度与验证记录
- CLOUD-WORK-HANDOFF.md：跨 Agent / Codex Cloud 接手提示
- THIRD-PARTY-NOTICES.md：第三方许可

---

# Personal Infinite Chat (PIC) — English

A local-first AI chat client for indefinitely continued conversations, permanent full-history storage and searchable long-term memory. It does not promise unlimited model requests. Each user owns separate local data and model authorization; one user can run multiple isolated conversations concurrently.

## Current status

The M0.0 desktop shell and SQLite data layer are implemented and passed the complete Windows GitHub Actions pipeline: [CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916), commit 25181204c5b0e31d843db31bb947694b31fefc7a. npm ci, TypeScript type checking, database regression tests, Electron build, native SQLite rebuild and Windows unpacked packaging all passed. A 178,703,891-byte Windows artifact was generated.

M0.1a passed Windows CI: official SIWC sign-in lab, Windows DPAPI credential protection, model discovery, fixed-prompt streaming diagnostic, offline regression tests and packaged startup/IPC/DPAPI smoke tests ([CI Run 49253178947](https://github.com/luckierboria-coder/General-Projects/actions/runs/49253178947)). A real Plus account still needs user testing. M0.1b passed Windows CI: separate DPAPI-encrypted OpenAI API-key profiles, Models API verification, model discovery, Responses streaming diagnostics, offline tests and packaged smoke checks all passed ([CI Run 49258139953](https://github.com/luckierboria-coder/General-Projects/actions/runs/49258139953)). Live API-key and Plus-account tests remain user tasks. M0.2a implements the persistent chat list, account selection, create/open/rename/archive, history search and interrupted-state recovery. It passed [Windows CI 49261212047](https://github.com/luckierboria-coder/General-Projects/actions/runs/49261212047). M0.2b adds model selection, streamed chat, cancellation and retry. M0.2c adds concurrency settings, archive and trash, JSON backup and integrity checks. See the live-account checks below.

On 2026-12-15, M3 Windows installation and local recovery passed Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751): type checking, 29 offline tests, Electron build, packaged runtime smoke test, NSIS installer build and install/reinstall/uninstall validation all succeeded. Artifacts: unpacked 189,015,222 bytes; installer 139,529,668 bytes. The installer is unsigned; cross-version upgrades on user machines, live-account testing and final user acceptance remain pending.

The Local Agent execution foundation has been implemented on a separate source branch and passed its source-branch Windows CI [49449693291](https://github.com/luckierboria-coder/General-Projects/actions/runs/49449693291), but PR [#1](https://github.com/luckierboria-coder/General-Projects/pull/1) conflicts with the current chat-engine branch and has not been integrated. The model-driven tool-calling loop is not complete.

## Long conversations

PIC computes a token budget locally, keeps recent complete turns and retrieves relevant older messages. When the budget threshold is reached, PIC creates an extractive local summary with source sequence numbers. The full text stays searchable. The interface shows the last request’s budget and summary revision. Summary extraction makes no additional model calls.

Known models use their BPE encoding and documented windows. Unrecognized models use an 8,192-token window, a 2,048-token output reserve and a conservative estimate that can differ from server counts. PIC limits single-request input budgets to 64,000 tokens to bound how much history is sent.

## Long-term memory

Open Memory in the chat toolbar. Save memories with sources from completed messages, choose a category and importance, search by relevance and date, then edit or delete saved entries. Editing creates a new version. Older versions remain visible while future requests use the active version.

Enable local extraction to use markers such as “Remember:”, “Preference:”, “Project:”, “Decision:”, “Todo:” or “Parameter:”. Cross-chat sharing defaults to off. When enabled, choose an account or project scope on the same device and select which categories may enter context. Retrieval combines SQLite full-text search, lightweight bilingual concept matching and lexical similarity. The local vocabulary limits semantic coverage across domains.

## Chat data management

Archived chats remain searchable. Trash hides chats from normal search and supports restoring them to the archive. Settings provides chat history backup and database integrity checks. Each JSON file is limited to 128 MiB and contains plaintext chat records. Imports restore detached copies into the archive, preserve trash status, and leave existing chats intact.

## Installation, upgrades and device recovery

On Windows, download the `personal-infinite-chat-windows-installer` CI artifact, extract it and run the Setup.exe inside it. Uninstall it from Windows Settings. Installation and reinstallation reuse that Windows user's application-data directory. Each device keeps its own app data and credentials. The installer is unsigned.

Back up this device in Settings to save chats, summaries, memories, chat settings and account metadata. The backup is a plaintext database. Credential files remain separate on the device. To restore, select a backup from the same installation and restart PIC. The previous database is retained in a `pic-before-recovery-*` folder under the application-data directory.

## Live-account acceptance

1. Download the Windows installer linked from the progress document, install it and start PIC.
2. Complete the official ChatGPT authorization in Connections. Create a chat using the authorized account and load models. Pick a listed model and send a short prompt. Verify the live stream, then send another prompt, stop the stream, confirm the partial response remains, and retry. Restart and reopen the chat to verify the saved history.
3. To verify the same ChatGPT account across devices, install and complete the official authorization on a second Windows device you own. Generate a short reply on each device, then search for the other device’s test message and verify it is absent. Each device encrypts its authorization locally and retains its own chats, summaries and memories. The shared ChatGPT identity authorizes model requests without merging or automatically syncing device data.
4. Add your own API key in Connections, then create a separate API chat and load models. Read and approve the billing confirmation before sending a short prompt. Test streaming, cancellation and retry. The API organization is billed at the selected model's rates.

## Local Agent (integration pending)

PIC's local main process will expose controlled tools: users explicitly authorize workspace roots; the model can read files within authorized workspaces; every file write, process launch and PowerShell run requires a confirmation dialog. Direct processes do not use shell command concatenation, but child processes are not OS-sandboxed and may access resources outside the workspace. Credential-like files and `.git` paths are not exposed through read tools.

The current implementation is on the source branch for [PR #1](https://github.com/luckierboria-coder/General-Projects/pull/1) and has not been integrated into the current delivery branch. The automatic model tool-call loop and tool-result handoff are not implemented. See `Personal-Infinite-Chat/LOCAL-AGENT.md` in PR #1 for the detailed tool specification and `CLOUD-WORK-HANDOFF.md` for integration status and handoff steps.

## Development environment (Windows)

PIC reuses the user's existing general-purpose Codex Cloud environment; it does not create a PIC-only environment. Project dependencies are managed by this directory's lockfile, setup script and CI.

- Git
- Node.js 24.23.0 (see .nvmrc)
- npm 11
- First-time setup: run npm run setup in this directory. It checks out the pinned SIWC DevKit, runs npm ci from package-lock and rebuilds better-sqlite3 for Electron.
- Development: npm run dev
- Type check: npm run typecheck
- Database tests: npm test
- Build: npm run build
- Windows unpacked package: npm run package:win

The SQLite database is pic.sqlite in Electron's userData directory. Schema v2 contains local profiles, Provider account metadata, isolated conversations and messages, summaries, memory provenance, settings and an FTS5 full-text index. OAuth/API credentials are not stored in this business database. SIWC credentials use the official DevKit's Windows DPAPI-backed store; API keys live in a separate DPAPI-encrypted file while SQLite stores metadata only. Connection diagnostic output is kept separate from persistent chat history.

## Stack

Electron 45, electron-vite 6, React 19, TypeScript 7, better-sqlite3 13, SQLite FTS5 and the official OpenAI JavaScript SDK 7.74.0. A (Windows desktop) comes first; B (website/cross-device) will later reuse core services and data models. Discover models from each user's actual authorized model catalog; do not hard-code web ChatGPT capabilities.

## Licensing and SIWC

First-party code is covered by the repository MIT license. The OpenAI Sign in with ChatGPT DevKit is pinned to commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a and is under an upstream Noncommercial license; the current integration path is for noncommercial development and distribution only. See THIRD-PARTY-NOTICES.md. Do not relabel DevKit code as MIT. Obtain permission or replace the component before commercial use.

## Documentation

- AGENTS.md: agent constraints and environment commands
- ROADMAP.md: phases and acceptance
- PROGRESS.md: actual status and verification
- CLOUD-WORK-HANDOFF.md: cross-Agent / Codex Cloud handoff
- THIRD-PARTY-NOTICES.md: third-party licenses
