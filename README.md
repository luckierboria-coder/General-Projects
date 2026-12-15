# General-Projects

**Agent 统一管理入口：** [统一项目管理规范](PROJECT-MANAGEMENT.md) · [本仓库 AGENTS.md](AGENTS.md)。

个人通用软件与自动化工具的公共源码仓库，也是通用项目导航入口。项目相互隔离，不共享默认构建环境。

## 通用项目

| 项目 | 用途 | 文档与构建 |
| --- | --- | --- |
| [Personal Infinite Chat](https://github.com/luckierboria-coder/General-Projects/tree/feature/pic-chat-engine/Personal-Infinite-Chat/) | PIC1；本地持久化聊天、上下文与记忆；Local Agent 为文本提议 + 人工确认过渡实现，不是原生结构化 Tool Calling；Windows CI 已通过 | [Agent 指南](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/AGENTS.md) · [路线](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/ROADMAP.md) · [进度](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/PROGRESS.md) |
| [Personal Infinite Chat 2](https://github.com/luckierboria-coder/General-Projects/tree/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/) | PIC2；独立原生 Agent + MCP 实现；M0 审计完成，M1 基础架构开发中，尚未真实账号验收 | [Agent 指南](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/AGENTS.md) · [架构](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/ARCHITECTURE.md) · [进度](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/PROGRESS.md) |
| [ChatGPT Share Archiver](ChatGPT-Share-Archiver/) | HTML/JSON 离线归档，兼容旧 XML；项目 README 标注 v2.1.1 | [Agent 指南](ChatGPT-Share-Archiver/AGENTS.md) · [README](ChatGPT-Share-Archiver/README.md) · [Windows CI](.github/workflows/build-chatgpt-share-archiver.yml) |
| [m3u8-finder](m3u8-finder/) | 经授权的 HLS 资源发现与下载 GUI | [Agent 指南](m3u8-finder/AGENTS.md) · [README](m3u8-finder/README.md)；未配置独立 CI |
| [SpeakerAgent](https://github.com/luckierboria-coder/speaker-agent) | 声学目标驱动的扬声器工程设计工具 | 独立仓库；不复制源码 |

## 游戏项目（迁移中的分类）

| 项目 | 当前位置 |
| --- | --- |
| RimWorld Mod 与工具 | [Rimworld-Project](https://github.com/luckierboria-coder/Rimworld-Project) |
| Starfield Transmog Framework | [现有目录](Starfield-Transmog-Framework/) · [Agent 指南](Starfield-Transmog-Framework/AGENTS.md) · [CI](.github/workflows/test-starfield-transmog.yml) |
| [Fleet Carrier Command](https://github.com/luckierboria-coder/General-Projects/tree/feature/starfield-fleet-carrier-command-m0/FleetCarrierCommand) | `feature/starfield-fleet-carrier-command-m0` 分支，P0 探针/M0 设计；未编译或发布 |

Starfield 已归入游戏类，但其源码、分支和 CI 仍在原仓库；后续统一游戏仓库时再迁移，不在本轮重复复制源码。游戏仓库重命名、独立工程合并等属于尚未执行的结构调整。具体执行顺序与已核对的迁移对象见 [REPOSITORY-MIGRATION.md](REPOSITORY-MIGRATION.md)。

## Agent 工作方式

1. 先保护并检查当前工作区未提交修改，再 fetch 远端；阅读 [AGENTS.md](AGENTS.md)、统一项目管理规范、目标项目 AGENTS/README、活动分支、开放 PR 和测试。
2. 每个 Agent 使用独立分支；不得直接修改 main、项目交付分支或其他 Agent 的分支。所有成果通过 PR 合并。
3. 每个里程碑、暂停和交接都必须提交并 push；更新双语 PROGRESS.md，记录 commit、PR、CI、实际状态和下一步。Cloud Work 工作区不会自动同步其他 Agent 的提交。
4. 区分源码存在、编译、自动测试和实际运行结果；GitHub Actions 构建产物默认不入库。
5. 不提交聊天原始记录、Cookie、令牌、密钥、私人日志或第三方受限源码/资产。许可证见 [LICENSE](LICENSE)，子项目另有许可说明时遵循其说明。

---

# General-Projects — English

**Unified agent entry:** [Project management standard](PROJECT-MANAGEMENT.md) · [Repository AGENTS.md](AGENTS.md).

Public source repository and navigation entry for personal general software and automation. Projects are isolated and do not share a default build environment.

## General projects

| Project | Purpose | Documentation and build |
| --- | --- | --- |
| [Personal Infinite Chat](https://github.com/luckierboria-coder/General-Projects/tree/feature/pic-chat-engine/Personal-Infinite-Chat/) | PIC1; local persistent chat, context and memory; Local Agent is a text-proposal/manual-approval transition, not native structured Tool Calling; Windows CI passed | [AGENTS.md](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/AGENTS.md) · [Roadmap](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/ROADMAP.md) · [Progress](https://github.com/luckierboria-coder/General-Projects/blob/feature/pic-chat-engine/Personal-Infinite-Chat/PROGRESS.md) |
| [Personal Infinite Chat 2](https://github.com/luckierboria-coder/General-Projects/tree/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/) | PIC2; independent native Agent + MCP implementation; M0 audit complete, M1 foundation in progress, no live-account acceptance yet | [Agent guide](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/AGENTS.md) · [Architecture](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/ARCHITECTURE.md) · [Progress](https://github.com/luckierboria-coder/General-Projects/blob/agent/chatgpt/pic2-20261215-m0-m1/Personal-Infinite-Chat-2/PROGRESS.md) |
| [ChatGPT Share Archiver](ChatGPT-Share-Archiver/) | Offline HTML/JSON archives with legacy XML support; project README identifies v2.1.1 | [Agent guide](ChatGPT-Share-Archiver/AGENTS.md) · [README](ChatGPT-Share-Archiver/README.md) · [Windows CI](.github/workflows/build-chatgpt-share-archiver.yml) |
| [m3u8-finder](m3u8-finder/) | Authorized HLS discovery/download GUI | [Agent guide](m3u8-finder/AGENTS.md) · [README](m3u8-finder/README.md); no dedicated CI |
| [SpeakerAgent](https://github.com/luckierboria-coder/speaker-agent) | Acoustic-target-driven loudspeaker engineering | Standalone repository; do not duplicate source |

## Game projects (classification during migration)

| Project | Current location |
| --- | --- |
| RimWorld mods/tools | [Rimworld-Project](https://github.com/luckierboria-coder/Rimworld-Project) |
| Starfield Transmog Framework | [Existing directory](Starfield-Transmog-Framework/) · [Agent guide](Starfield-Transmog-Framework/AGENTS.md) · [CI](.github/workflows/test-starfield-transmog.yml) |
| [Fleet Carrier Command](https://github.com/luckierboria-coder/General-Projects/tree/feature/starfield-fleet-carrier-command-m0/FleetCarrierCommand) | feature/starfield-fleet-carrier-command-m0 branch; P0 probes/M0 design; not compiled or released |

Starfield belongs to the game category, but source, branches and CI remain in the original repository until a unified game repository migration; do not duplicate source now. Repository renaming and standalone-project consolidation have not been executed. See [REPOSITORY-MIGRATION.md](REPOSITORY-MIGRATION.md) for the sequence and verified inventory.

## Agent workflow

1. Preserve and inspect uncommitted work before fetching remote refs; read [AGENTS.md](AGENTS.md), the canonical project standard, target-project docs, active branches, open PRs and tests.
2. Each Agent uses an isolated branch; never edit main, a project delivery branch or another Agent's branch directly. Merge all contributions through PRs.
3. Commit and push every milestone, pause and handoff; update bilingual PROGRESS.md with commits, PRs, CI, actual status and next steps. Cloud Work task workspaces do not automatically sync commits from other Agents.
4. Distinguish source presence, compilation, automated tests and real runtime results; GitHub Actions artifacts are not committed by default.
5. Never commit raw chats, cookies, tokens, keys, private logs or restricted third-party source/assets. See [LICENSE](LICENSE); respect explicit subproject licenses.
