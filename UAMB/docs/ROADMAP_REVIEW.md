# UAMB-R01 · Gateway 0.8.0 preview · 2026-12-21

[需求原文 / Requirements](USER_REQUIREMENTS.md#L239) · [路线 / Roadmap](../ROADMAP.md) · [上游 / Upstream 0.3.3](https://github.com/haseebgb92/ChatGPT-MCp/tree/1e31c648c50f0cd135e2cc3164314fb4e2a61714) · [审查版本 / Candidate](https://github.com/luckierboria-coder/General-Projects/tree/5718026b3d4c4de2808a69f8bb92df7928f0a866/UAMB/app) · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50733562294)

**M1 方向一致，交付存在偏离风险。** 首项无密钥验收的最小路径已通过。连续扩充代理功能仍未让桌面用户用上新入口。审核时 #11–18 尚未合入 main，版本号只属于网关。
The narrow keyless smoke test passes. M1 remains partial. Proxy work has outpaced desktop integration. PRs #11–18 were open at review time.

## 源码与实测 / Source and runtime

在 UAMB 目录运行。脚本只比较已提交的 Git 对象和文件模式。后续先 fetch 两端，使用最新 origin/main 和候选提交，并与本次固定基线分别比较。
Run from UAMB. Compare committed objects and modes only. Fetch both repositories before future reviews and compare against both the pinned and latest upstream revisions.

```sh
python3 scripts/compare-upstream.py /workspace/ChatGPT-MCp \
  --ref 1e31c648c50f0cd135e2cc3164314fb4e2a61714 \
  --candidate 5718026b3d4c4de2808a69f8bb92df7928f0a866
```

上游 109 个文件，app 135 个。107 个相同，仅 package.json 和 package-lock.json 修改，新增 26 个，删除 0 个。src 和 bundled 原样保留，依赖版本有变化，仍需回归。
107 identical, two manifests changed, 26 additions, no deletions. Unchanged source does not establish runtime compatibility after dependency changes.

| 入口 / Entry | 无 OpenAI 密钥的 Linux SDK 对照 / Linux SDK comparison without OpenAI credentials |
| --- | --- |
| [原服务 / Original server](../app/bundled/local-mcp/server.js#L50) | 同一临时目录，读写配置并启用 ENABLE_WRITE、ENABLE_SHELL，列出 8 项，read_file 内容匹配，run_command 执行 pwd 返回正确目录。8 advertised with opt-ins, read and pwd verified. |
| [网关 / Gateway](../app/gateway.mjs#L84) | 同目录加 --terminal，local_read_file 和 local_terminal 两项实测通过。后者仅支持 pwd、node_version。Two built-ins tested with the same file and cwd. Fixed diagnostics only. |
| [桌面 / Electron](../app/src/main.js#L697) | 仍指向原服务，startTunnelImpl 检查 Runtime API Key、隧道 ID 和程序。原本地服务就能独立运行。Desktop still targets the original worker. The credential check belongs to tunnel startup. Source inspection only. |

未执行上游写入。内置读取复用原服务，未开放原有列表、搜索、写入或任意命令。第三方服务授权不构成系统沙箱。
Writes were not exercised. Built-in read workers reuse upstream. Listing, search, writes and general shell remain unavailable through these built-ins. Third-party grants provide no OS sandbox.

## 逐版核查 / Preview increments

| 版本 | 已交付 / Delivered | 边界 / Limits |
| --- | --- | --- |
| 0.1 | stdio、读取、可选诊断 / reads and opt-in diagnostics | 固定命令 / fixed commands |
| 0.2 | 最多八个命名目录 / eight named roots | 只读 / read-only |
| 0.3 | Streamable HTTP、SSE、Bearer 会话 / token sessions | 本机回环 / loopback only |
| 0.4 | 最多四个授权 Node stdio 服务，哈希校验 / four pinned peers | 手工注册 / manual registry |
| 0.5 | 资源、模板、提示词 / resources, templates, prompts | 模板仅末尾 {id} / trailing {id} only |
| 0.6 | 资源订阅、目录刷新 / subscriptions and catalog refresh | 会话内恢复 / session only |
| 0.7 | 动态工具、参数校验和撤权 / tool refresh, validation and revocation | 依赖授权清单 / allowlisted |
| 0.8 | 进度、取消、丢弃迟到响应 / progress, cancellation, late response handling | 请求级，非持久任务 / request scope only |

本轮 Linux 复核通过 ZIP SHA-256、25 项网关测试（进程入口指向解压包，模块测试使用源码）、43 项上游回归。官方 filesystem 服务读取成功，单文件授权拒绝同级文件。Windows/Linux 网关 CI 见页首。模拟服务覆盖的协议路径不能代替真实平台验收。
Linux reruns passed archive verification, 25 gateway tests (archive process entry, source unit tests), 43 upstream checks and external filesystem reads with sibling denial. Fixture tests do not certify client products.

## 阶段结论 / Gates

| 阶段 | 判断与缺口 / Verdict and gaps |
| --- | --- |
| M0 | 部分完成。上游审计及双平台 CI 已有，独立 Fork 权限受阻，当前是源码快照。Partial, snapshot without dedicated fork or sync. |
| M1 | 部分完成。尚缺完整协议覆盖，如日志、Sampling、Elicitation、Roots，及桌面独立入口。Partial, protocol and desktop integration remain open. |
| M2 | 原浏览器组件保留，通用扩展、标签隔离和恢复未验收。Inherited browser code only, universal bridge unverified. |
| M3–M6 | ChatGPT Web/Desktop（含 Plus、Instant）、Claude、Gemini、Codex、Cursor、Antigravity 均无逐端闭环证据。No per-client acceptance. |
| M7 | 有注册代理，缺安装、升级、回滚和技能管理。Registry only, lifecycle and skills outstanding. |
| M8 | 有请求取消，缺持久终端、任务和重启恢复。No durable jobs or terminal. |
| M9 | 未实现长期记忆及上下文压缩。Memory and compression outstanding. |
| M10 | 有会话授权，未验证多账号、跨 Agent 并发和文件锁。Session grants only, account isolation and locking unverified. |
| M11 | 其他平台无验收证据。No other platform acceptance. |
| M12 | 仅网关预览包。桌面打包预检缺少两个目标平台对应的 tunnel-client，安装升级未验收。Gateway preview only, desktop assets missing and upgrade path untested. |

## 纠偏与复审 / Next review

保留 UAMB-010 日志脱敏任务。建议在继续大规模扩展协议前，先用现有 Electron 界面启动独立网关，保留可选隧道，复用有目录授权的列表和搜索，并在 Windows、Linux 通过真实客户端完成读文件及一项受限开发命令。不要直接开放上游任意 shell。按依赖顺序审核已有 PR。
Keep UAMB-010. Prioritize a desktop local mode with optional tunnel, scoped listing/search and a bounded development command verified on both platforms. Review dependent PRs in order.

每阶段在开发日志填写以下记录。未验证项保留为未完成。
Record these fields in each stage log. Keep unverified gates open.

- 原始需求、阶段目标与排除项 / Requirement, gate and exclusions
- 上游与候选 SHA、复用或替换的入口及原因 / Revisions, reused or replaced entry points and rationale
- 同场景对照、权限、平台、结果与 CI / Matched scenario, grants, platforms, results and CI
- 偏离、纠偏动作、剩余风险与下一项验收 / Drift, corrective work, residual risk and next acceptance
