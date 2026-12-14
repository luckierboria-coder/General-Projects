# General-Projects

**Agent 统一管理入口：** [统一项目管理规范](PROJECT-MANAGEMENT.md) · [本仓库 AGENTS.md](AGENTS.md)。

个人通用软件与自动化工具的公共源码仓库，也是通用项目导航入口。项目相互隔离，不共享默认构建环境。

## 通用项目

| 项目 | 用途 | 文档与构建 |
| --- | --- | --- |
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

1. 先阅读 [AGENTS.md](AGENTS.md)，再阅读目标项目的 AGENTS.md、README、活动分支和测试。
2. 仅修改目标项目及必要的工作流；新增通用项目创建独立目录及项目文档，并同步本索引。
3. 区分源码存在、编译、自动测试和实际运行结果；GitHub Actions 构建产物默认不入库。
4. 不提交聊天原始记录、Cookie、令牌、密钥、私人日志或第三方受限源码/资产。许可证见 [LICENSE](LICENSE)，子项目另有许可说明时遵循其说明。
