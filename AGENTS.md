# 跨仓库项目管理入口

所有 Agent 在检索、接手、创建或迁移项目之前必须先读取 [统一项目管理规范](PROJECT-MANAGEMENT.md)。该文档是统一管理规范的唯一维护源；本仓库以下专属规则继续有效。若工作分支文档较旧，另行读取默认分支最新根导航，不盲目合并整个分支。

# AGENTS.md — General-Projects 仓库级导航

> 供 Codex、Claude Code、GitHub Copilot、其他 AI Agent 和自动化编程工具快速定位项目使用。管理文档须简体中文及英文双语，代码标识保持原样。

## 仓库定位

本仓库是**多个相互独立的通用软件项目**的集合，不是一个共享运行时或单体应用。不要在仓库根目录假设存在统一的构建/测试命令。进入项目之后才选择相应流程。

## 当前项目

| 项目目录 | 项目简介 | 优先阅读 |
| --- | --- | --- |
| [Personal-Infinite-Chat/](https://github.com/luckierboria-coder/General-Projects/tree/feature/pic-chat-engine/Personal-Infinite-Chat/) | PIC1；本地持久化聊天、上下文与记忆；Local Agent 是文本提议 + 人工确认过渡实现，不是原生结构化 Tool Calling；Windows CI 已通过 | [AGENTS.md](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/AGENTS.md) · [PROGRESS.md](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/PROGRESS.md) |
| [Personal-Infinite-Chat-2/](https://github.com/luckierboria-coder/General-Projects/tree/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/) | PIC2；独立原生 Agent + MCP 项目；M0 审计完成，M1 开发中，未完成真实账号验收 | [AGENTS.md](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/AGENTS.md) · [PROGRESS.md](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/PROGRESS.md) |
| [`ChatGPT-Share-Archiver/`](ChatGPT-Share-Archiver/) | 公开 ChatGPT 与 Codex 分享页的 HTML/JSON 离线归档工具（兼容旧 XML） | [`ChatGPT-Share-Archiver/AGENTS.md`](ChatGPT-Share-Archiver/AGENTS.md) |
| [`m3u8-finder/`](m3u8-finder/) | 经授权的 HLS 资源发现及下载 GUI | [`m3u8-finder/AGENTS.md`](m3u8-finder/AGENTS.md) |
| [`Starfield-Transmog-Framework/`](Starfield-Transmog-Framework/) | **游戏类，暂留原路径，待迁移** | [`Starfield-Transmog-Framework/AGENTS.md`](Starfield-Transmog-Framework/AGENTS.md) |

## 分类与跨仓库入口

- 本仓库是通用项目主入口，新游戏 Mod 不在此新增。
- 独立通用工程：[SpeakerAgent](https://github.com/luckierboria-coder/speaker-agent)，保持现有构建和发布边界。
- 游戏项目：[Rimworld-Project](https://github.com/luckierboria-coder/Rimworld-Project)。Starfield 幻化项目暂保留现有物理位置与 CI，直到完成迁移核验；不得创建重复源码。
- 私有资料不进入公开仓库。未经明确分发授权的第三方反编译资料与游戏资产只能在合法的受限环境内保存。
- 任何跨仓库迁移先核对活动分支、历史、许可证、工作流、发布与外部引用；完成目标校验后才决定源路径退役，不强推或删除历史。

- [Fleet Carrier Command](https://github.com/luckierboria-coder/General-Projects/tree/feature/starfield-fleet-carrier-command-m0/FleetCarrierCommand)：只存在于上述开发分支，不在 main；归入游戏类，迁移前继续在原分支，不新建重复项目。

项目用户文档在各自的 `README.md`。如仓库后续添加项目，更新上述表格及根目录 `README.md`。

## 跨 Agent / Cloud Work 同步（强制）

- GitHub 是项目成果的唯一共享持久化边界；影响项目状态的聊天决策、代码、测试、文档、CI 证据和阻塞必须提交到对应项目，不得只留在聊天或临时 Cloud Work 工作区。
- 每个 Agent 使用独立分支并通过 PR 合并；禁止直接修改 main、项目交付分支或其他 Agent 的分支。开始先检查 `git status`、未提交 diff、分支和开放 PR，再 fetch 远端。
- Cloud Work 任务工作区不会因其他 Agent 推送而自动更新。先保护当前未提交修改，再 fetch/pull；严禁用 reset --hard、clean -fd 或覆盖 checkout 丢弃现有工作。
- 每个里程碑及每次暂停/交接都提交并 push，更新项目双语 PROGRESS.md，记录 SHA、PR、CI、真实状态和下一步。无法推送时明确报告未同步内容。
- 通用 Codex Cloud 环境由多个项目复用，不擅自创建 PIC 专用环境或修改共享全局配置。详见 PROJECT-MANAGEMENT.md 第 4 节。

## Agent 入门顺序

1. 明确任务涉及哪个项目；先阅读该项目的 `AGENTS.md` 和 `README.md`。
2. 阅读当前分支的源码与测试，核对文档是否过时；**源码/实际测试结果优先于说明文件**。
3. 修改应局限于相关项目，必要时才修改 `.github/workflows/` 下相应工作流。
4. 运行该项目的测试。区分离线测试、GitHub Actions 构建和实际在线端到端验证，不得混为一谈。
5. 更新对应项目的 `AGENTS.md` / `README.md`，让下一位 Agent 知道更改了什么、如何验证、有什么新限制。

## 统一约束

- **资料安全**：不得提交聊天 XML/JSON 原始档案、`chat_archives/`、Cookie、认证信息、代理凭据、聊天内容、日志、私人资料或敏感本机路径。公开分享快照仍可能含个人数据；测试请使用去标识化 fixture。
- **兼容性与数据完整性**：保留现有功能，任何存储格式变更要考虑旧版档案；不静默覆盖用户文件。
- **构建策略**：优先使用各项目的 GitHub Actions/现有环境；不要为了一个项目修改另一个项目或新建无关基础设施。
- **变更原则**：先定位问题、保持变更最小化、补充回归测试、提供可复现的构建信息。
- **许可证**：根目录的 `LICENSE` 适用仓库范围，除非子项目另有明确许可说明。

## 新项目模板

新增 `<Project-Name>/AGENTS.md` 时，建议至少包含：项目目标与范围、当前状态、模块/入口索引、关键数据流与数据格式、运行与测试命令、CI/发布方式、外部依赖及网络约束、已知限制、常见问题与排查、隐私要求、变更记录和后续待办。项目文档要基于真实代码，不要臆测功能已实现。


## 强制统一反编译入口（REA）

凡涉及反编译、逆向工程、二进制/程序集/字节码/打包程序静态分析，必须先使用 [REA 共用环境](https://github.com/luckierboria-coder/Private-Project/blob/main/REA/AGENTS.md)，并阅读 [REA 能力验证矩阵](https://github.com/luckierboria-coder/Private-Project/blob/main/REA/VALIDATION-MATRIX.md)。不为本项目另建平行环境，不未经用户批准绕过 REA。遇到不支持格式或缺失 Provider，记录能力缺口并优先评估接入 REA。仅分析获授权目标；受限反编译成果留在授权私有范围，不进入公开仓库。完整规则见统一管理准则第 9 节。



---

# Cross-repository management entry

Before discovering, taking over, creating or migrating projects, all agents must read the [canonical project management standard](PROJECT-MANAGEMENT.md). It is the sole maintenance source for common rules; the repository-specific rules below remain valid. If a working branch has older documentation, separately read the current default-branch root navigation rather than blindly merging the entire branch.

# AGENTS.md — General-Projects repository navigation

For Codex, Claude Code, GitHub Copilot and other AI agents and automation tools. Management documents must be bilingual in Simplified Chinese and English; retain code identifiers verbatim.

## Repository purpose

This repository is a collection of independent general software projects, not a shared runtime or monolith. Do not assume a single root build/test command; select the workflow within the target project.

## Current projects

| Directory | Purpose | Read first |
| --- | --- | --- |
| [Personal-Infinite-Chat/](https://github.com/luckierboria-coder/General-Projects/tree/feature/pic-chat-engine/Personal-Infinite-Chat/) | PIC1; local persistent chat, context and memory; Local Agent is a text-proposal/manual-approval transition, not native structured Tool Calling; Windows CI passed | [AGENTS.md](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/AGENTS.md) · [PROGRESS.md](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/PROGRESS.md) |
| [Personal-Infinite-Chat-2/](https://github.com/luckierboria-coder/General-Projects/tree/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/) | PIC2; independent native Agent + MCP project; M0 audit complete, M1 in progress, live-account acceptance not yet complete | [AGENTS.md](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/AGENTS.md) · [PROGRESS.md](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/PROGRESS.md) |
| [ChatGPT-Share-Archiver/](ChatGPT-Share-Archiver/) | Offline HTML/JSON archiving of public ChatGPT/Codex shares, with legacy XML support | [AGENTS.md](ChatGPT-Share-Archiver/AGENTS.md) |
| [m3u8-finder/](m3u8-finder/) | Authorized HLS discovery and download GUI | [AGENTS.md](m3u8-finder/AGENTS.md) |
| [Starfield-Transmog-Framework/](Starfield-Transmog-Framework/) | Game category, retained at current path pending migration | [AGENTS.md](Starfield-Transmog-Framework/AGENTS.md) |

## Classification and cross-repository navigation

- This is the main general-project entry; do not add new game mods here.
- Standalone general engineering project: [SpeakerAgent](https://github.com/luckierboria-coder/speaker-agent); preserve build and release boundaries.
- Game projects: [Rimworld-Project](https://github.com/luckierboria-coder/Rimworld-Project). Retain Starfield Transmog's current physical location and CI until migration is validated; do not duplicate source.
- Do not publish private materials. Third-party decompilation material and game assets without explicit distribution authorization may only be kept in lawful restricted environments.
- Before cross-repository migration check active branches, history, licenses, workflows, releases and external references; retire source paths only after target validation. No force-pushing or history deletion.
- [Fleet Carrier Command](https://github.com/luckierboria-coder/General-Projects/tree/feature/starfield-fleet-carrier-command-m0/FleetCarrierCommand) exists only on that development branch, not main. It belongs to the game category; continue there before migration and do not recreate it.

User documentation is in each project's README.md. Update the table and root README when adding projects.

## Cross-Agent / Cloud Work synchronization (mandatory)

- GitHub is the shared persistence boundary for project outcomes. Decisions, code, tests, docs, CI evidence and blockers that change project state must be committed to the relevant project, never left only in chat or a temporary Cloud Work workspace.
- Each Agent uses an isolated branch and merges through a PR. Never edit main, the project's delivery branch or another Agent's branch directly. Before work inspect `git status`, uncommitted diffs, branch and open PRs, then fetch remote refs.
- A Cloud Work task workspace does not automatically update when another Agent pushes. Preserve uncommitted changes before fetch/pull; never discard work with reset --hard, clean -fd or an overwriting checkout.
- Commit and push each milestone and every pause/handoff; update bilingual PROGRESS.md with SHAs, PRs, CI, actual status and next steps. Explicitly report unsynchronized work if pushing is unavailable.
- The shared Codex Cloud environment is reused across projects. Do not create a PIC-only environment or modify shared global configuration without approval. See Section 4 of PROJECT-MANAGEMENT.md.

## Agent onboarding sequence

1. Identify the target project; read its AGENTS.md and README.md first.
2. Read current-branch source and tests and check for stale documentation; source and actual test results take precedence over descriptive claims.
3. Limit changes to the relevant project and modify its workflow under .github/workflows/ only if necessary.
4. Run project tests; distinguish offline tests, GitHub Actions builds and real online end-to-end validation.
5. Update project AGENTS.md/README.md so successors know what changed, how to verify it and what limitations remain.

## Common constraints

- Data safety: never commit raw chat XML/JSON archives, chat_archives/, cookies, credentials, proxy credentials, chat content, logs, private materials or sensitive local paths. Public snapshots may contain personal data; use de-identified fixtures for testing.
- Compatibility and integrity: preserve existing features, consider legacy archives for format changes and never silently overwrite user files.
- Build strategy: prefer existing project GitHub Actions/environments; do not alter another project or build unrelated infrastructure.
- Change principles: diagnose first, minimize changes, add regression tests and provide reproducible build information.
- License: root LICENSE applies unless a subproject explicitly specifies otherwise.

## New project template

A new <Project-Name>/AGENTS.md should cover purpose and scope, status, modules/entry points, key data flows/formats, run/test commands, CI/releases, dependencies/network constraints, known limitations, troubleshooting, privacy, changes and next tasks. Base documentation on actual code; do not invent implemented features.

## Mandatory unified decompilation entry (REA)

Any decompilation, reverse-engineering, binary/assembly/bytecode/packaged-artifact static analysis must first use the [shared REA environment](https://github.com/luckierboria-coder/Private-Project/blob/main/REA/AGENTS.md) and read the [REA capability validation matrix](https://github.com/luckierboria-coder/Private-Project/blob/main/REA/VALIDATION-MATRIX.md). Do not build a parallel environment for this project or bypass REA without user approval. Record unsupported formats or missing providers and assess integrating them into REA first. Analyze authorized targets only; keep restricted decompilation outputs in authorized private scope, never public repositories. See section 9 of the canonical management standard for full rules.
