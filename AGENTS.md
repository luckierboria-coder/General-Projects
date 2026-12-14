# AGENTS.md — General-Projects 仓库级导航


**统一准则（必读）/ Mandatory central policy:** [PROJECT-MANAGEMENT.md](https://github.com/luckierboria-coder/General-Projects/blob/main/PROJECT-MANAGEMENT.md)（以 main 最新版本为准 / use the latest version on main）。所有自有管理文档必须完整中英双语 / All first-party management documents must be fully bilingual in Chinese and English.


> 供 Codex、Claude Code、GitHub Copilot、其他 AI Agent 和自动化编程工具快速定位项目使用。语言：管理文档必须中英双语，代码标识保持原样。

## 仓库定位

本仓库是**多个相互独立的通用软件项目**的集合，不是一个共享运行时或单体应用。不要在仓库根目录假设存在统一的构建/测试命令。进入项目之后才选择相应流程。

## 当前项目

| 项目目录 | 项目简介 | 优先阅读 |
| --- | --- | --- |
| [`FleetCarrierCommand/`](FleetCarrierCommand/) | Starfield 舰队旗舰 Mod，P0 探针与 M0 设计 | [`FleetCarrierCommand/AGENTS.md`](FleetCarrierCommand/AGENTS.md) |
| [`ChatGPT-Share-Archiver/`](ChatGPT-Share-Archiver/) | 公开 ChatGPT 传统分享页和 Codex `/s/cx_...` 快照的本地阅读、XML 归档工具 | [`ChatGPT-Share-Archiver/AGENTS.md`](ChatGPT-Share-Archiver/AGENTS.md) |

项目用户文档在各自的 `README.md`。如仓库后续添加项目，更新上述表格及根目录 `README.md`。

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

---

# AGENTS.md — General-Projects repository guide

> Quick navigation for Codex, Claude Code, GitHub Copilot, other AI agents and automated programming tools. Management documents must be bilingual; retain code identifiers unchanged.

## Repository purpose
A collection of independent general-purpose software projects, not a shared runtime or monolithic application. Do not assume one root-level build/test command. Select the appropriate workflow within the target project.

## Current projects
| Directory | Description | Read first |
| --- | --- | --- |
| [FleetCarrierCommand/](FleetCarrierCommand/) | Starfield fleet flagship mod, P0 probes and M0 design | [AGENTS.md](FleetCarrierCommand/AGENTS.md) |
| [ChatGPT-Share-Archiver/](ChatGPT-Share-Archiver/) | Local reading and XML archiving of public ChatGPT legacy shares and Codex snapshots | [AGENTS.md](ChatGPT-Share-Archiver/AGENTS.md) |

User-facing documentation is in each project's README.md. Update the table and root README when adding a project.

## Agent onboarding
1. Identify the target project; read its AGENTS.md and README.md.
2. Inspect source and tests on the current branch and check for stale documentation. Source and actual test results take precedence over documentation.
3. Restrict changes to the relevant project and, only when necessary, its workflow under .github/workflows/.
4. Run project tests. Distinguish offline tests, GitHub Actions builds, and live end-to-end verification.
5. Update AGENTS.md / README.md with changes, verification instructions and new limitations.

## Common constraints
- **Data safety:** Never commit raw chat XML/JSON archives, chat_archives/, cookies, credentials, proxy credentials, chat content, logs, private material or sensitive local paths. Public snapshots may still contain personal information; use de-identified test fixtures.
- **Compatibility and integrity:** Preserve existing features; account for legacy archives when changing storage formats. Never silently overwrite user files.
- **Build strategy:** Prefer existing project GitHub Actions and environments; avoid unrelated infrastructure or modifications to other projects.
- **Change discipline:** Diagnose first, minimize changes, add regression tests and provide reproducible build information.
- **License:** The root LICENSE applies unless a subproject explicitly states otherwise.

## New project template
A new <Project-Name>/AGENTS.md should cover purpose and scope, current status, module and entry-point index, key data flows and formats, run/test commands, CI and release process, external dependencies and network constraints, known limitations, troubleshooting, privacy, changes and next tasks. Base documentation on actual code; never speculate that a feature has been implemented.
