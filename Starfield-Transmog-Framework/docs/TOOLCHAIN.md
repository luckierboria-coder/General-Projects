# 构建工具链与 1.16.244 数据来源

核查日期：2026-11-23。

## 固定版本库

| 工具 | 固定版本 | 用途 |
|---|---|---|
| .NET SDK | 9.0.x | 构建运行 C# 工具 |
| Taosecurity.Starfield.BuildKit | 0.4.2 | ESM 输出及 Bethesda 兼容的主文件/ID 元数据 |
| Mutagen.Bethesda.Starfield | 0.54.4（传递依赖，精确） | Starfield 插件读写 API |
| Spriggit.Yaml.Starfield | 0.41.0 | YAML 转换；`source/.spriggit` |
| SF1Edit | 4.1.5+ 兼容版本 | 验证记录及冲突 |

BuildKit 0.4.2 固定 Mutagen 0.54.4。**不要在同一构建器引入第二个不同版本的 Mutagen。**

主要来源：
- https://www.nuget.org/packages/Taosecurity.Starfield.BuildKit/0.4.2
- https://www.nuget.org/packages/Mutagen.Bethesda.Starfield/0.54.4
- https://www.nuget.org/packages/Spriggit.Yaml.Starfield/0.41.0
- https://mutagen-modding.github.io/Spriggit/spriggit-file/
- https://github.com/TES5Edit/TES5Edit/releases

## GitHub Actions

仓库根工作流在 GitHub 托管 Ubuntu 上执行 Python 检查并使用 .NET 9 编译 C# BuildKit 探针。这是工具链验证，不是正式插件输出。CI 不下载付费 Bethesda 主文件。这些检查不需要游戏凭据、Steam 密钥、Mod 作者二进制或用户数据。

## 使用合法安装游戏数据本地构建

从子项目目录执行：

~~~powershell
dotnet restore toolchain/BuildProbe/BuildProbe.csproj
dotnet run --project toolchain/BuildProbe/BuildProbe.csproj -- --check-deps
dotnet run --project toolchain/BuildProbe/BuildProbe.csproj -- --smoke "D:\SteamLibrary\steamapps\common\Starfield\Data" "out\smoke"
~~~

冒烟文件是仅有一个新关键字的一次性插件，不是幻化 Mod。真正兼容插件需要经过审核的 1.16.244 ARMO 基础记录与独立创作逻辑。

## 为何公开 1.16.244 数据不能替代 Starfield.esm

从 Starfield 1.16.244.0 提取的公开参考列出 180 种类型、总计约 383 万条记录：
https://taosecurity.github.io/starfield-record-types/

该参考报告签名、示例 EditorID 和类型计数；不发布受影响的 136 个 ARMO 表单完整子记录负载，因而不能确定 2024 Transmog 插件覆盖了哪些 2026 字段。SteamDB depot 清单可确认版本及文件大小，但不提供受许可保护的游戏内容：https://steamdb.info/depot/1716742/manifests/

逐表单比较需要合法的 1.16.244 安装、具有充分字段来源的离线提取记录或可合法访问的匹配主文件。不得使用不可信/盗版 ESM 副本。

## 许可边界

BuildKit、Mutagen、Spriggit 为 GPL-3.0。C# 探针为 GPL-3.0-only。其他独立源码仍受仓库自身条款约束；分发组合二进制或衍生插件前须审查。本仓库无原 Nexus Transmog Mod 资产。

---

# Build toolchain and 1.16.244 data provenance

Checked 2026-11-23.

## Version-pinned libraries

| Tool | Pinned version | Purpose |
|---|---|---|
| .NET SDK | 9.0.x | Build and run C# tools |
| Taosecurity.Starfield.BuildKit | 0.4.2 | ESM output and Bethesda-compatible master/ID metadata |
| Mutagen.Bethesda.Starfield | 0.54.4 (transitive, exact) | Starfield plugin read/write APIs |
| Spriggit.Yaml.Starfield | 0.41.0 | YAML translation; \`source/.spriggit\` |
| SF1Edit | 4.1.5+ compatible release | Validate records and conflicts |

BuildKit 0.4.2 pins Mutagen 0.54.4. **Do not add a second, different Mutagen version** to the same builder.

Useful primary sources:
- https://www.nuget.org/packages/Taosecurity.Starfield.BuildKit/0.4.2
- https://www.nuget.org/packages/Mutagen.Bethesda.Starfield/0.54.4
- https://www.nuget.org/packages/Spriggit.Yaml.Starfield/0.41.0
- https://mutagen-modding.github.io/Spriggit/spriggit-file/
- https://github.com/TES5Edit/TES5Edit/releases

## GitHub Actions

The repository-root workflow runs Python checks and compiles a C# BuildKit
probe on GitHub-hosted Ubuntu using .NET 9. This is **toolchain validation,
not production plugin output**. The CI never downloads paid Bethesda masters.
No game credentials, Steam secrets, mod author binaries, or user data are
required for these checks.

## Build locally with licensed installed game data

From this subproject:

~~~powershell
dotnet restore toolchain/BuildProbe/BuildProbe.csproj
dotnet run --project toolchain/BuildProbe/BuildProbe.csproj -- --check-deps
dotnet run --project toolchain/BuildProbe/BuildProbe.csproj -- --smoke "D:\SteamLibrary\steamapps\common\Starfield\Data" "out\smoke"
~~~

The smoke file is a disposable plugin with one new keyword, **not a transmog
mod**. A real compatibility plugin will require the reviewed 1.16.244 ARMO
base records and independent authoring logic.

## Why public 1.16.244 data cannot substitute for Starfield.esm

A public reference extracted from Starfield **1.16.244.0** lists 180 types
and approximately 3.83 million total records:
https://taosecurity.github.io/starfield-record-types/

It reports signatures, sample EditorIDs and type counts. It does **not**
publish full subrecord payloads for our 136 affected ARMO forms, and thus
cannot establish exactly which 2026 fields the 2024 Transmog plugin overwrote.
SteamDB's depot manifest identifies the version and file size but does not
deliver licensed game content: https://steamdb.info/depot/1716742/manifests/

A legitimate 1.16.244 installation, offline extracted source records with
sufficient field provenance, or a lawfully accessible matching game master is
required for the per-form comparison. Do not use untrusted/pirated ESM copies.

## License boundary

BuildKit, Mutagen and Spriggit are GPL-3.0. The C# probe is GPL-3.0-only.
Other independent source files remain subject to the repository's own terms,
subject to review before distributing a combined binary or derivative plugin.
No assets from the original Nexus Transmog mod are in this repository.
