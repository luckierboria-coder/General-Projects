# 里程碑与发布门槛

## M0 — 初始工程（完成）
- [x] 检查上传的原始 Transmog 1.0.0 压缩包及记录计数。
- [x] 新增独立只读检查器和合成数据单元测试。
- [x] 配置仓库根 GitHub Actions 静态检查。
- [x] 实现只读源链接审计和可选当前主文件 ARMO 差异扫描器（合成测试通过）。
- [ ] 使用匹配的 2026 Starfield.esm 运行扫描器（CI 无该文件）并在 SF1Edit 验证。

## M1 — 当前游戏兼容（进行中）
- [ ] 确定 Skin 与品质/X-Tech 升级不兼容的确切原因。
- [ ] 设计独立补丁，尽量减少 ARMO 覆盖。
- [ ] 在游戏验证原版太空服/头盔/背包幻化、升级、移除与恢复。

## M2 — DLC 装备（未开始）
- [ ] 从安装数据盘点 Shattered Space 和 Terran Armada 的 ARMO/ARMA/OMOD。
- [ ] 每个 DLC 原型验证一件太空服、头盔和背包，双向外观转换。
- [ ] 验证正常防御、传奇/品质变更、网格及附加部件索引行为。

## M3 — 第三方装备（未开始）
- [ ] 添加 Zone79 适配器（先验证一件太空服）。
- [ ] 验证 VCO 网格和形变行为。
- [ ] 普通服装/多槽位服装作为独立原型。

## 构建工具链（进行中）
- [x] 确认受支持序列化库并固定 BuildKit 0.4.2（Mutagen 0.54.4）、Spriggit.Yaml.Starfield 0.41.0。
- [x] 添加一次性 C# 关键字插件序列化探针，须使用本地合法安装的主文件。
- [ ] 确认此提交之后 GitHub CI restore/build 成功。
- [ ] 使用 Starfield 1.16.244 已安装主文件完成真实序列化往返。
- [ ] 获得实际 1.16.244 ARMO 字段数据比较；公开汇总记录类型表不足。

## 构建/发布门槛
- 序列化往返、冲突审计、许可审查、干净存档及现有存档测试。
- 绝不能把当前静态检查称作可玩的 ESM 构建。

---

# Milestones and release gates

## M0 — Initial project (complete)
- [x] Inspect uploaded original Transmog 1.0.0 archive and record counts.
- [x] Add independent read-only inspector and synthetic unit tests.
- [x] Configure repository-root GitHub Actions for static checks.
- [x] Implement read-only source link audit and optional current-master ARMO difference scanner (synthetic tests pass). 
- [ ] Run current-master scanner against a matching 2026 Starfield.esm (not available in CI) and verify in SF1Edit.

## M1 — Current-game compatibility (in progress)
- [ ] Identify exact source of Skin vs quality/X-Tech upgrade incompatibility.
- [ ] Design independent patch, minimizing ARMO overrides.
- [ ] Verify original suit/helmet/pack transmog, upgrades, removal, and revert in-game.

## M2 — DLC equipment (not started)
- [ ] Inventory Shattered Space and Terran Armada ARMO/ARMA/OMOD records from installed data.
- [ ] Prototype one suit, helmet and pack per DLC, both appearance directions.
- [ ] Validate normal defense, legendary/quality changes, meshes and add-on index behavior.

## M3 — Third-party equipment (not started)
- [ ] Add Zone79 adapter (one spacesuit pilot first).
- [ ] Verify VCO mesh and morph behavior.
- [ ] Treat ordinary clothing/multi-slot outfits as a separate prototype.

## Build toolchain (in progress)
- [x] Identify supported serializer libraries and pin BuildKit 0.4.2 (Mutagen 0.54.4), Spriggit.Yaml.Starfield 0.41.0.
- [x] Add disposable keyword-plugin C# serialization probe requiring a locally installed legal master.
- [ ] Confirm GitHub CI restore/build success after this commit.
- [ ] Run a real serializer round-trip with Starfield 1.16.244 installed master.
- [ ] Obtain actual 1.16.244 ARMO field data for comparison; public aggregate record-type tables are insufficient.

## Build/release gates
- Serializer round-trip, conflict audit, license review, clean save and ongoing save testing.
- Never call the current static check a playable ESM build.
