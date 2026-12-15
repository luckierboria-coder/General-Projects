# 项目管理规范（跨仓库统一入口）

版本：1.4 · 2026-12-15
适用：本账号下所有个人软件、游戏、工程研究及私有项目。本文是通用管理规范的唯一维护源；各仓库根 AGENTS.md 引用本文，子项目只补充专属规则。用户最新明确指令优先；不覆盖已冻结的专业需求、许可证或私有仓库保密规则。

## 1. 仓库归属

| 类型 | 规范归属 | 当前执行位置 |
| --- | --- | --- |
| 通用软件、Agent/Skill、自动化、工程研究 | General-Projects | General-Projects；已有独立工程按目录索引定位 |
| 游戏 Mod、游戏工具及原创实现 | Game-Projects | 暂以 Rimworld-Project 的 GAME-PROJECTS.md 为索引；已有项目继续原位置 |
| 私人、公司工作及非公开资料 | 私有工作仓库 | 仅经授权的私有仓库 |
| 私有技术研究、合法持有的受限参考 | 独立私有研究仓库 | 未建立时不得误放公开仓库或混入公司备份 |

Game-Projects 是拟定目标名称，不代表该仓库已存在。当前实际路径以各仓库 README、项目索引及远端分支为准。普通新增项目不另建仓库；特殊独立发行或隔离需求另行说明。公开仓库不得登记私人资料具体路径或复制私有内容。

## 2. 检索与接手（必须先做）

1. 连接 GitHub，读取实际可见仓库、默认分支、根 README.md/AGENTS.md、项目索引。
2. 搜索项目名、别名、历史名称及相关开发分支。代码索引不可用时遍历目录/分支；不能只查 main，也不能只依据聊天记忆。
3. 确认唯一权威源码位置：owner/repo、branch、path、当前 commit；读取项目 AGENTS、需求/路线、进度、README、源码和测试，核对最新 CI 与发布产物。
4. 文档冲突时区分用户冻结的目标与代码当前实现；实际构建证据优先于完成度描述。发现冲突要登记，不擅自恢复旧路线。
5. 已有项目在原权威路径继续。未查清是否存在时不新建同名目录、项目或重复分支。迁移中的旧入口只作导航，不作为第二条开发主线。

## 3. 新项目创建

- 先完成第 2 节检索与分类，确认目标仓库、命名、依赖、许可证及私密性；若已有同类通用模块，优先复用而非重复造轮子。
- 使用稳定英文项目目录名（建议 PascalCase 或 kebab-case），遵循现有仓库命名惯例。游戏类最终按游戏名/项目名分层；迁移未完成期间不擅自重排旧项目。
- 最小文档：项目根 README.md、AGENTS.md。非小型项目同时建立 ROADMAP.md、PROGRESS.md；有版本发布时建立 CHANGELOG.md。已有同功能文档允许复用，禁止为了模板复制相互矛盾的状态。
- 源码、测试、脚本、文档分别放在适合技术栈的目录（例如 src/、tests/、scripts/、docs/），不强制重构旧项目或创建空目录。
- README：用途、实际状态、安装/使用、测试/构建、限制、许可。AGENTS：入口、边界、必读文件、验证方式、禁止事项、接手方法。
- 创建/迁移后立即更新仓库根 README 或指定项目索引：项目名、分类、权威路径/分支、文档入口、验证状态；按需更新根 AGENTS 导航。

## 4. 开发与持续交接

### 4.1 对话成果必须进入 GitHub（强制）

- 任何会改变项目状态的成果都必须在同一工作阶段写回该项目的权威 GitHub 仓库：源码、测试、冻结需求、技术决策、规格、路线、进度、构建/验证结果和未完成事项。聊天只用于讨论和指令，不是唯一存档。
- 每完成一个可独立验收的里程碑，立即提交并推送；暂停、遇到阻塞或准备交接时，也必须把当前可保存状态和准确阻塞原因提交到 Agent 自己的分支。不得把未提交的聊天结论说成“已同步”。
- 即使没有代码变更，只要用户确认了会影响后续开发的决策，也要更新对应规格/决策记录和 PROGRESS.md；不要只更新聊天摘要。
- 提交必须包含必要的测试与双语管理文档。进度至少记录日期、修改内容、阶段状态、commit/PR、测试/CI 证据、限制和下一步。工作未完成时明确标为 WIP/未验证。
- 结束一个聊天或交给另一个 Agent 前，检查工作区和远端分支；确保所有已完成成果均已提交、推送并有可定位的 SHA/PR。若工具权限或网络导致无法推送，必须明确报告未同步的文件、差异和阻塞，不能声称已完成。

### 4.2 多 Agent 与 Cloud Work 分支隔离（强制）

- 每个 Agent/独立任务使用自己的分支，不直接在 `main`、项目权威交付分支或其他 Agent 的分支上修改。建议命名：`agent/<agent-id>/<project>-<YYYYMMDD>-<purpose>`。只有用户明确指定且确认不存在并发写入时，才可继续使用既有 Agent 分支。
- 开始前先检查当前工作区：`git status`、未提交 diff、当前分支和最近提交；再 fetch 远端并检查权威分支、开放 PR 和其他 Agent 的新提交。**不得为了同步而先执行 reset --hard、clean -fd、覆盖 checkout 或丢弃未提交修改。**
- 若工作区存在未提交内容，先在当前 Agent 的独立分支保存为 WIP commit，或以安全方式备份并记录；确认保存后再同步远端。若另一 Agent 已更新同一项目，先 fetch 并比较差异，不得假定 Cloud Work 工作区会自动刷新。
- Codex Cloud/Cloud Work 的任务工作区彼此隔离，GitHub 是跨 Agent 的共享持久化边界；其他 Agent 推送的提交不会自动出现在正在运行的旧任务中。每个任务开始时必须 fetch/pull 其目标分支，必要时在自己的分支上合并/变基；结束时提交、push 并创建 PR。
- 所有 Agent 变更通过 Pull Request 合入项目权威分支。合并前检查文件级差异、冲突、目标分支最新 SHA 和 CI；不得强推、重写他人历史或直接覆盖对方提交。冲突时在自己的分支逐项解决并保留双方有效改动；无法确定时暂停并报告，不得盲目合并。
- 通用 Codex Cloud 环境可供多个项目复用，不为 PIC 或其他单一项目另建专用环境。项目依赖优先由项目自身的锁文件、脚本和 CI 管理；未经用户批准，不修改共享环境的全局配置。
- PR 合并后再次更新 PROGRESS.md，记录最终合并 SHA 和 CI；仅创建分支、提交或 PR 不等于已合并。

- 聊天用于需求、决策和任务指令，GitHub 保存源码、冻结规格、进度、验证证据及可复现构建配置。优先使用现有 GitHub Actions/工具链，不擅自另建本地环境。
- 每一项改动限制在目标项目与必需 CI，使用明确 commit message；较大或风险性变更用独立分支，未验证不得声称已合并/发布。避免无关仓库级修改。
- 每个阶段完成、暂停或遇到阻塞时，在权威开发分支更新唯一进度文件（PROGRESS.md 或现有等价文档）：日期、目标、阶段、实际修改、关键 commit/PR、测试与 CI run、已知限制、下一步、未决事项。提交后报告实际 SHA/链接；不要求文件记录包含自身 commit SHA。
- 进度状态至少区分：规划、实现未验证、编译通过、自动测试通过、真实运行验证、用户验收。不得把源码存在、测试配置存在、模拟测试或 CI 编译等同于实际运行。
- 交接时给出可定位的 repo/branch/path/commit、必读文档、当前真实状态与下一步；不依赖聊天历史作为唯一存储。不得后台承诺未执行的工作。

## 5. 构建、测试及产物

- 优先复用现有 CI、锁定依赖及编译参考；变更前后检查回归。新增工作流限定项目触发路径，最小化权限，不存明文凭据。
- 记录命令、环境/目标版本、测试范围及失败；需要用户设备验证的明确列出。无法运行工具、触发 CI 或下载产物时如实报告。
- 可重建 EXE/DLL/ZIP 默认使用 Actions Artifacts 或明确的 Release 分发，不把大量中间产物、虚拟环境、缓存、日志入库；历史产物先审计，不擅自删除。
- 发布前核对许可证、依赖、第三方版权、敏感数据及版本；私有仓库并不自动赋予复制或分发权限。

## 6. 仓库迁移、清理与隐私

- 迁移前检查分支/标签/历史、开放 PR、CI 路径、构建引用、发布、依赖、许可证、备份/同步配置。先在目标验证完整性及 CI，再切换权威入口；保留源历史及可回滚路径。
- 不擅自删除分支、重写历史、强推、变更可见性、移动公司备份路径或永久删除原始文件。确需执行时明确范围、回滚及备份影响。
- 公开仓库仅存可公开源码和材料，不提交认证信息、私人聊天/日志、客户资料、未经授权第三方源码、原版游戏资产/程序集。私有研究和公司资料隔离；依法持有的材料按授权存储。
- 重复文件先通过哈希及用途核对，区分原始件、历史修订与可重建缓存。目录名相同或相似不是删除依据。

## 7. Agent 启动清单

每次新任务先检查工作区未提交修改，再 fetch 远端、定位项目分类与唯一权威路径，读取项目规则、冻结规格、最新进度和开放 PR；在自己的 Agent 分支工作，通过 PR 合并。完成后核对真实结果并更新进度/索引。仅完成检索或规划时明确标记，不声称已完成开发。根目录通用规范有变更时更新本文，不复制多份全文；其他根 AGENTS 保留入口链接和必要的仓库专属规则。

## 8. 双语文档规范（强制）

- 所有自有项目的管理类文档必须使用简体中文和英文，包括仓库及项目 AGENTS、README、项目索引、ROADMAP、PROGRESS、CHANGELOG、开发/实施计划、需求规格、交接、构建与测试指南、仓库管理规范、维护记录及自有 Skill 指南。新建与修改均适用，公开及私有仓库均适用。
- 默认同一 Markdown 文件内中文在前、英文在后，标明语言并保持标题、段落、表格、列表、约束、数值和状态一一对应；保留原路径及链接锚点。特别长或工具要求固定结构的文件可使用同目录互链的 .zh-CN.md / .en.md 配对，登记原文版本或 blob SHA；不得破坏 Skill YAML front matter 或机器解析格式。
- 双语须完整且语义等价，不允许仅翻译标题、摘要、最后一条进度，或把机器翻译占位当成完成。代码、命令、路径、标识符、SHA、版本号、日志、原始引文保持原样，必要时翻译说明而非原始数据。
- 每次变更同一提交同步更新两种语言，保留冻结需求和历史记录。发现不一致先核对用户确认的原始要求、原始文档及实际证据，不擅自改变项目内容。翻译不代表完成开发或测试。
- 既有单语文件逐步全译并登记实际覆盖与未完成项；活动开发分支优先，历史归档、第三方原始文档、许可证文本、原始数据、生成物、备份快照和专门语言资源保持原样，不改写历史；必要时另建双语说明。私有文档的翻译仍只能保存在原私有范围，不上传外部翻译服务或公开仓库。
- 检索/接手先核对双语状态；新增或修改管理文档时双语为验收项。未完成全译必须明确标注，不以摘要或添加语言标题冒充双语完成。

- 本轮整理的公开覆盖与待办见 [BILINGUAL-DOCS.md](BILINGUAL-DOCS.md)；私有仓库自行维护私有清单。

## 9. 强制统一逆向工程与反编译入口（REA）

- **强制适用范围：** 本账号下全部现有及未来公开/私有项目。凡任务涉及反编译、逆向工程、已发布二进制/程序集/字节码/打包程序分析、静态代码重建，或必须依据已发布产物确认实现的工作，必须先通过 [REA 共用环境](https://github.com/luckierboria-coder/Private-Project/tree/main/REA)。不再按游戏/软件项目区分，不为单个项目重复搭建平行反编译环境。
- **REA 是统一入口与编排层：** 按文件类型使用 REA 内置能力及其已配置 Provider（例如 .NET 的 REA + ILSpy、原生代码的 REA + Ghidra）。不允许未经批准直接绕过 REA 使用独立反编译工具。若格式不支持、Provider 缺失或宿主不兼容，先记录 capability_unavailable、错误和依赖缺口，评估将 Provider 纳入 REA；只有用户明确批准后才可采用例外方案，并保留例外原因及证据。
- **每次接手前必须读取：** REA/AGENTS.md、README.md、PROGRESS.md、VALIDATION-MATRIX.md，以及官方 reverse-engineer-anything Skill（当前 Agent 已安装时）。核对最新 CI、实际工具列表、工具 Schema、Provider/宿主可用性；不能把配置存在、doctor ready、工具可列出或 CI MCP 握手等同于目标格式已成功反编译。
- **普通源码阅读例外：** 若用户提供的是完整源码仓库，且问题可由现有源码直接回答，不需要反编译已发布产物，则直接检索源码，不必调用 REA。若源码与二进制行为/版本差异有关，则仍走 REA。
- **验证与证据：** 对每个目标记录来源/授权、版本、SHA-256、文件类型、REA 与 Provider 版本、宿主平台、实际调用、Evidence、覆盖范围、限制及未知项。区分元数据、字节码/IL、反编译重建、静态推断和真实运行事实。未经明确授权不得执行目标程序；不绕过许可、DRM、反作弊或访问控制。
- **结果与保密：** 受限第三方二进制、反编译源码和详细研究成果仅存于经授权的私有研究范围，不进入公开仓库；不得访问无关公司资料。公开仓库只提交有权公开的原创代码与文档。不能用合成夹具验收替代用户具体目标的项目级验证。
- **完整验收口径：** 依 [REA 能力验证矩阵](https://github.com/luckierboria-coder/Private-Project/blob/main/REA/VALIDATION-MATRIX.md) 区分 PASS、PARTIAL、NOT TESTED、UNAVAILABLE、FAIL。285 个工具可见不代表全部逐项通过；核心文件族至少有可重复实测，外部 Provider、macOS/ARM、真实 Agent Host 等缺口必须明示。




---

# Project Management Standard (Cross-Repository Canonical Entry)

Version: 1.4 · 2026-12-15
Scope: all personal software, games, engineering research and private projects under this account. This document is the single maintenance source for common management rules; each root AGENTS.md links here, while subprojects add only project-specific rules. The user's latest explicit instructions take precedence; this standard does not override frozen technical requirements, licenses or private-repository confidentiality rules.

## 1. Repository ownership

| Type | Intended home | Current working location |
| --- | --- | --- |
| General software, agents/skills, automation, engineering research | General-Projects | General-Projects; existing standalone projects are located through the index |
| Game mods, game tools and original implementations | Game-Projects | Use GAME-PROJECTS.md in Rimworld-Project for now; existing projects continue in place |
| Personal, company and non-public materials | Private work repository | Authorized private repositories only |
| Private technical research and lawfully held restricted references | Separate private research repository | Until established, do not place these in public repositories or company backups |

Game-Projects is a proposed name, not evidence that the repository exists. Actual locations follow repository READMEs, project indexes and remote branches. Ordinary new projects do not need new repositories; explain special independent distribution or isolation requirements separately. Never register detailed private-material paths or copy private content into public repositories.

## 2. Discovery and handoff (mandatory first)

1. Connect to GitHub and inspect visible repositories, default branches, root README.md/AGENTS.md files and project indexes.
2. Search project names, aliases, historical names and relevant development branches. If code indexing is unavailable, enumerate directories and branches; do not search only main or rely solely on chat memory.
3. Identify the sole authoritative source location: owner/repo, branch, path and current commit. Read project AGENTS, requirements/roadmap, progress, README, source and tests; check latest CI and release artifacts.
4. When documents conflict, distinguish user-frozen goals from current implementation. Actual build evidence takes precedence over completion claims. Record conflicts rather than arbitrarily reviving an obsolete plan.
5. Continue existing projects in their authoritative locations. Do not create duplicate directories, projects or branches before establishing whether a project exists. Old locations during migration are navigation pointers, not parallel development tracks.

## 3. New project creation

- Complete Section 2 discovery and classification first; establish the target repository, name, dependencies, license and privacy requirements. Reuse existing general-purpose modules instead of reinventing them.
- Use stable English directory names (PascalCase or kebab-case recommended) and respect repository conventions. Game projects ultimately follow game/project nesting; do not rearrange existing projects while migration is incomplete.
- Minimum documentation: project-root README.md and AGENTS.md. Non-small projects also need ROADMAP.md and PROGRESS.md; add CHANGELOG.md when releasing versions. Equivalent existing documents may be reused; do not duplicate contradictory status information merely to follow a template.
- Place source, tests, scripts and documentation in directories appropriate to the stack (e.g., src/, tests/, scripts/, docs/). Do not force legacy refactoring or create empty directories.
- README: purpose, actual status, installation/use, tests/build, limitations and license. AGENTS: entry points, boundaries, required reading, validation, prohibitions and handoff.
- Immediately update the root README or designated index after creation or migration: name, category, authoritative path/branch, documentation and verification status. Update root AGENTS navigation as necessary.

## 4. Development and continuous handoff

### 4.1 Conversation outcomes must be persisted to GitHub (mandatory)

- Every outcome that changes project state must be written to that project's authoritative GitHub repository in the same work phase: source, tests, frozen requirements, technical decisions, specifications, roadmap, progress, build/verification results and outstanding work. Chat is for discussion and instructions, not the sole record.
- Commit and push each independently reviewable milestone promptly. When pausing, blocked or handing off, commit the safely preservable state and exact blocker to the Agent's own branch. Never describe an uncommitted chat conclusion as synchronized.
- Even without code changes, a user-approved decision that affects future development must update the relevant specification/decision record and PROGRESS.md; do not update only the chat summary.
- Commits must include required tests and bilingual management docs. Progress must record at least date, changes, stage/status, commit/PR, test/CI evidence, limitations and next steps. Mark unfinished work as WIP/unverified.
- Before ending a chat or handing off to another Agent, inspect the worktree and remote branch. Ensure all completed outcomes are committed, pushed and addressable by SHA/PR. If permissions or network prevent pushing, report the unsynchronized files, diffs and blocker explicitly; never claim completion.

### 4.2 Multi-agent and Cloud Work branch isolation (mandatory)

- Each Agent/independent task uses its own branch. Do not edit `main`, the project's authoritative delivery branch or another Agent's branch directly. Suggested naming: `agent/<agent-id>/<project>-<YYYYMMDD>-<purpose>`. Reuse an existing Agent branch only when the user explicitly specifies it and concurrent writes are ruled out.
- Before work, inspect the current worktree: `git status`, uncommitted diffs, current branch and recent commits. Then fetch remote refs and inspect the authoritative branch, open PRs and commits from other Agents. **Never run reset --hard, clean -fd, an overwriting checkout or discard uncommitted changes merely to synchronize.**
- If the worktree has uncommitted changes, first save them as a WIP commit on the current Agent's own branch or back them up safely and record the location. Synchronize remote state only after preservation. If another Agent has updated the project, fetch and compare; never assume a Cloud Work workspace refreshes automatically.
- Codex Cloud/Cloud Work task workspaces are isolated. GitHub is the shared persistence boundary across Agents; commits pushed by another Agent do not automatically appear in an already-running task. Each task must fetch/pull its target branch at startup and merge/rebase updates into its own branch when needed; at handoff, commit, push and open a PR.
- All Agent changes enter the project's authoritative branch through Pull Requests. Before merging, inspect file-level diffs, conflicts, the latest target SHA and CI. Never force-push, rewrite another Agent's history or overwrite their commits. Resolve conflicts item by item on your own branch while preserving valid changes from both sides. If intent is unclear, pause and report instead of blindly merging.
- The shared Codex Cloud environment may serve multiple projects; do not create a PIC-only or other single-project environment. Manage project dependencies through project lockfiles, scripts and CI. Do not change shared global environment configuration without user approval.
- After a PR is merged, update PROGRESS.md again with the final merge SHA and CI. Creating a branch, commit or PR does not mean the work has been merged.

- Use chat for requirements, decisions and task instructions; GitHub stores source, frozen specifications, progress, validation evidence and reproducible build configurations. Prefer existing GitHub Actions/toolchains; do not arbitrarily set up a separate local environment.
- Limit each change to the target project and necessary CI; use clear commit messages. Use separate branches for substantial or risky changes. Do not claim merging or release without verification; avoid unrelated repository changes.
- At each completed phase, pause or blocker, update the sole progress document (PROGRESS.md or equivalent) on the authoritative development branch: date, goal, stage, actual changes, key commits/PRs, tests and CI runs, known limitations, next steps and open issues. Report actual SHAs/links after committing; the document need not include its own commit SHA.
- Distinguish at least planning, implemented but unverified, compiled, automated tests passed, real runtime verified, and user accepted. Source presence, test configuration, simulations and CI compilation are not equivalent to real runtime validation.
- Handoff must provide repo/branch/path/commit, required reading, actual current state and next steps. Never rely on chat history as the only record or promise unperformed background work.

## 5. Builds, tests and artifacts

- Prefer existing CI, pinned dependencies and compilation references; check regressions before and after changes. New workflows must scope trigger paths, minimize permissions and avoid plaintext credentials.
- Record commands, environment/target versions, test scope and failures. Identify checks requiring the user's device. Report unavailable tooling, CI triggering or artifact downloads honestly.
- Distribute reproducible EXE/DLL/ZIP files through Actions Artifacts or designated Releases by default. Do not commit large intermediate outputs, virtual environments, caches or logs. Audit historical artifacts before deleting anything.
- Before release, verify licenses, dependencies, third-party copyrights, sensitive data and versions. Private repositories do not automatically confer reproduction or distribution rights.

## 6. Repository migration, cleanup and privacy

- Before migration inspect branches/tags/history, open PRs, CI paths, build references, releases, dependencies, licenses and backup/sync configuration. Verify target integrity and CI before switching the authoritative entry point; retain source history and a rollback path.
- Do not arbitrarily delete branches, rewrite history, force-push, change visibility, move company backup paths or permanently delete original files. When necessary, specify scope, rollback and backup impact.
- Public repositories contain only publishable code/materials. Do not commit credentials, private chats/logs, customer information, unauthorized third-party source, original game assets or assemblies. Separate private research from company materials; store lawfully held materials within authorization.
- Verify duplicates by hashes and purpose; distinguish originals, historical revisions and reproducible caches. Similar names are not grounds for deletion.

## 7. Agent startup checklist

For each task, first preserve and inspect uncommitted work, fetch remote refs, locate the category and sole authoritative path, and read project rules, frozen specifications, latest progress and open PRs. Work on your own Agent branch and merge through a PR. Verify actual results and update progress/indexes afterward. Mark discovery or planning as such; do not claim development completion. Update this canonical document for common rules rather than duplicating it; other root AGENTS retain links and repository-specific rules.

## 8. Bilingual documentation standard (mandatory)

- All first-party project management documents must be available in Simplified Chinese and English, including repository/project AGENTS, README, project indexes, ROADMAP, PROGRESS, CHANGELOG, development/implementation plans, requirements specifications, handoff documents, build/test guides, repository standards, maintenance records and first-party Skill guides. This applies to creation and modification, in public and private repositories.
- By default, put Chinese first and English second in the same Markdown file, label both languages and maintain matching headings, paragraphs, tables, lists, constraints, values and statuses. Preserve original paths and link anchors. Exceptionally long or tool-structured documents may use cross-linked .zh-CN.md / .en.md companions in the same directory, recording source revision or blob SHA; preserve Skill YAML front matter and machine-readable formats.
- Both languages must be complete and semantically equivalent. Translating only headings, summaries or the latest progress entry, or using machine-translation placeholders, does not qualify. Preserve code, commands, paths, identifiers, SHAs, version numbers, logs and original quotations; translate explanatory text when needed, not raw data.
- Synchronize both languages in the same commit for each change, preserving frozen requirements and historical records. Resolve discrepancies using the original user-approved requirements, source document and actual evidence; do not change project content arbitrarily. Translation does not establish development or test completion.
- Fully translate existing monolingual documents progressively, tracking actual coverage and outstanding items; prioritize active development branches. Preserve historical archives, third-party original documents, license texts, raw data, generated outputs, backup snapshots and language-specific resources without rewriting history; add separate bilingual explanations if necessary. Private translations stay within the original private scope; do not upload them to external translation services or public repositories.
- Check bilingual status during discovery and handoff. Bilingual completeness is an acceptance criterion for new or modified management documents. Explicitly mark incomplete translation; do not present summaries or language headings as completed bilingual documents.
- See [BILINGUAL-DOCS.md](BILINGUAL-DOCS.md) for public translation coverage and outstanding work; maintain private registers within their respective private repositories.

## 9. Mandatory unified reverse-engineering and decompilation entry (REA)

- **Mandatory scope:** All existing and future public/private projects under this account. Any task involving decompilation, reverse engineering, shipped binaries/assemblies/bytecode/packaged-application analysis, static code reconstruction, or implementation research that depends on shipped artifacts must first route through the [shared REA environment](https://github.com/luckierboria-coder/Private-Project/tree/main/REA). This applies across games and software; do not build parallel per-project decompilation environments.
- **REA is the unified entry and orchestration layer:** Select REA built-in capabilities and configured providers by target format (for example REA + ILSpy for .NET, REA + Ghidra for native code). Do not bypass REA with standalone decompilers without approval. If a format is unsupported, a provider is missing or the host is incompatible, record capability_unavailable, the error and dependency gap, then assess integrating the provider into REA. An exception requires explicit user approval and a recorded rationale/evidence.
- **Required handoff reading:** Before each task read REA/AGENTS.md, README.md, PROGRESS.md, VALIDATION-MATRIX.md and the official reverse-engineer-anything Skill (when installed in the current agent). Check latest CI, actual tool list and schemas, provider/host availability. Configuration presence, doctor readiness, tool enumeration or a CI MCP handshake does not prove successful decompilation of the target format.
- **Ordinary source-reading exception:** If the user supplies a complete source repository and the question can be answered directly from source without decompiling a shipped artifact, inspect source normally without invoking REA. If source-vs-binary behavior or version differences matter, route through REA.
- **Validation and evidence:** For every target record provenance/authorization, version, SHA-256, file type, REA/provider versions, host platform, actual invocation, Evidence, coverage, limitations and unknowns. Distinguish metadata, bytecode/IL, reconstructed decompilation, static inference and runtime facts. Never execute a target without explicit authorization; do not bypass licensing, DRM, anti-cheat or access controls.
- **Outputs and confidentiality:** Keep restricted third-party binaries, decompiled source and detailed research results only in authorized private research scope, never public repositories; do not inspect unrelated company materials. Public repositories may contain only original code and documentation authorized for publication. Synthetic-fixture acceptance never replaces project-level validation of a user's actual target.
- **Full acceptance criteria:** Use the [REA capability validation matrix](https://github.com/luckierboria-coder/Private-Project/blob/main/REA/VALIDATION-MATRIX.md) to distinguish PASS, PARTIAL, NOT TESTED, UNAVAILABLE and FAIL. Visibility of 285 tools does not mean every tool passed individually; core file families need reproducible execution tests, and gaps in optional providers, macOS/ARM and real Agent Hosts must be explicit.
