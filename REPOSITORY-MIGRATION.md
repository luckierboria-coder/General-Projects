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

---

# Repository consolidation — migration checklist

2026-12-14: logical classification and common standards are in place. Physical migration below has not occurred. This document does not replace [PROJECT-MANAGEMENT.md](PROJECT-MANAGEMENT.md).

## Verified migration inventory

| Project | Authoritative source | Proposed target | Constraints |
| --- | --- | --- | --- |
| Starfield Transmog Framework | General-Projects / main / Starfield-Transmog-Framework | Game-Projects / Starfield/Transmog-Framework | Preserve MIT license for original code and GPL-3.0-only for C# BuildProbe; relocate CI paths, README and build references |
| Fleet Carrier Command | General-Projects / feature/starfield-fleet-carrier-command-m0 / FleetCarrierCommand | Game-Projects / dedicated FCC branch / Starfield/FleetCarrierCommand | Source head verified as 19e700a2a4074a620af9f5db6e448ab3e6a8b9f4; absent from main, so main-only migration is insufficient; no dedicated CI, P0 probes uncompiled |
| RimWorld projects | Rimworld-Project / existing branches | Same repository renamed Game-Projects (proposed) | Many development/archive branches, CI, PRs, artifacts and external links; retain paths until targeted validation before nesting |
| SpeakerAgent | speaker-agent / main | General-Projects general engineering category | Retain independent repository/CI/release boundaries for now; root LICENSE is MIT, but README says no license selected; reconcile rather than relicense arbitrarily |

General-Projects had two branches, no open PRs and no Releases; speaker-agent had main, no open PRs and no Releases. Tag queries were rejected; tags remain unverified. Historical Actions evidence: Transmog static checks run 45093736655 success; SpeakerAgent M0 checks run 49200325575 success; Archiver Windows EXE run 48943462827 success. These read historical conclusions do not prove migration, in-game validation or physical simulation acceptance.

## Sequence and acceptance

1. Prefer renaming existing Rimworld-Project to Game-Projects to retain repository ID, branches and history. Verify GitHub redirects, remote addresses, CI, open PRs, releases and download links. Do not first move all RimWorld directories.
2. Inspect source branches, tags, licenses, required file trees and SHAs; use history-preserving Git migration (e.g. path-filtered history on an isolated migration branch). Do not indiscriminately merge all General-Projects history into the game repository. Do not overwrite current projects; keep FCC on a dedicated branch.
3. Migrate Transmog's independent workflow, adjusting triggers and working-directory consistently; retain Python 3.12 regression tests and .NET 9 BuildProbe dependency verification. For FCC verify source tree, docs and history only; mark uncompiled until a Creation Kit build environment exists.
4. Compare inventories, hashes, history and licenses; switch authoritative entries only after successful target CI and no unintended differences. Old locations become migration notes or read-only history, not parallel development tracks. Retain rollback paths before retiring source branches/paths.
5. Keep SpeakerAgent standalone for now. If only two public repositories are ultimately needed, separately migrate its package structure, history, CI and license; verify original install/test commands before deciding to archive the old repository.
6. Follow private repository rules for private migration; do not record specific private files, paths or content publicly.

## Blockers

Current GitHub Connector lacks repository creation/renaming, complete git clone/filter-repo/push execution and direct manual workflow dispatch. Do not claim physical consolidation without an external environment completing repository administration and history migration. Do not create empty replacement source, delete original paths/branches, change visibility or rewrite history.

## Next steps

First rename the repository and establish a private research repository if the target structure is adopted; confirm visibility and write permission, then follow the above sequence. Update actual locations in the common standard and root indexes afterward. Both General-Projects and Rimworld-Project game indexes currently register both Starfield projects.
