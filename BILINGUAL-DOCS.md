# 双语文档整理记录 / Bilingual documentation coverage
日期 / Date: 2026-12-14

## 中文

依据 [项目管理准则](PROJECT-MANAGEMENT.md) 第8节。此清单记录实际已提交的翻译，而非全仓库完成声明。以下数量为本轮已修改的原有文件，不含本清单等新建管理记录。

| 仓库 / 分支 | 本轮完成 | 未完成或范围限制 |
|---|---:|---|
| General-Projects / main | 15 | 本轮盘点的原有 Markdown 全部已双语化 |
| General-Projects / feature/starfield-fleet-carrier-command-m0 | 9 | FCC 项目7份及分支根导航2份；该旧分支其他项目副本不作为独立权威文档 |
| speaker-agent / main | 16 | 本轮盘点的原有 Markdown 全部已双语化 |
| Rimworld-Project / main | 26 | 仍有长篇进度、路线、技术说明和历史版本记录；活动开发分支另需核对 |
| Private-Project / main | 8 | 私有详细记录保存在该私有仓库 |
| 合计 | 74 | 未完成全账户范围 |

已确认的分支提交检查点：General main 0d33ccf746f8d11105970bf30d3e075eee501484；FCC 433c605b0461d635771a9bd5c8eaa65dc89158a5；speaker-agent 49a6e135c2ed9d1920e09d9fa8771529acb0ec8c；Rimworld b380451831a92dea1978838ed817c87569d6091a。已回读远端树；检查点不证明编译、运行或独立语言审校通过。

### RimWorld 已完成（main）
- 根 AGENTS.md、README.md、GAME-PROJECTS.md。
- RVTS/AGENTS.md、DEVELOPMENT.md、README.md、data/IMPORT.md、data/SOURCES.md、knowledge/reference-observations.md；ci/rw17/README.md；.agents/skills/rimworld-art-studio/SKILL.md。
- 以下项目 README.md：CommonSense-Performance-1.6、FPS-RimThreaded-1.5-Backport、Ideology-Delete-UI-1.5、MO-Coinage-Silver-Currency-1.5、MO-Recycle-Only-1.5、MOOWC、Mrd-Bedless-Lovin-1.5-Backport、PUAH-1.5-Queue-Hotfix-V5.2.1、PUAH-1.5-Queue-Hotfix（含 BuildRefs/README.md）、SMF-Offscreen-Capture-Guard-1.6、WD-MO-ProductionExpansion、WTL-Final-Guard-1.5、DBH-Animal-Portable-Water。
- MedievalVehicle-RealDraftAnimals/TEXTURE-SPEC.md。

### 待办
1. 优先完整翻译 MFSF 的开发路径.md、CSM 的 DEVELOPMENT-ROADMAP.md、SaveAnalyzer/README.md、docs/NORMALIZED-SAVE-DATA-MODEL.md、docs/PROGRESS.md；MedievalVehicle-RealDraftAnimals 的 DEVELOPMENT.md 和 AUDIT-v0.1.7.md。以权威活动分支最新原文为准。长文可建立双语互链伴随文件，记录原文 SHA，逐段完整翻译。
2. 核对 ReferenceSets 的三份说明、RimMT/README.md 及各版本 NOTES；核查其是否为现行自有管理文档、不可变历史记录或第三方原文。上游原始 Skill 和 NOTICE 不擅改，必要时另附译文。
3. 核对活动分支（如 feature/medieval-stealth-framework-1.7、feature/csm-m1-save-analyzer、feature/rimmt-v0.4-path-job-burst、medieval-real-draft-animals-v01、hd-spike-optimizer、feature/wd2-fow-visuals）以及其他实际在用分支。不要仅凭 main 宣布项目完成，不要为翻译合并旧分支。
4. 私有范围的待办在私有仓库内记录，不向公开仓库复制私有路径或内容。

每次继续整理前重新读取实际分支和 blob SHA，防止覆盖其他 Agent 的最新进度。只在完整双语内容提交后更新覆盖状态；不把英文摘要或双语标题当成全译。归档、许可证、上游原文、原始数据和生成物按准则保留。

---

## English

Governed by section 8 of [PROJECT-MANAGEMENT.md](PROJECT-MANAGEMENT.md). This register records actual committed translations, not account-wide completion. Counts refer to existing files changed in this pass, excluding newly created management registers.

| Repository / branch | Completed this pass | Outstanding or scope limitation |
|---|---:|---|
| General-Projects / main | 15 | All pre-existing Markdown files inventoried in this pass are bilingual |
| General-Projects / feature/starfield-fleet-carrier-command-m0 | 9 | Seven FCC files and two branch-root navigation files; other projects' copies on the old branch are not independent authoritative documents |
| speaker-agent / main | 16 | All pre-existing Markdown files inventoried in this pass are bilingual |
| Rimworld-Project / main | 26 | Long progress records, roadmaps, technical guides and historical version notes remain; audit active branches separately |
| Private-Project / main | 8 | Detailed register stays inside the private repository |
| Total | 74 | Account-wide scope remains incomplete |

Verified branch commit checkpoints: General main 0d33ccf746f8d11105970bf30d3e075eee501484; FCC 433c605b0461d635771a9bd5c8eaa65dc89158a5; speaker-agent 49a6e135c2ed9d1920e09d9fa8771529acb0ec8c; Rimworld b380451831a92dea1978838ed817c87569d6091a. Remote trees were read back. Checkpoints do not establish compilation, runtime validation or independent linguistic review.

### RimWorld completed (main)
- Root AGENTS.md, README.md and GAME-PROJECTS.md.
- RVTS/AGENTS.md, DEVELOPMENT.md, README.md, data/IMPORT.md, data/SOURCES.md, knowledge/reference-observations.md; ci/rw17/README.md; .agents/skills/rimworld-art-studio/SKILL.md.
- README.md for CommonSense-Performance-1.6, FPS-RimThreaded-1.5-Backport, Ideology-Delete-UI-1.5, MO-Coinage-Silver-Currency-1.5, MO-Recycle-Only-1.5, MOOWC, Mrd-Bedless-Lovin-1.5-Backport, PUAH-1.5-Queue-Hotfix-V5.2.1, PUAH-1.5-Queue-Hotfix (including BuildRefs/README.md), SMF-Offscreen-Capture-Guard-1.6, WD-MO-ProductionExpansion, WTL-Final-Guard-1.5 and DBH-Animal-Portable-Water.
- MedievalVehicle-RealDraftAnimals/TEXTURE-SPEC.md.

### Outstanding
1. Prioritize complete translation of MFSF's 开发路径.md; CSM's DEVELOPMENT-ROADMAP.md, SaveAnalyzer/README.md, docs/NORMALIZED-SAVE-DATA-MODEL.md and docs/PROGRESS.md; MedievalVehicle-RealDraftAnimals' DEVELOPMENT.md and AUDIT-v0.1.7.md. Use latest originals on authoritative active branches. Long documents may use cross-linked language companions with source SHA, translating each section in full.
2. Inspect the three ReferenceSets guides, RimMT/README.md and version NOTES, determining whether they are current first-party management docs, immutable historical records or third-party originals. Preserve upstream Skill and NOTICE originals; add separate translations if appropriate.
3. Audit active branches such as feature/medieval-stealth-framework-1.7, feature/csm-m1-save-analyzer, feature/rimmt-v0.4-path-job-burst, medieval-real-draft-animals-v01, hd-spike-optimizer and feature/wd2-fow-visuals, plus any other active branches. Never declare completion from main alone or merge obsolete branches merely to translate.
4. Track private outstanding items within private repositories; never copy private paths or content publicly.

Before resuming, reread actual branches and blob SHAs to avoid overwriting other agents' latest progress. Update coverage only after complete bilingual content is committed. English summaries and bilingual headings do not qualify. Preserve archives, licenses, upstream originals, raw data and generated outputs as required by the policy.
