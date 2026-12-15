# Codex App Server 本机 Agent 进阶集成 — 简体中文

状态：M0.1 代码与 CI 验收完成；[PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8) 仍为 draft，当前 head `05dff2c76a9f9daf888300218729a8b587c6b4bb`，堆叠在 [PR #7](https://github.com/luckierboria-coder/General-Projects/pull/7) 之上。尚未接入 PIC 正式聊天流程，真实 SIWC 推理与本机 Agent 任务尚未验收。

## 1. 目标与结论

PIC 目前的 Local Agent 使用“模型输出文本提议 → PIC 解析 → 用户确认 → 执行 → 审阅后回传”的过渡闭环。用户反馈它不够像 Codex，无法自然完成连续的文件检查、修改、命令执行和编译任务。

本方向将 OpenAI Codex App Server 作为本机 Agent Runtime，由 PIC 的 Electron 主进程（Node.js）启动并管理它。Node.js 是 Host/Process Manager；实际 Agent 推理循环、工具执行、沙箱和 MCP 客户端由官方 Codex App Server 提供。不是在 Node.js 里重写 Codex，也不是只执行一条 node 命令。

**目标数据流：**

```text
PIC Electron UI
    │ typed IPC
    ▼
PIC Main Process (Node.js)
    ├── SIWC Account / Token Broker
    ├── Codex App Server Process Manager
    ├── PIC conversation ↔ Codex thread mapping
    └── approval/event bridge
             │
             │ stdio JSON-RPC
             ▼
      Codex App Server
        ├── Agent loop
        ├── workspace file tools
        ├── shell / process tools
        ├── sandbox + approvals
        └── local MCP servers
             │
             ▼
        Windows host
```

PIC 继续拥有聊天 UI、SQLite 原始历史、上下文引擎、长期记忆、账号/档案隔离和导出备份。Codex App Server 只替换本机 Agent 执行层；不得让它成为 PIC 聊天数据库的唯一来源。

## 2. 已核实的官方接入方式

官方 SIWC Codex App Server 文档：

- https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- https://github.com/openai/codex

官方流程要求：

1. 应用完成 SIWC OAuth code exchange 后取得 `access_token`。
2. 只把 token 放入 Codex App Server 子进程环境变量 `ACCESS_TOKEN`。
3. 启动 App Server，配置 Responses provider：
   - `model_provider="openai_chatgpt_plan"`
   - `base_url="https://api.openai.com/v1"`
   - `env_key="ACCESS_TOKEN"`
   - `wire_api="responses"`
   - `requires_openai_auth=false`
   - `supports_websockets=false`
4. 通过 stdio 发送 newline-delimited JSON-RPC：`initialize` → `initialized` → `thread/start` → `turn/start`。
5. 接收 `item/agentMessage/delta` 和 `turn/completed` 等通知；仅 `turn.status === "completed"` 才代表成功。
6. Token 续期由 Host 负责：取得新 token 后重启 App Server，重新 initialize，再用原 thread ID 执行 `thread/resume`。

官方说明 `initialize.params.clientInfo.name` 必须与新注册时的 `agent_name_hint` 一致。PIC 当前 SIWC 配置的 `appName` 是 `Personal Infinite Chat`，所以 M0 客户端使用相同名称；后续若改名，必须同时审查 SIWC 注册兼容性。

官方 preview limitations 对此路线的边界：

- App Server 的 stdio 是本机控制通道，后端推理仍通过 HTTP/SSE Responses。
- App Server 在该配置下设置 `store:false`、`stream:true`。
- 不发送 `previous_response_id`；上下文由 Host/App Server 的本地 thread history 管理。
- 本地 shell 和 MCP 工具可用；这是客户端本机工具，不是 hosted Responses 工具。
- Hosted MCP/connectors、Responses `tool_search`、原生 computer use、Code Interpreter、图像生成等不属于该 SIWC App Server 路线的可用工具。
- App Server 本地 thread history 与 `thread/resume` 可在 `store:false` 下使用。
- 使用 Plus 订阅授权不产生额外额度，也不绕过 ChatGPT/Codex/Work 共享使用限制。

## 3. 版本固定与许可证

M0 固定使用 Codex release `rust-v0.177.4`（2026-12-12 稳定版），不使用每日 alpha：

- 上游：openai/codex
- Windows x64 App Server 资产：`codex-app-server-x86_64-pc-windows-msvc.exe.zip`
- SHA-256：`d6f236cfea5b03add5a5e05162b77701f55984503581b743006b7edfbdddfc47`
- 资产大小：98,058,460 bytes
- 许可：Apache-2.0
- CI 仅下载到临时目录进行协议启动测试；当前 PIC 安装包尚未捆绑 Codex 二进制。

若未来选择随 PIC 分发或首次运行下载该二进制，必须继续验证上游 release digest，并将对应 LICENSE/NOTICE 随应用提供。不能把第三方二进制标记为 PIC 自有代码。

## 4. 当前 M0.1 已提交实现

### 4.1 新增模块

`src/main/codex-app-server-process.ts`

- 通过 Node.js `child_process.spawn` 启动独立 App Server 二进制或 `codex app-server` CLI。
- 使用 `shell:false`，通过 stdio 进行 JSON-RPC。
- 设置独立 `CODEX_HOME`。
- 只在子进程环境传递 `ACCESS_TOKEN`；不把 token 放在 argv、日志、renderer IPC 或错误消息中。
- 删除继承的 `OPENAI_API_KEY`、`CODEX_API_KEY`、`OPENAI_BASE_URL`，避免意外切换 Platform API 或其他认证路径。
- 使用固定 ChatGPT plan Responses provider 配置。
- 完成 JSON-RPC request/response、notification、server request、超时、进程退出和关闭管理。
- 提供 `startThread`（默认 `workspace-write` + `on-request`）和 `startTurn` 封装。
- 服务器原始错误消息与 stderr 不直接向 UI 暴露，避免泄露提交内容或凭证。

### 4.2 测试

`tests/codex-app-server.test.ts` 使用假子进程覆盖：
- provider 配置参数。
- Token 仅经 ACCESS_TOKEN 环境变量传递。
- 不继承 API Key 回退凭证。
- CLI 与独立 App Server 可执行文件识别。
- JSON-RPC 初始化、thread/start、turn/start。
- Server approval request 和 Agent delta notification。
- RPC 错误脱敏与超时。

`scripts/codex-app-server-probe.mjs` 用于启动真实固定版本二进制并完成 JSON-RPC initialize；只使用合成无效 token，不发起模型推理。

Windows CI 新增：
1. 下载 Codex App Server 0.177.4。
2. 校验固定 SHA-256。
3. 解压并定位可执行文件。
4. 执行 `npm run codex:probe`。

最新 Windows CI [49486844490](https://github.com/luckierboria-coder/General-Projects/actions/runs/49486844490) 已完整通过：类型检查、离线测试、真实二进制 digest 和 JSON-RPC initialize、Electron 构建、打包冒烟、NSIS 安装包及安装/重装/卸载。此结果只证明进程/协议集成和既有桌面构建通过，不证明真实 OAuth、模型推理或本机工具任务已通过。

## 5. 关键阻塞：PIC 当前 SIWC DevKit 没有公开 Access Token Provider

当前固定 SIWC DevKit commit：

`0a36fefeb913055c8c7a1a29b63d82b96b2e841a`

已检查其公开 API：

- `ChatGPTClient` 提供 sign-in、session、profiles、listModels、streamResponse。
- `streamResponse` 内部会刷新凭证并使用 access token，但只返回文本结果。
- access token 位于 DevKit 内部 `credentialsForRequest` 闭包和加密凭证存储中。
- `ChatGPTClient` 没有公开的安全 token lease / token callback 方法。
- DevKit 的 `StoredCredentials` 等内部类型不是公共 `ChatGPTClient` API 的导出方法。

因此，当前 M0.1 已完成 App Server 进程和协议适配骨架，但**还没有把 PIC 当前 SIWC 连接的 token 交给 App Server**。不能把这一阶段描述成已经实现 Plus + Codex Agent。

### 不允许的捷径

- 不得把 token 输出到 renderer、console、日志、命令行参数或 GitHub Actions。
- 不得把 token 放进 SQLite 聊天表或普通配置文件。
- 不得未经审计直接解析/解密 DevKit 私有存储格式并假装它是稳定 API。
- 不得修改被固定的 `vendor/sign-in-with-chatgpt-devkit` 源码；现有项目规则禁止修改 vendor。
- 不得悄悄改成 API Key、单独的付费 API、另一账号或自动 Codex 登录。
- 不得宣称共享额度豁免。Codex App Server 仍使用 ChatGPT plan 的授权和相应使用限制。

### 下一阶段可选路线（先评估，再决定）

A. 向 SIWC DevKit 增加正式的 main-process-only token lease API（优先研究上游支持或获得维护者认可的扩展点），回调只在可信主进程内运行，并处理刷新、并发、撤销和账号切换。

B. 在 PIC 自有代码中建立独立的官方 SIWC token broker，复用官方公开 OAuth 流程和严格的身份验证/刷新/DPAPI 存储；但需评估重复注册、账号迁移、撤销、令牌轮换与现有 PIC 连接兼容性。不得复制/修改受限 vendor 源码而不审查许可证。

C. 让 Codex App Server 自己单独 OAuth 登录。此方案可能可运行，但会形成与 PIC SIWC 分离的连接和账号状态，不能默认认为它与 PIC 当前选中的账号相同；只有用户明确批准这种双连接 UX 后才能作为备选。

必须先写清方案成本与风险，再进入真实 token 集成。

## 6. 后续执行顺序

### M0.2 — Secure Token Broker

- 解决上述 token bridge，不能暴露 token。
- 验证 access token 到期时间、刷新和轮换。
- 账号切换、断开授权时停止旧 App Server。
- App Server 进程必须绑定 `local_profile_id + provider_account_id`。
- 为每个账号使用隔离的 `CODEX_HOME`，不得共用全局 Codex 登录状态。
- Token 更新后重启 App Server，并恢复 PIC conversation 对应的 Codex thread。

### M0.3 — 真实 Agent 回路

- 通过 `model/list` 读取目录，但不能将模型目录误认为 entitlement 保证。
- 在用户指定工作区调用 `thread/start` 和 `turn/start`。
- 默认 sandbox = `workspace-write`，approvalPolicy = `on-request`；禁止默认 `danger-full-access`。
- 处理 `item/agentMessage/delta`、命令审批、文件变更审批、工具调用结果、`turn/completed`、失败和中断。
- 将审批请求显示在 PIC UI，由主进程回复 JSON-RPC approval response。
- 取消、超时、关闭和崩溃恢复均可验证。

### M0.4 — 用户 Windows 实机验收

- 使用用户自己的 Plus 账号完成一次真实授权。
- 读取测试目录文件。
- 创建/修改测试文件并展示 diff。
- 执行一条 PowerShell/Node 命令。
- 编译一个小型项目。
- 验证审批拒绝、取消、进程关闭、账号切换与 thread resume。
- 单独记录额度消耗情况；不得承诺不消耗共享额度。

### M1 — 集成 PIC 聊天与历史引擎

- 将 PIC conversation ID 与 Codex thread ID 建立持久化映射。
- Codex delta 实时显示在 PIC 当前聊天 UI。
- 保存用户输入、Assistant 输出、工具事件、审批决定和任务状态。
- PIC 原始聊天数据库仍是用户可搜索/导出的主历史。
- 上下文摘要和长期记忆由 PIC Context/Memory Engine 管理；Codex thread history 不能替代 PIC 历史。
- 将当前文本 `pic-local-tool` 提议模式保留为 fallback，只有在明确选择或 Provider 不支持时启用。

## 7. 交接给其他 Agent 的入口

接手时依次阅读：

1. 仓库根 `PROJECT-MANAGEMENT.md`、`AGENTS.md`。
2. 本项目 `AGENTS.md`、`README.md`、`ROADMAP.md`、`PROGRESS.md`。
3. 本文件。
4. `src/main/codex-app-server-process.ts`。
5. `tests/codex-app-server.test.ts`。
6. `scripts/codex-app-server-probe.mjs`。
7. `.github/workflows/pic-ci.yml` 中 Codex App Server 下载、digest 和 probe 步骤。

当前开发分支和 PR/SHA 以 `CLOUD-WORK-HANDOFF.md` 和 GitHub 实际状态为准。必须 fetch 远端并保护 Cloud Work 未提交修改，不能假设其他 Agent 的推送会自动同步。

---

# Codex App Server local Agent integration — English

Status: M0.1 code and CI acceptance complete; [PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8) remains draft, current head `05dff2c76a9f9daf888300218729a8b587c6b4bb`, stacked on [PR #7](https://github.com/luckierboria-coder/General-Projects/pull/7). Not connected to PIC's production chat flow; live SIWC inference and local Agent tasks remain unverified.

## 1. Goal and architecture

PIC's current Local Agent uses a transitional loop: model text proposal → PIC parser → user approval → execution → reviewed result submission. The user found it insufficient for continuous file inspection, edits, commands and builds.

This track uses OpenAI Codex App Server as the local Agent Runtime. PIC's Electron main process (Node.js) launches and manages it. Node.js is the host/process manager; the official native App Server supplies the agent loop, local tools, sandbox and MCP client. This does not reimplement Codex in Node.js.

PIC retains its UI, SQLite raw history, context engine, long-term memory, account/profile isolation and backup/export. Codex App Server replaces only the local Agent execution layer; it must not become the sole source of PIC chat history.

## 2. Verified official integration

Official documentation:
- https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server
- https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- https://github.com/openai/codex

The documented flow exchanges SIWC OAuth code, passes the access token only as child-process `ACCESS_TOKEN`, configures the `openai_chatgpt_plan` Responses provider, then uses stdio newline-delimited JSON-RPC: `initialize`, `initialized`, `thread/start`, `turn/start`. The App Server emits deltas and turn completion. Only a completed turn is success.

The App Server host must refresh the token. After rotation, restart the process with the new token, initialize and resume the saved thread ID. `clientInfo.name` must match the SIWC registration's `agent_name_hint`; PIC currently uses `Personal Infinite Chat`.

The SIWC route uses Responses HTTP/SSE with `store:false` and `stream:true`. Local shell and MCP tools are supported; hosted connectors, `tool_search`, native computer use, Code Interpreter and image generation are not supported on this route. App Server usage remains subject to the user's ChatGPT plan limits; it does not create extra quota or bypass shared limits.

## 3. Pinned version and license

M0 pins stable Codex release `rust-v0.177.4` (2026-12-12), not a daily alpha.

Windows x64 asset: `codex-app-server-x86_64-pc-windows-msvc.exe.zip`  
SHA-256: `d6f236cfea5b03add5a5e05162b77701f55984503581b743006b7edfbdddfc47`  
Archive size: 98,058,460 bytes.  
License: Apache-2.0.

CI downloads it into a temporary folder for protocol smoke testing only. PIC's installer does not bundle it yet. Any future redistribution must retain the upstream license/notice and verify the release digest.

## 4. M0.1 implementation

- `src/main/codex-app-server-process.ts`: Node child-process manager, stdio JSON-RPC, isolated CODEX_HOME, ACCESS_TOKEN-only credential injection, fixed ChatGPT plan Responses provider, request/notification/server-request handling, timeout, shutdown, thread/start and turn/start helpers.
- Child environment strips OPENAI_API_KEY, CODEX_API_KEY and OPENAI_BASE_URL. Tokens are not placed in argv, logs, renderer IPC or error text.
- Default thread sandbox is `workspace-write` and approval policy is `on-request`.
- `tests/codex-app-server.test.ts` covers provider arguments, environment isolation, executable detection, JSON-RPC handshake, thread/turn methods, approval requests, delta notifications, sanitized errors and timeouts.
- `scripts/codex-app-server-probe.mjs` starts the real pinned executable with a synthetic invalid token and performs initialization only; it does not make an inference request.
- Windows CI downloads the binary, verifies SHA-256, extracts it and runs `npm run codex:probe`.

Latest Windows CI [49486844490](https://github.com/luckierboria-coder/General-Projects/actions/runs/49486844490) passed end-to-end: typecheck, offline tests, real-binary digest and JSON-RPC initialize, Electron build, packaged smoke, NSIS installer and install/reinstall/uninstall. This proves process/protocol integration and the existing desktop build only; it does not prove live OAuth, inference or local task completion.

## 5. Main blocker: current SIWC DevKit does not expose a public access-token provider

Pinned SIWC DevKit commit: `0a36fefeb913055c8c7a1a29b63d82b96b2e841a`.

Its public `ChatGPTClient` supports sign-in, session/profile management, model listing and streaming. The access token is refreshed and used inside the private `credentialsForRequest` closure; `streamResponse` returns text only. There is no public token lease/callback API. Stored credential types exist internally but are not a public token-provider method.

M0.1 therefore contains the App Server process/protocol adapter but does **not** yet pass PIC's SIWC token into it.

Do not:
- expose tokens to renderer, logs, argv, IPC or GitHub Actions;
- store tokens in SQLite business tables or plaintext configuration;
- parse/decrypt the DevKit's private credential file format as if it were a stable API without review;
- modify the pinned ignored vendor source;
- silently switch to an API key, paid API, different account or automatic Codex login;
- claim quota exemption.

Evaluate three paths before implementation:
A. Obtain or upstream a supported main-process-only token lease API from SIWC DevKit, with refresh, concurrency, revocation and account-switch semantics.
B. Implement a separate official SIWC token broker in PIC-owned code, with full identity validation, refresh/rotation and DPAPI storage; assess duplicate registration and compatibility.
C. Let Codex App Server perform a separate OAuth login. This creates a separate account/session and must not be assumed to match PIC's selected account; only consider it after explicit user approval of the dual-connection UX.

## 6. Next phases

M0.2: secure token broker, refresh/rotation, account binding, isolated CODEX_HOME, process shutdown on account change and thread resume after token rotation.

M0.3: live Agent loop with model catalog, thread/turn, streaming events, command/file approvals, cancellation, timeout and crash recovery. Default to workspace-write + on-request; never default to danger-full-access.

M0.4: user-machine Windows acceptance using the user's own Plus account: read a test directory, edit a test file and show diff, execute a PowerShell/Node command, build a small project, reject/abort actions, switch account and resume a thread. Record quota effects; do not promise shared-quota exemption.

M1: persist PIC conversation ↔ Codex thread mapping, stream deltas into PIC UI, save tool events/approvals/task state, keep PIC SQLite as the primary searchable/exportable history, and retain text-proposal Local Agent only as an explicit fallback.

## 7. Successor handoff

Read repository-root `PROJECT-MANAGEMENT.md` and `AGENTS.md`, then project `AGENTS.md`, `README.md`, `ROADMAP.md`, `PROGRESS.md`, this document, the process manager, its tests, the probe script and the workflow's Codex download/digest/probe steps.

Use the actual branch/PR/SHA in `CLOUD-WORK-HANDOFF.md` and GitHub. Fetch remote refs and protect uncommitted Cloud Work changes before integrating; pushes from another Agent do not automatically update an existing Cloud Work workspace.
