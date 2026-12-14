# API Evidence & Open Questions

最后资料核查：2026-11-17。本文仅陈述公开接口存在性，不把 API 存在误写为 Mod 行为已完成。

## 可核查的原生接口

| 接口 | 说明 | 证据 |
| --- | --- | --- |
| Game.GetPlayerOwnedShips() | 返回 SpaceshipReference[]，可只读列举自有船 | https://papyrus.bellcube.dev/starfield/script/game/function/getplayerownedships/ |
| Game.GetPlayerHomeSpaceShip() | 取得玩家当前 Home Ship | https://papyrus.bellcube.dev/starfield/script/game/ |
| SpaceshipReference.EnableAI(bool,bool) | 开关舰船 AI | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/ |
| SpaceshipReference.IsAIEnabled() | 查询舰船 AI 开关 | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/ |
| SpaceshipReference.EvaluatePackage(bool) | 重新评估舰船 AI Package | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/function/evaluatepackage/ |
| SpaceshipReference.PathToReference(ObjectReference,float,float,float,bool) | 一次性潜伏寻路，返回结果码 | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/function/pathtoreference/ |
| ReferenceAlias.ForceRefTo(ObjectReference) | 可把引用填入 Alias；**不代表长期绑定对 Ship Builder 安全** | https://papyrus.bellcube.dev/starfield/script/referencealias/function/forcerefto/ |

## 外部真实代码样本

- 演示玩家自有飞船枚举和监听 Home Ship 变化的脚本：https://github.com/demon-7742/Starfield-Scripts/blob/main/ShipUnlockerScript.psc （仅参考思路，没有复制）。
- 原生飞船 API 可用于 AI/移动，不代表未加载的自有船有可见物理实体。
- 现有 Fleet Commander 功能说明可用于判断“跟随玩家”已经实现，但**不能外推**为“持续跟随任意非玩家旗舰”。

## 必须保留的未验证问题

1. 非 Home Ship 自有飞船在没有独立 spawn/deploy 操作时是否存在于活动太空场景？
2. 无实体驾驶员的玩家自有飞船能否仅靠 EnableAI + Package 自主运动？
3. CK Follow/Escort Package 是否可把另一个动态玩家自有 SpaceshipReference 作为目标？
4. 游戏改装/出售飞船后，是否会重建或替换引用/基础 Form？
5. 是否能在不影响 Ship Builder 的前提下维持跨存档身份映射？
6. 1.16.244 对未来 CommonLibSF/SFSE DLL ABI 与事件钩子的真实兼容状况？

下一步必须以 CK 编译 + 运行时实验回答，不可用接口名推断这些问题已解决。

---

# API Evidence & Open Questions

Last source check: 2026-11-17. This document records public API availability, not completed mod behavior.

## Verifiable native interfaces

| Interface | Purpose | Evidence |
| --- | --- | --- |
| Game.GetPlayerOwnedShips() | Returns SpaceshipReference[]; read-only enumeration | https://papyrus.bellcube.dev/starfield/script/game/function/getplayerownedships/ |
| Game.GetPlayerHomeSpaceShip() | Current Home Ship | https://papyrus.bellcube.dev/starfield/script/game/ |
| SpaceshipReference.EnableAI(bool,bool) | Toggle ship AI | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/ |
| SpaceshipReference.IsAIEnabled() | Query ship AI state | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/ |
| SpaceshipReference.EvaluatePackage(bool) | Reevaluate AI Package | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/function/evaluatepackage/ |
| SpaceshipReference.PathToReference(ObjectReference,float,float,float,bool) | Latent one-shot pathing, returns code | https://papyrus.bellcube.dev/starfield/script/spaceshipreference/function/pathtoreference/ |
| ReferenceAlias.ForceRefTo(ObjectReference) | Fill Alias with reference; does not prove long-term binding safe for Ship Builder | https://papyrus.bellcube.dev/starfield/script/referencealias/function/forcerefto/ |

## Real external code examples

- Script demonstrating owned ship enumeration and Home Ship change monitoring: https://github.com/demon-7742/Starfield-Scripts/blob/main/ShipUnlockerScript.psc (conceptual reference, no copying).
- Native ship AI/movement API does not establish visible physical entities for unloaded owned ships.
- Fleet Commander feature description supports following player, not continuous following of arbitrary non-player flagship.

## Unverified questions to retain

1. Do non-Home Ship owned ships exist in active space without independent spawn/deploy?
2. Can an owned ship without physical pilot move using EnableAI + Package alone?
3. Can CK Follow/Escort Package target another dynamic owned SpaceshipReference?
4. Does modification/sale recreate or replace reference/base Form?
5. Can cross-save identity mapping be maintained without affecting Ship Builder?
6. What is actual 1.16.244 compatibility with future CommonLibSF/SFSE DLL ABI and event hooks?

Answer through CK compilation and runtime experiments, not API name inference.
