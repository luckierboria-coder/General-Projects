# Personal Infinite Chat (PIC) — 简体中文

本地优先的 AI 聊天客户端。目标是无限延续对话、永久保存完整历史、检索长期记忆；不承诺无限模型调用。每位使用者拥有独立本地数据和自己的模型授权；单个用户可同时开启多个互相隔离的聊天。

## 当前状态

M0.0 桌面基础框架与 SQLite 数据层已实现，并通过 Windows GitHub Actions 完整验收：[CI Run 49250401916](https://github.com/luckierboria-coder/General-Projects/actions/runs/49250401916)，commit 25181204c5b0e31d843db31bb947694b31fefc7a。npm ci、TypeScript 类型检查、数据库回归测试、Electron 构建、原生 SQLite 模块重建、Windows unpacked 打包均通过。已生成 178,703,891-byte Windows artifact。

PIC 通过官方 SIWC 使用用户本人的 ChatGPT Plus 订阅。现有聊天支持流式回复、停止、重试、归档、搜索和本机恢复。真实账号验收见下方。

2026-12-15，M3 Windows 安装与本机恢复已通过 Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751)：类型检查、29 项离线测试、Electron 构建、打包运行冒烟、NSIS 安装器构建、安装/重装/卸载验证全部成功。产物：unpacked 189,015,222 bytes；installer 139,529,668 bytes。安装包未签名；用户机器跨版本升级、真实账号和最终验收仍待完成。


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
4. 授权一个临时工作目录，在聊天中选择它，再走一遍提议、执行和结果确认。

如果点击 **Continue with ChatGPT** 后没看到浏览器，先勾选登录同意说明。若连接设置显示「复制官方授权链接」，请复制并粘贴到**运行 PIC 的同一台电脑**上的浏览器地址栏，同时让 PIC 保持等待登录。若错误提示无法获取或验证登录配置，先确认该电脑可访问 `https://auth.openai.com`，然后重试。

## Local Agent

在聊天中选择已授权的项目目录，使用「提议本机操作」。查看提议并逐次确认写入、进程或 PowerShell。结果默认留在本机聊天中，可以在审阅后提交给当前对话。参见 [Local Agent 指南](LOCAL-AGENT.md)。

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

Windows 聊天、摘要、记忆和凭证保存在 `%LOCALAPPDATA%\Personal Infinite Chat\device-data`。升级从旧数据目录迁移前会询问，原文件会保留。旧版其他通道的聊天保留本地可读，不能继续生成。不同设备分别完成官方授权，不自动同步。

## 技术栈

Electron 45、electron-vite 6、React 19、TypeScript 7、better-sqlite3 13、SQLite FTS5、官方 SIWC DevKit。A（Windows 桌面端）先行；B（网站/跨设备）以后复用核心服务和数据模型。模型能力按各用户实际授权返回的模型目录发现，不硬编码网页端模型能力。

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

PIC uses the user’s own ChatGPT Plus subscription through official SIWC authorization. Chats support streaming, cancellation, retry, archive, search and local recovery. See the live-account checks below.

On 2026-12-15, M3 Windows installation and local recovery passed Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751): type checking, 29 offline tests, Electron build, packaged runtime smoke test, NSIS installer build and install/reinstall/uninstall validation all succeeded. Artifacts: unpacked 189,015,222 bytes; installer 139,529,668 bytes. The installer is unsigned; cross-version upgrades on user machines, live-account testing and final user acceptance remain pending.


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
4. Authorize a disposable workspace, select it in chat, and exercise proposal, execution and result review.

If **Continue with ChatGPT** does not open the browser, tick the consent checkbox first. If Connections shows **Copy official sign-in link**, paste it into a browser on the **same PC as PIC** while PIC is waiting. If the app reports that it cannot obtain or verify sign-in configuration, check that the PC can reach `https://auth.openai.com`, then retry.

## Local Agent

In chat, select an authorized project folder and use Propose local action. Review the action and approve each write, process launch or PowerShell call separately. Results stay in local chat unless sent to the current conversation after review. See the [Local Agent guide](LOCAL-AGENT.md).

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

Windows keeps chats, summaries, memories and credentials under `%LOCALAPPDATA%\Personal Infinite Chat\device-data`. Migration from an older data directory requires consent and preserves the originals. Legacy chats from other channels remain locally readable, with generation disabled. Each device authorizes separately and device data does not automatically sync.

## Stack

Electron 45, electron-vite 6, React 19, TypeScript 7, better-sqlite3 13, SQLite FTS5 and the official SIWC DevKit. A (Windows desktop) comes first; B (website/cross-device) will later reuse core services and data models. Discover models from each user's actual authorized model catalog; do not hard-code web ChatGPT capabilities.

## Licensing and SIWC

First-party code is covered by the repository MIT license. The OpenAI Sign in with ChatGPT DevKit is pinned to commit 0a36fefeb913055c8c7a1a29b63d82b96b2e841a and is under an upstream Noncommercial license; the current integration path is for noncommercial development and distribution only. See THIRD-PARTY-NOTICES.md. Do not relabel DevKit code as MIT. Obtain permission or replace the component before commercial use.

## Documentation

- AGENTS.md: agent constraints and environment commands
- ROADMAP.md: phases and acceptance
- PROGRESS.md: actual status and verification
- CLOUD-WORK-HANDOFF.md: cross-Agent / Codex Cloud handoff
- THIRD-PARTY-NOTICES.md: third-party licenses


## Codex App Server 进阶本机 Agent（实验中）

PIC 正在评估以官方 Codex App Server 作为本机 Agent Runtime，由 Electron 主进程中的 Node.js 管理进程、权限和 JSON-RPC。当前只完成进程/协议适配骨架与 CI 启动探针，尚未接入真实 SIWC token、模型推理或 PIC 聊天 UI。当前文本提议式 Local Agent 仍是现行功能。接手与技术边界见 [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md)。

## Codex App Server advanced local Agent (experimental)

PIC is evaluating the official Codex App Server as its local Agent Runtime, managed by Node.js in the Electron main process. Only the process/protocol adapter and CI startup probe exist so far; SIWC token injection, model inference and PIC chat UI integration are not complete. The existing text-proposal Local Agent remains the current feature. See [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md) for handoff and constraints.


### M0.1 Codex App Server integration status

The initial Node.js process manager and JSON-RPC adapter are in draft [PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8), stacked on PR #7. Windows CI [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062) passed 47 offline tests, the pinned Codex App Server 0.177.4 SHA-256 check and real-binary JSON-RPC initialization, desktop build, packaged smoke, installer and install/reinstall/uninstall. The SIWC token bridge and production chat/UI integration are not implemented yet; see [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md).
