# 跨仓库项目管理入口

所有 Agent 在检索、接手、创建或迁移项目之前必须先读取 [统一项目管理规范](PROJECT-MANAGEMENT.md)。该文档是统一管理规范的唯一维护源；本仓库以下专属规则继续有效。若工作分支文档较旧，另行读取默认分支最新根导航，不盲目合并整个分支。

# AGENTS.md — General-Projects 仓库级导航

> 供 Codex、Claude Code、GitHub Copilot、其他 AI Agent 和自动化编程工具快速定位项目使用。语言：中文优先，代码标识保持原样。

## 仓库定位

本仓库是**多个相互独立的通用软件项目**的集合，不是一个共享运行时或单体应用。不要在仓库根目录假设存在统一的构建/测试命令。进入项目之后才选择相应流程。

## 当前项目

| 项目目录 | 项目简介 | 优先阅读 |
| --- | --- | --- |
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
