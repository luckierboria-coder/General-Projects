# Starfield Transmog Framework

面向 **Starfield** 原生 Skin/OMOD 装备外观系统的开源开发工具。

**当前阶段：M0（初始工程及只读分析）。尚非可玩 Mod，也未生成已编译 ESM。**

## 目标

- 保留实际装备的防御、重量、传奇效果、品质/X-Tech 进度及特长。
- 通过原生 Skin/OMOD 机制改变可见太空服、头盔与推进背包外观。
- 扩展至 Shattered Space / Terran Armada，再单独适配第三方模型（尤其 Zone79）。
- 尽可能保持 VCO 身体形变、网格与装备槽兼容。
- 建立可复现插件构建流程；验证后再公布可下载 ESM。

## 已核验源清单

用户提供的 Transmog 1.0.0 压缩包仅含 `Data/xoxTransmog.esm`，没有 DLL、Papyrus 脚本或附带网格。只读检查结果：

| 记录 | 数量 |
|---|---:|
| ARMO | 136 |
| ARMA | 305 |
| OMOD | 136 |
| COBJ | 136 |
| TES4 | 1 |

唯一声明主文件：`Starfield.esm`。见 [source-structure.json](reference/source-structure.json)。

这证明其采用纯记录架构，**不证明**兼容当前 DLC/品质升级或任意第三方服装。

## 本地使用

要求 Python 3.12+；所有 Bethesda 与第三方二进制均保留在本公开仓库之外。

~~~powershell
cd Starfield-Transmog-Framework
py -3 -m unittest discover -s tests -v
py -3 tools/esm_inspect.py "D:\Mods\Transmog-10692-v1-0-0-1721772898.zip" --out out\source-inspection.json
~~~

阅读 [环境配置](docs/SETUP.md)、[架构](docs/DESIGN.md) 与 [里程碑](docs/ROADMAP.md)。

## 构建与署名

GitHub Actions 目前进行静态测试，不编译/序列化 ESM。未来经 Starfield 记录往返验证后，可使用 Mutagen.Bethesda.Starfield 和/或 Spriggit 构建。

原版 [Spacesuit Transmogrification (Nexus 10692)](https://www.nexusmods.com/starfield/mods/10692) 及作者二进制不重新分发。分发修改后的原始记录/资源前取得许可，优先洁净室原创兼容插件。

仓库 [LICENSE](../LICENSE) 适用于此处原创代码，并不授予第三方资产权利。

## M1 兼容性审计（已实现；只读）

不使用已安装游戏文件审计 2024 Transmog 插件：

~~~powershell
py -3 tools/compat_audit.py "D:\Downloads\Transmog-10692-v1-0-0-1721772898.zip" --out out\source-audit.json
~~~

检查过时记录覆盖时，使用当前安装的 `Starfield.esm` 本地运行：

~~~powershell
py -3 tools/compat_audit.py "D:\Downloads\Transmog-10692-v1-0-0-1721772898.zip" --current-master "C:\Program Files (x86)\Steam\steamapps\common\Starfield\Data\Starfield.esm" --out out\current-master-diff.json
~~~

检查器核对 136 条被覆盖 ARMO 的非模型字段字节差异，验证新增 ARMA 链接和 COBJ→OMOD 目标，生成本地 JSON 报告。这不是 ESM 补丁器；主文件差异本身不证明 X-Tech 问题。编辑前在 SF1Edit 审核候选字段。插件 ZIP、安装主文件和报告留在本地，不上传 GitHub。

用户提供原版含 51 条太空服、44 条头盔、41 条背包覆盖，15,162 条 INDX/MODL 模型链接（14,708 条指向新增本地附加部件）。未发现悬空的本地 ARMA 或 OMOD 配方链接。

## 云构建工具链初始配置

见 [固定版本 .NET 9 + BuildKit + Spriggit 工具链](docs/TOOLCHAIN.md)。
C# 构建探针位于 `toolchain/BuildProbe/`；CI 编译它但不生成实际幻化 ESM。完整比较 Starfield 1.16.244 字段仍需匹配主文件记录。公开 1.16.244 记录类型参考仅是汇总元数据。

---

# Starfield Transmog Framework

Open-source development tools for a **Starfield** equipment appearance system using native Skin / OMOD records.

**Current stage: M0 (bootstrap and read-only analysis). Not yet a playable mod or a compiled ESM.**

## Goals

- Keep the actual equipped item's defense, weight, legendary effects, quality / X-Tech progression, and perks intact.
- Change visible spacesuit, helmet, and boost-pack appearances via native Skin/OMOD mechanisms.
- Expand to Shattered Space / Terran Armada, then separately to third-party models (especially Zone79).
- Preserve compatibility with VCO body morphs, meshes and equipment slots wherever possible.
- Develop a reproducible plugin build process; verify it before announcing downloadable ESM builds.

## Verified source inventory

The user-provided **Transmog 1.0.0** archive contains only `Data/xoxTransmog.esm`; no DLL, Papyrus script or bundled mesh. A read-only inspection found:

| Record | Count |
|---|---:|
| ARMO | 136 |
| ARMA | 305 |
| OMOD | 136 |
| COBJ | 136 |
| TES4 | 1 |

Only declared master: `Starfield.esm`. See [source-structure.json](reference/source-structure.json).

This demonstrates a pure-record architecture; it does **not** prove compatibility with current DLC/quality upgrades or arbitrary third-party clothes.

## Use locally

Requirements: Python 3.12 or newer. All Bethesda and third-party binaries stay **outside this public repository**.

```powershell
cd Starfield-Transmog-Framework
py -3 -m unittest discover -s tests -v
py -3 tools/esm_inspect.py "D:\Mods\Transmog-10692-v1-0-0-1721772898.zip" --out out\source-inspection.json
```

Read [setup](docs/SETUP.md), [architecture](docs/DESIGN.md) and [milestones](docs/ROADMAP.md).

## Build and attribution

GitHub Actions currently performs **static tests only**; no ESM compilation/serialization. An eventual build may use Mutagen.Bethesda.Starfield and/or Spriggit after proven Starfield record round-trip support.

The original [Spacesuit Transmogrification (Nexus 10692)](https://www.nexusmods.com/starfield/mods/10692) and its author's binaries are **not redistributed**. Obtain permissions before distributing modified original records/resources. A clean-room, original compatibility plugin is preferred.

Repository-wide [LICENSE](../LICENSE) applies to original source code here; it does not grant rights to third-party assets.

## M1 compatibility audit (implemented; read-only)

To audit the 2024 Transmog plugin without installed game files:

~~~powershell
py -3 tools/compat_audit.py "D:\Downloads\Transmog-10692-v1-0-0-1721772898.zip" --out out\source-audit.json
~~~

**To check outdated record overrides**, run locally against the \`Starfield.esm\` **from your current installation**:

~~~powershell
py -3 tools/compat_audit.py "D:\Downloads\Transmog-10692-v1-0-0-1721772898.zip" --current-master "C:\Program Files (x86)\Steam\steamapps\common\Starfield\Data\Starfield.esm" --out out\current-master-diff.json
~~~

The inspector checks 136 overridden ARMO records for byte-level non-model field changes, verifies the added ARMA links and COBJ→OMOD targets, and produces a local JSON report. This is **not an ESM patcher**; a master-file difference alone is not proof of the X-Tech issue. Review candidate fields in SF1Edit before editing. The plugin ZIP, installed master and report remain local (not in GitHub).

The user-supplied original contains **51 spacesuit, 44 helmet and 41 backpack overrides**, with 15,162 INDX/MODL model links (14,708 pointing at newly added local addons). No dangling local ARMA or OMOD recipe links were found.

## Cloud build-toolchain bootstrap

See [the pinned .NET 9 + BuildKit + Spriggit toolchain](docs/TOOLCHAIN.md).
A C# build probe is under \`toolchain/BuildProbe/\`; CI compiles it but
does **not** produce a real transmog ESM. A complete field-by-field comparison
with Starfield 1.16.244 still needs the matching master records. The public
1.16.244 record-type reference is aggregate metadata only.
