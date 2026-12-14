# Windows 环境配置

## M0
1. 安装 Python 3.12+、Git 和任意编辑器。
2. 下载的 Bethesda 主文件及 `Transmog-10692-v1-0-0-1721772898.zip` 必须保存在仓库外。
3. 在 `General-Projects/Starfield-Transmog-Framework` 运行：
   - `py -3 -m unittest discover -s tests -v`
   - `py -3 tools/esm_inspect.py "<local path to downloaded Transmog ZIP>" --out out/source-inspection.json`

## 游戏插件开发（M1/M2）
- 已安装 PC 版 Starfield 与目标 DLC。
- 当前 SF1Edit/xEdit 版本、Starfield Creation Kit、Mod Organizer 2 或 Vortex 测试配置。
- 新建/干净测试存档及已备份现有存档。
- 后续固定并验证可用 Spriggit / Mutagen.Bethesda.Starfield 版本，再增加 ESM 构建任务。
- GitHub 托管 runner 不含你的游戏主文件或 Creation Kit。

## CI
`.github/workflows/test-starfield-transmog.yml` 位于仓库根目录，运行 Python 语法/单元检查；该里程碑没有可玩 ESM 产物。

## M1 使用安装数据测试

在 `Starfield-Transmog-Framework` 中运行：

~~~powershell
py -3 tools/compat_audit.py "C:\MyMods\Transmog.zip" --current-master "D:\SteamLibrary\steamapps\common\Starfield\Data\Starfield.esm" --out out\current-master-diff.json
~~~

不要提交 `out/` 报告或上传已安装主文件；游戏数据保留在 PC 上。审计只报告候选差异。先在 SF1Edit 审核 `potentially_stale_armor_records` 并在游戏验证 X-Tech、Skin、品质及传奇行为，再编写补丁。

## 可选 .NET 9 工具链

阅读 `docs/TOOLCHAIN.md` 了解固定依赖及编译冒烟测试。CI 依赖编译不需要本地游戏文件，但真实序列化测试或 ARMO 字段比较仍需要合法的 1.16.244 主文件数据。

---

# Windows setup

## M0
1. Install Python 3.12+, Git and any editor.
2. Keep downloaded Bethesda masters and `Transmog-10692-v1-0-0-1721772898.zip` **outside the repository**.
3. From `General-Projects/Starfield-Transmog-Framework` run:
   - `py -3 -m unittest discover -s tests -v`
   - `py -3 tools/esm_inspect.py "<local path to downloaded Transmog ZIP>" --out out/source-inspection.json`

## For in-game plugin development (M1/M2)
- Installed Starfield PC version and target DLC.
- Current SF1Edit/xEdit build, Starfield Creation Kit and a Mod Organizer 2 or Vortex test profile.
- A new/clean test save and a backed-up existing save.
- Later, pin and verify working Spriggit / Mutagen.Bethesda.Starfield versions before adding an ESM build job.
- GitHub-hosted runners do not have your installed Starfield masters or Creation Kit.

## CI
`.github/workflows/test-starfield-transmog.yml` is at **repository root**. It runs Python syntax/unit checks only. There is no playable ESM artifact at this milestone.

## M1 test with installed game data

From \`Starfield-Transmog-Framework\`:

~~~powershell
py -3 tools/compat_audit.py "C:\MyMods\Transmog.zip" --current-master "D:\SteamLibrary\steamapps\common\Starfield\Data\Starfield.esm" --out out\current-master-diff.json
~~~

Do not commit \`out/\` reports or upload the installed master; the game data must remain on your PC. This audit only reports candidate differences. Review \`potentially_stale_armor_records\` in SF1Edit and confirm X-Tech, Skin, quality and legendary behavior in-game before writing a patch.

## Optional .NET 9 toolchain

Read \`docs/TOOLCHAIN.md\` for pinned dependency versions and compiler
smoke-test instructions. This toolchain does not require your installed
game files for CI dependency compilation, but a real serializer test or
ARMO field comparison still requires licensed 1.16.244 game master data.
