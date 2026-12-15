# PIC Cloud Work 接手提示 — 简体中文

## 2026-12-15 Codex App Server 进阶开发交接

- 开发分支：`agent/chatgpt/pic-codex-app-server-20261215`；当前 head 以 [PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8) 实时显示为准；最近一次代码修复检查点：`c5ea7df4e22ddc6d07ecb1087fb3282aed04836e`。
- 当前 PR：[PR #8 — PIC: add Codex App Server local Agent runtime (M0.1)](https://github.com/luckierboria-coder/General-Projects/pull/8)，draft，base 为 PR #7 分支；[PR #7](https://github.com/luckierboria-coder/General-Projects/pull/7) 先合入后，将 PR #8 retarget 到 `feature/pic-chat-engine`。
- 本阶段目标：以官方 Codex App Server 替换自制文本提议式本机执行层；Node.js 管理原生 App Server 进程和 JSON-RPC。
- 必读：[CODEX-APP-SERVER.md](CODEX-APP-SERVER.md)、`src/main/codex-app-server-process.ts`、`tests/codex-app-server.test.ts`、`scripts/codex-app-server-probe.mjs`。
- 固定版本：Codex `rust-v0.177.4`；Windows x64 App Server ZIP SHA-256：`d6f236cfea5b03add5a5e05162b77701f55984503581b743006b7edfbdddfc47`。
- 代码检查点：`c5ea7df4e22ddc6d07ecb1087fb3282aed04836e`。Windows CI [49485777062](https://github.com/luckierboria-coder/General-Projects/actions/runs/49485777062) 全部通过（47 项测试、真实二进制协议初始化、构建、安装/重装/卸载）；真实 SIWC token bridge、模型推理、审批 UI 和 PIC 聊天集成均未完成。
- 阻塞：固定 SIWC DevKit 没有公开 access-token lease API。不得解析私有加密存储、修改 vendor、泄露 token 或切换 API Key。先完成 Token Broker 技术审计。
- 此 PR 以 PR #7 分支为 base，属于堆叠 PR；不要把 PR #7 的改动复制/合并成重复提交。CI 与 PR 状态以 GitHub 实际数据为准。


- 仓库为 `luckierboria-coder/General-Projects`，路径为 `Personal-Infinite-Chat/`，权威分支为 `feature/pic-chat-engine`。
- 接手前检查本地分支、未提交修改、远端 SHA、开放 PR 与 [PROGRESS.md](PROGRESS.md)。在现有共用 Codex Cloud 环境建独立工作树和开发分支，推送后通过 PR 合并。保留工作区和历史提交。
- 本轮以 `cb293e5d4c601de9c9d97a84b92c3f94ec971377` 为基础，移植 [PR #1](https://github.com/luckierboria-coder/General-Projects/pull/1) 的可复用执行代码，并保留先前 Windows 本地存储改动。安装、验证和文档见 README、LOCAL-AGENT 及 PROGRESS。
- PIC 只通过官方 SIWC 登录自己的 ChatGPT Plus。固定 DevKit 的文本流支持经人工审核的本机提议闭环。真实账号、多设备授权及 OS 环境中的具体编译任务需要用户验收。

---

# PIC Cloud Work handoff — English

## 2026-12-15 Codex App Server advanced integration handoff

- Development branch: `agent/chatgpt/pic-codex-app-server-20261215`; use the live [PR #8](https://github.com/luckierboria-coder/General-Projects/pull/8) head for the current SHA; current head: `05dff2c76a9f9daf888300218729a8b587c6b4bb`.
- Current PR: [#8 — PIC: add Codex App Server local Agent runtime (M0.1)](https://github.com/luckierboria-coder/General-Projects/pull/8), draft, based on PR #7's branch. Merge [PR #7](https://github.com/luckierboria-coder/General-Projects/pull/7) first, then retarget PR #8 to `feature/pic-chat-engine`.
- Goal: replace the custom text-proposal local execution layer with official Codex App Server; Node.js manages the native App Server process and JSON-RPC.
- Read [CODEX-APP-SERVER.md](CODEX-APP-SERVER.md), `src/main/codex-app-server-process.ts`, `tests/codex-app-server.test.ts` and `scripts/codex-app-server-probe.mjs`.
- Pinned version: Codex `rust-v0.177.4`; Windows x64 App Server ZIP SHA-256: `d6f236cfea5b03add5a5e05162b77701f55984503581b743006b7edfbdddfc47`.
- Current head: `05dff2c76a9f9daf888300218729a8b587c6b4bb`. Latest Windows CI [49486844490](https://github.com/luckierboria-coder/General-Projects/actions/runs/49486844490) passed dependency install, typecheck, offline tests, pinned Codex binary SHA-256, real-binary JSON-RPC initialize (no inference), Electron build, packaged smoke, NSIS build and install/reinstall/uninstall. SIWC token bridge, live inference, approval UI and PIC chat integration are not complete.
- Blocker: pinned SIWC DevKit exposes no public access-token lease API. Do not parse private encrypted storage, edit vendor, expose tokens or switch to API keys. Audit the Token Broker first.
- This is stacked on PR #7's branch. Do not duplicate PR #7 changes. Use actual GitHub PR/CI state.


- Repository `luckierboria-coder/General-Projects`, path `Personal-Infinite-Chat/`, authoritative branch `feature/pic-chat-engine`.
- Check the local branch, uncommitted work, remote SHA, open PRs and [PROGRESS.md](PROGRESS.md) before taking over. Use an isolated worktree and development branch in the existing shared Codex Cloud environment, then push and merge through a PR. Preserve the workspace and commit history.
- This integration starts from `cb293e5d4c601de9c9d97a84b92c3f94ec971377`, ports reusable execution code from [PR #1](https://github.com/luckierboria-coder/General-Projects/pull/1) and preserves earlier Windows local-storage work. See README, LOCAL-AGENT and PROGRESS for installation, checks and status.
- PIC uses official SIWC to authorize the user's own ChatGPT Plus account. The pinned DevKit text stream supports a human-reviewed proposal loop. Live accounts, multiple device authorizations and specific build tasks on the user's machines require user acceptance.
