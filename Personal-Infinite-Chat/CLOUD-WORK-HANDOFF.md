# PIC Cloud Work 接手提示 / Cloud Work Handoff

更新时间 / Updated: 2026-12-15

## 项目定位 / Project

- 仓库 / Repository: `luckierboria-coder/General-Projects`
- 项目目录 / Project path: `Personal-Infinite-Chat/`
- 当前权威交付分支 / Authoritative delivery branch: `feature/pic-chat-engine`
- 本次检查时的基准 commit / Baseline at this handoff: `3648f89bf7b34265a6814aca1a19b12a4d8cfe8b`
- 早期基线 / Earlier baseline: `feature/pic-m0-foundation`（不要将其当作最新交付分支 / not the latest delivery branch）
- 用户已配置通用 Codex Cloud 环境供多个项目共用。不要创建 PIC 专用环境，也不要未经批准修改共享环境的全局配置。项目依赖按 package-lock、setup 脚本和 CI 管理。

## 当前已验证状态 / Verified status

- 当前交付分支已包含 M0.2b/M0.2c、M1、M2、M3。
- Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751) 全部成功：依赖安装、类型检查、29 项离线测试、Electron 构建、Windows unpacked 包、打包启动冒烟、NSIS 安装包、安装/重装/卸载验证。
- Artifacts: `personal-infinite-chat-windows-unpacked`（189,015,222 bytes）和 `personal-infinite-chat-windows-installer`（139,529,668 bytes）。
- 尚待用户实测：真实 Plus/API Key 请求、多设备官方授权、用户机器跨版本升级、最终用户验收。安装包未签名。

## 本对话 Local Agent 更新 / Local Agent changes from the ChatGPT conversation

- 来源分支 / Source branch: `agent/chatgpt/pic-local-agent-20261215`
- 来源 commit / Source commit: `c5a5c1d01c3817b3bffd02140112ca841eeb0bc8`
- PR: [#1 — Local Agent foundation](https://github.com/luckierboria-coder/General-Projects/pull/1)
- 来源分支 Windows CI / Source-branch Windows CI: [49449693291](https://github.com/luckierboria-coder/General-Projects/actions/runs/49449693291) passed.
- **重要 / Important:** PR #1 当前为 `mergeable=false / dirty`。它基于较早的 M0.2a，而目标分支已增加流式聊天、并发、记忆、上下文引擎和 M3 安装/恢复。Local Agent 代码目前不在 `feature/pic-chat-engine` 中。不要直接点击 Merge，不要重置目标分支，不要强推。
- 代码范围 / Scope: `LocalAgentService`、工作区持久化与原生目录选择、只读目录/UTF-8 文件读取、逐次确认文件写入、逐次确认无 shell 子进程执行、逐次确认 PowerShell、取消、工具 Schema、typed IPC、设置 UI、自动化测试，以及 `LOCAL-AGENT.md` 规格。
- 安全边界 / Security: 文件工具只允许授权工作区相对路径；凭证文件和 .git 阻止读取；写入/进程/PowerShell 每次确认；子进程没有 OS 级沙箱，可能访问工作区外资源。不得声称工作区限制隔离了子进程。
- 未实现 / Not implemented: 模型自动 tool-call 循环、工具结果回灌、并发工具调度、持久审计、OS 级沙箱。固定 SIWC DevKit 未暴露 Responses API tools 参数；不得修改 vendor 或绕过官方授权。优先在 API Key Provider 上实现官方 Responses API tool calling；Plus 仅在有受支持接口时评估。

## 接手操作顺序 / Required safe handoff sequence

1. **先保全当前 Cloud Work 工作区。** 执行 `git status --short --branch`、`git diff`、`git diff --cached`，查看当前分支与最近提交。若有未提交修改，先在 Cloud Work 自己的 Agent 分支提交 WIP，或安全备份并记录；绝对不要先运行 `git reset --hard`、`git clean -fd`、强制 checkout 或删除工作区。
2. Fetch GitHub：`git fetch origin --prune`。检查 `origin/feature/pic-chat-engine`、`origin/agent/chatgpt/pic-local-agent-20261215` 和 PR #1；确认远端 SHA 与本提示中的基准 SHA 是否变化。
3. 从最新 `origin/feature/pic-chat-engine` 创建你自己的分支，例如 `agent/codex/pic-local-agent-integration-20261215`。不要直接在 `feature/pic-chat-engine` 或 ChatGPT 的分支上工作。
4. 审查 PR #1 的 14 个文件差异。以当前交付分支为基础，逐文件移植 Local Agent 变更；可尝试 cherry-pick 后解决冲突，但不得接受会回退 M0.2b–M3 的版本。重点人工核对 `src/main/index.ts`、`src/preload/index.ts`、`src/shared/api.ts`、`src/renderer/src/App.tsx`、`package.json`、AGENTS/README/ROADMAP/PROGRESS。
5. 对 Local Agent 代码做安全审查，尤其路径规范化与符号链接/竞态、写入原子性、审批弹窗取消、子进程生命周期/超时/输出限制、PowerShell 注入风险、IPC 输入校验、敏感文件过滤。不要把子进程描述为沙箱隔离。
6. 更新当前交付分支的 `LOCAL-AGENT.md`、`AGENTS.md`、`README.md`、`ROADMAP.md`、`PROGRESS.md`；M0.3 表示基础层集成，M0.4 表示 API Key Responses tool-call 闭环。保留双语且状态与代码一致。
7. 运行 `npm ci`（或项目 setup 要求）、`npm run typecheck`、`npm test`、`npm run build`、`npm run package:win`；推送分支，检查 Windows CI，包括安装器与安装/重装/卸载冒烟。不得把来源分支 CI 误记为目标分支集成后的 CI。
8. 开 PR 回 `feature/pic-chat-engine`。CI 全部通过并核对差异后再合并。合并后更新 PROGRESS，记录最终 merge SHA 和 CI。
9. 不要把尚未实现的模型工具调用闭环说成已完成。API Key 与 ChatGPT Plus Provider 的能力必须分开声明；Plus 不得绕过 SIWC 当前接口限制。

## 仓库规范 PR / Repository policy PRs

- PR [#2](https://github.com/luckierboria-coder/General-Projects/pull/2)：已合并到 `main`，merge commit `955538ef872615f67c9f316f9f8437e99b8a6659`。跨 Agent GitHub 持久化、独立分支、PR、Cloud Work 工作区安全同步和共享 Codex Cloud 环境规则现已成为根规范。
- 本文件及项目文档更新位于独立 ChatGPT 分支 `agent/chatgpt/pic-cloud-handoff-20261215`，PR [#3](https://github.com/luckierboria-coder/General-Projects/pull/3) 目标为 `feature/pic-chat-engine`。请先检查 PR/分支是否已更新，不要重复创建内容或覆盖更新。

---

# PIC Cloud Work Handoff — English

Updated: 2026-12-15

## Project

- Repository: `luckierboria-coder/General-Projects`
- Project path: `Personal-Infinite-Chat/`
- Current authoritative delivery branch: `feature/pic-chat-engine`
- Baseline commit at this handoff: `3648f89bf7b34265a6814aca1a19b12a4d8cfe8b`
- Earlier baseline: `feature/pic-m0-foundation` (not the latest delivery branch).
- The user has an existing general-purpose Codex Cloud environment shared across multiple projects. Do not create a PIC-specific environment or change shared global configuration without approval. Manage project dependencies through the project's lockfile, setup scripts and CI.

## Verified status

- The delivery branch already contains M0.2b/M0.2c, M1, M2 and M3.
- Windows CI [49447513751](https://github.com/luckierboria-coder/General-Projects/actions/runs/49447513751) passed all steps: dependency installation, type checking, 29 offline tests, Electron build, Windows unpacked package, packaged startup smoke test, NSIS installer build, and install/reinstall/uninstall validation.
- Artifacts: `personal-infinite-chat-windows-unpacked` (189,015,222 bytes) and `personal-infinite-chat-windows-installer` (139,529,668 bytes).
- Still requires user testing: real Plus/API-key requests, official multi-device authorization, cross-version upgrades on user machines and final user acceptance. The installer is unsigned.

## Local Agent changes from the ChatGPT conversation

- Source branch: `agent/chatgpt/pic-local-agent-20261215`
- Source code commit: `c5a5c1d01c3817b3bffd02140112ca841eeb0bc8`
- PR: [#1 — Local Agent foundation](https://github.com/luckierboria-coder/General-Projects/pull/1)
- Source-branch Windows CI: [49449693291](https://github.com/luckierboria-coder/General-Projects/actions/runs/49449693291) passed.
- **Important:** PR #1 is currently `mergeable=false / dirty`. It is based on the earlier M0.2a baseline, while the target branch has advanced with streamed chat, concurrency, memory, context engine and M3 installation/recovery. The Local Agent code is not currently on `feature/pic-chat-engine`. Do not merge it blindly, reset the target branch or force-push.
- Scope: `LocalAgentService`; persisted workspace authorization and native folder picker; read-only directory/UTF-8 file reads; per-call-approved file writes; per-call-approved no-shell child-process execution; per-call-approved PowerShell; cancellation; tool schemas; typed IPC; settings UI; automated tests; and the `LOCAL-AGENT.md` specification.
- Security boundary: file tools accept only relative paths within authorized workspaces; credential-like files and `.git` are blocked from reads; writes/processes/PowerShell require per-call approval. Child processes are not OS-sandboxed and may access resources outside the workspace. Never claim the workspace restriction isolates child processes.
- Not implemented: automatic model tool-call loop, tool-result handoff, concurrent tool scheduling, persistent audit and OS-level sandbox. The pinned SIWC DevKit does not expose the Responses API tools parameter; do not modify vendor code or bypass official authorization. Prioritize official Responses API tool calling for the API-key Provider. Evaluate Plus only if a supported interface becomes available.

## Required safe handoff sequence

1. **Preserve the current Cloud Work workspace first.** Run `git status --short --branch`, inspect `git diff` and `git diff --cached`, and review the current branch and recent commits. If uncommitted changes exist, commit a WIP on your own Agent branch or back them up safely and record the location. Never start with `git reset --hard`, `git clean -fd`, a forced checkout or workspace deletion.
2. Fetch GitHub: `git fetch origin --prune`. Inspect `origin/feature/pic-chat-engine`, `origin/agent/chatgpt/pic-local-agent-20261215` and PR #1. Check whether remote SHAs have moved beyond the baseline in this document.
3. Create your own branch from the latest `origin/feature/pic-chat-engine`, for example `agent/codex/pic-local-agent-integration-20261215`. Do not work directly on `feature/pic-chat-engine` or the ChatGPT branch.
4. Review the 14-file PR #1 diff. Starting from the current delivery branch, port Local Agent changes file by file. You may try a cherry-pick and resolve conflicts, but never accept a result that rolls back M0.2b–M3. Manually inspect `src/main/index.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/renderer/src/App.tsx`, `package.json` and AGENTS/README/ROADMAP/PROGRESS.
5. Security-review Local Agent code, especially path normalization and symlink/race conditions, atomic writes, approval-dialog cancellation, child-process lifecycle/timeouts/output caps, PowerShell injection risk, IPC validation and sensitive-file filtering. Do not describe child processes as sandboxed.
6. Update `LOCAL-AGENT.md`, `AGENTS.md`, `README.md`, `ROADMAP.md` and `PROGRESS.md` on the current delivery branch. M0.3 is the foundation integration; M0.4 is the API-key Responses tool-call loop. Keep the docs bilingual and consistent with the code.
7. Run `npm ci` (or the project's setup command), `npm run typecheck`, `npm test`, `npm run build` and `npm run package:win`. Push your branch and inspect Windows CI, including installer and install/reinstall/uninstall smoke tests. Do not report the source-branch CI as validation of the integrated target branch.
8. Open a PR back to `feature/pic-chat-engine`. Merge only after all CI checks pass and the full diff is reviewed. After merging, update PROGRESS with the final merge SHA and CI.
9. Do not claim model-driven tool calling is complete until the model tool-call loop and tool-result handoff are implemented and tested. Declare API-key and ChatGPT Plus Provider capabilities separately. Do not bypass the current SIWC interface limitations.

## Repository policy PRs

- PR [#2](https://github.com/luckierboria-coder/General-Projects/pull/2) has been merged into `main`, merge commit `955538ef872615f67c9f316f9f8437e99b8a6659`. Cross-Agent GitHub persistence, isolated branches, PR-based integration, safe Cloud Work synchronization and shared Codex Cloud environment rules are now part of the canonical repository standard.
- This file and the PIC documentation update are on the isolated ChatGPT branch `agent/chatgpt/pic-cloud-handoff-20261215`; PR [#3](https://github.com/luckierboria-coder/General-Projects/pull/3) targets `feature/pic-chat-engine`. Check the PR/branch before repeating or overwriting updates.

