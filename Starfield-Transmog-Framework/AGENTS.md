# Agent 指令 — Starfield Transmog Framework

## 范围及当前状态
本项目是 General-Projects 的子项目。遵循根 AGENTS.md，不修改其他子项目。M0 仅有只读 ESM 检查器、测试与架构说明。不得暗示 ESM 构建或游戏兼容已得到证明。

## 入口
- `tools/esm_inspect.py`：检查本地 .esm/.esp 或单插件 ZIP，不写记录。
- `tests/test_esm_inspect.py`：合成记录测试，不含专有输入。
- `reference/source-structure.json`：用户提供 Transmog v1 的已核验清单。
- `docs/ROADMAP.md`：里程碑门槛。
- `../../.github/workflows/test-starfield-transmog.yml`：本项目的仓库根工作流（路径按原文保留）。

## 命令
从本目录运行：
~~~sh
python -m unittest discover -s tests -v
python tools/esm_inspect.py /private/path/to/Transmog.zip
~~~

## 规则
- 永不提交 Starfield.esm、DLC ESM、原始 xoxTransmog.esm、BA2/NIF/网格/贴图资产、本地存档、用户专属路径或无分发许可的衍生文件。
- 未经 SF1Edit 错误审核及游戏测试，不得声称新外观可用。
- 保护品质/X-Tech 与传奇槽位，跟踪当前游戏的原版 ARMO/ARMA 和 OMOD 覆盖。
- DLC 记录及 Zone79/VCO 兼容属于待验证事项，不是已实现功能。
- 优先独立兼容插件及显式依赖检查。
- Python 检查脚本保持只读；变更时同步更新测试和文档。

## M1 只读审计
- `tools/compat_audit.py` 扫描原版 xoxTransmog，可选安装的 Starfield.esm；不编辑输入或输出可玩插件。
- `tests/test_compat_audit.py` 验证合成分组记录、模型链接、缺失数据及字段比较。
- 未来自动兼容合并须单独设计及测试；不能把子记录字节序列差异等同于已确认 X-Tech 问题。

## 构建工具链（2026-11-23）
- `toolchain/BuildProbe` 使用 BuildKit 0.4.2，传递固定 Mutagen 0.54.4；该 C# 工具链代码许可为 GPL-3.0-only。
- `source/.spriggit` 固定 Starfield YAML 转换器版本，但不含原版 Mod 专有记录。
- CI 仅检查依赖加载；一次性 `--smoke` 需要本地合法主文件，且不构建幻化 Mod。
- 公开 1.16.244 记录类型表不提供完整 136 条 ARMO 负载；没有数据不得声称实际 1.16.244 兼容比较已完成。

---

# Agent instructions — Starfield Transmog Framework

## Scope and current state
This is a subproject within General-Projects. Follow the root AGENTS.md and do not modify sibling projects. M0 has only a read-only ESM inspector, tests, and architecture notes. Do not imply an ESM build or in-game compatibility has been proven.

## Entry points
- `tools/esm_inspect.py`: inspect local .esm/.esp or single-plugin ZIP, without writing records.
- `tests/test_esm_inspect.py`: synthetic records tests, no proprietary inputs.
- `reference/source-structure.json`: verified inventory of user-provided Transmog v1.
- `docs/ROADMAP.md`: milestone gates.
- `../../.github/workflows/test-starfield-transmog.yml`: repository-root workflow for this subproject.

## Commands
Run from this directory:
```sh
python -m unittest discover -s tests -v
python tools/esm_inspect.py /private/path/to/Transmog.zip
```

## Rules
- Never commit Starfield.esm, DLC ESMs, original xoxTransmog.esm, BA2/NIF/mesh/texture assets, local saves, user-specific paths, or derivative files without distribution permission.
- Do not claim that a new appearance works without SF1Edit error review **and** in-game testing.
- Protect quality/X-Tech and legendary slots. Track original ARMO/ARMA and OMOD overwrites in the current game.
- Treat DLC records and Zone79/VCO compatibility as work to verify, not as implemented features.
- Prefer standalone compatibility plugins and explicit dependency checks.
- Keep Python inspection scripts read-only. Update tests and documentation alongside changes.

## M1 read-only audit
- \`tools/compat_audit.py\` scans original xoxTransmog + optional installed Starfield.esm; does not edit the input or output a playable plugin.
- \`tests/test_compat_audit.py\` verifies synthetic grouped records, model links, missing data, and field comparisons.
- Any future automatic compatibility merge must be separately designed and tested. Never equate a different subrecord byte sequence with a confirmed X-Tech issue.

## Build toolchain (2026-11-23)
- \`toolchain/BuildProbe\` uses BuildKit 0.4.2, transitively pins Mutagen 0.54.4. This C# toolchain code is GPL-3.0-only.
- \`source/.spriggit\` pins the Starfield YAML translator version but contains no proprietary original mod records.
- CI checks dependency loading only. Disposable \`--smoke\` needs a local licensed master and does not build the transmog mod.
- Public 1.16.244 record-type tables do **not** supply the full 136 ARMO payloads. Do not claim a live 1.16.244 compatibility comparison without data.
