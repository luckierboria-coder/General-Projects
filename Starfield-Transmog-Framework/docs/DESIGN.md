# 架构决策（M0）

- 输入样例：用户提供的 Transmog v1（单个 `xoxTransmog.esm`；静态 ARMO/ARMA/OMOD/COBJ 记录）。
- 目标：只改变外观，保留所有已装备物品属性、传奇改件以及 2024 年后品质/X-Tech 系统。
- 优先原创独立兼容插件；不得静默替换或重新分发原作者 ESM。
- 核心数据关系：源物品 ARMO、显示附加部件/模型 ARMA、皮肤 OMOD、工作台 COBJ 及材质变体。
- 新 DLC 资产须从用户安装的主文件记录中检查；不得编造 FormID 或假设网格兼容。
- 第三方太空服与普通服装是不同兼容问题。VCO/Zone79 身体槽位、形变数据、性别和鞋履须测试。
- 目前只读解析器不是 ESM 写入器、xEdit 替代品或可玩功能的证据。
- 未来可选：以 Spriggit 管理文本源码，或以 Mutagen.Bethesda.Starfield 生成记录，前提是验证无损往返。

## M1 证据及约束（2026-11-23）

原上传插件：136 条完整原版 ARMO 覆盖；305 条自有 ARMA 新增；136 条 OMOD；136 条 COBJ 配方。ARMO 覆盖中有 15,162 条穿戴模型索引链接，其中 14,708 条引用 0x01 本地附加部件 FormID。所有此类附加部件均存在，COBJ 创建的本地 OMOD 目标可解析。ESM 唯一主文件为 Starfield.esm。

`compat_audit.py` 可选地将这些 ARMO 非模型负载与用户实际安装的 Starfield.esm 比较。它刻意排除模型索引对，标记其他差异子记录类型供 SF1Edit 审核。不尝试解释或合并不透明组件数据。旧完整记录副本可能覆盖新品质相关变更，但未与安装主文件比较和游戏测试前不能确认根因。

---

# Architecture decisions (M0)

- Input example: user-provided Transmog v1 (single `xoxTransmog.esm`; static ARMO/ARMA/OMOD/COBJ records).
- Objective: appearance-only change, preserving all equipped item statistics, legendary mods and post-2024 quality/X-Tech systems.
- Prefer original standalone compatibility plugin; do not silently replace or redistribute original author's ESM.
- Core data relationships: source item ARMO, displayed addon/model ARMA, skin OMOD, workbench COBJ and any material variants.
- New DLC assets must be inspected from user's installed master records; do not invent FormIDs or assume mesh compatibility.
- Third-party spacesuits and ordinary clothing are separate compatibility problems. VCO/Zone79 body slots, morph data, gender and footwear require testing.
- Current read-only parser is not an ESM writer, xEdit replacement, or evidence of playable functionality.
- Future option: Spriggit for text sources or Mutagen.Bethesda.Starfield for generated records, conditional on lossless round-trip validation.

## M1 evidence and constraint (2026-11-23)

Original uploaded plugin: 136 complete base-game ARMO overrides; 305 own ARMA additions; 136 OMODs; 136 COBJ recipes. 15,162 worn-model index links appear in those ARMO overrides, of which 14,708 reference 0x01 local addon FormIDs. Every such addon exists, and COBJ-created local OMOD targets resolve. The ESM's sole master is Starfield.esm.

\`compat_audit.py\` optionally compares the non-model payloads of these ARMO records against **the user's actually installed** Starfield.esm. It deliberately excludes the model-index pairs and flags all other divergent subrecord types for SF1Edit review. It does not attempt to interpret or merge opaque component data. Older complete record copies may shadow newer quality-related changes, but the root cause has not been established without comparing against installed masters and testing in-game.
