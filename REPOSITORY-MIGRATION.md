# 仓库整合 — 迁移执行清单

2026-12-14：逻辑分类与统一规范已落实。以下物理迁移尚未执行。此文不替代 [PROJECT-MANAGEMENT.md](PROJECT-MANAGEMENT.md)。

## 已核对的迁移对象

| 项目 | 权威源 | 目标（拟） | 迁移限制 |
| --- | --- | --- | --- |
| Starfield Transmog Framework | General-Projects / main / Starfield-Transmog-Framework | Game-Projects / Starfield/Transmog-Framework | 保留 MIT 原创代码许可及 C# BuildProbe GPL-3.0-only 专属许可；重定位 CI 路径、README 与构建引用 |
| Fleet Carrier Command | General-Projects / feature/starfield-fleet-carrier-command-m0 / FleetCarrierCommand | Game-Projects / 独立 FCC 开发分支 / Starfield/FleetCarrierCommand | 源分支头核对为 19e700a2a4074a620af9f5db6e448ab3e6a8b9f4；项目不在 main，不可仅迁移 main；无专用 CI，P0 探针未编译 |
| RimWorld 项目 | Rimworld-Project / 各既有分支 | 同一仓库改名为 Game-Projects（拟） | 多开发及归档分支、CI、PR、产物和外部链接；先保留目录，待专项验证再分层 |
| SpeakerAgent | speaker-agent / main | General-Projects 的通用工程类别 | 暂保留独立仓库与 CI/发行边界；根 LICENSE 为 MIT，但 README 仍称未选择许可，先核对而非擅自重授权 |

源仓库 General-Projects 盘点到两个分支、无开放 PR、无 Release；speaker-agent 盘点到 main、无开放 PR、无 Release。标签查询接口被拒绝，标签未核实。现有 Actions 证据：Transmog 静态检查 run 45093736655 success；SpeakerAgent M0 checks run 49200325575 success；Archiver Windows EXE run 48943462827 success。此处仅记录已读取的历史运行结论，不证明迁移成功或游戏/物理仿真已验收。

## 顺序和验收

1. 首选将现有 Rimworld-Project 直接改名为 Game-Projects，保留仓库 ID、原分支和历史；核查 GitHub 重定向、远程地址、已有 CI、开放 PR、发布与下载链接。不要先移动全部 RimWorld 目录。
2. 完整检查源分支、标签、许可、需要迁移的文件树及其 SHA，使用保留历史的 Git 迁移流程（例如在隔离迁移分支按路径提取历史）；不要把整个 General-Projects 历史无选择并入游戏仓库。目标分支不覆盖当前游戏项目，FCC 保留独立开发分支。
3. 迁移 Transmog 的独立工作流，路径触发和 working-directory 统一修改；保留 Python 3.12 静态回归及 .NET 9 BuildProbe 依赖核验。FCC 仅核对源树、文档与历史，未建立 Creation Kit 编译环境则明确标为未编译。
4. 比较文件清单、哈希、历史和许可；目标 CI 成功且不存在无意差异后，切换根索引和项目文档的权威入口。源位置仅作迁移说明或保留只读历史，不允许双边同时继续开发。旧路径/分支退役前保留回滚路径。
5. SpeakerAgent 暂保留独立工程。若最终只需两个公开仓库，另行迁移其包结构、历史、CI 和许可，验证原有安装/测试命令后才决定是否归档旧仓库。
6. 私有资料迁移按私有仓库自身规则执行，不在公开仓库记录具体私有文件、路径或内容。

## 阻塞

当前 GitHub Connector 不提供新建/重命名仓库、完整 git clone/filter-repo/push 执行或直接手动触发工作流的接口。未通过外部环境完成仓库管理与历史迁移前，不声称完成物理整合。不创建空的替代源码、不删除原目录或分支、不改变可见性、不重写历史。

## 下一步

先完成仓库改名与私有研究仓库建立（若用户采纳该目标结构）；确认可见及写权限后按上述顺序实施。之后更新统一管理规范与根索引中的实际位置。当前 General-Projects 和 Rimworld-Project 的游戏索引均已登记两个 Starfield 项目。
