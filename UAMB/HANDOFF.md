# UAMB-009 · 交接 / Handoff

检查 agent/codex/uamb-009、PR 和 CI。UAMB-010 优先测试日志级别会话隔离、敏感数据过滤及 stdout 协议完整性。不要将令牌、提示词或工具参数写入日志。
Review agent/codex/uamb-009, PR and CI. UAMB-010 should test session-scoped logging levels, redaction and stdout integrity. Keep tokens, prompts and tool arguments out of logs.

[UAMB-R01 · 0.8.0 阶段审核及后续复审模板 / Stage review and checklist](docs/ROADMAP_REVIEW.md) · M0/M1 部分完成 / partial.

## UAMB-D01 · M1

先核对 [D01 审核](docs/devlogs/2026-12-21-UAMB-D01.md) 和分支 CI。建议下一步复用上游目录列表与搜索，验证目录边界、符号链接、分页和拒绝访问。保留 UAMB-010 脱敏及 SSE 复查。不要直接开启原写入与 Shell。
Review D01 and CI. Next proposed step is scoped upstream listing/search with containment, symlink, pagination and denial tests. Retain UAMB-010 and SSE follow-up. Keep legacy write and shell disabled for local mode.

## UAMB-D02 · M1

先审查 [D02 日志](docs/devlogs/2026-12-21-UAMB-D02.md) 与分支 CI。建议下一步核对上游 file_info、开发命令授权及操作审计，保留 UAMB-010，不默认开放任意 Shell 或写入。
Check D02 evidence and branch CI. Next review upstream file_info, bounded development commands and auditing. Retain UAMB-010. Keep arbitrary shell and writes disabled by default.

## UAMB-D03 · M1

先读 [D03 复审](docs/devlogs/2026-12-21-UAMB-D03.md)，核对分支与 CI。下一步建议按协议验收表核对 Roots 协商及客户端授权范围，避免客户端声明扩大本机授权。保留上游隧道和默认只读模式。
Read D03 and check branch CI. Next review MCP Roots negotiation against M1. Client-advertised roots must not expand local permissions. Preserve default read-only mode and upstream tunnels.

## UAMB-011 · M1

查看 [011 复审](docs/devlogs/2026-12-21-UAMB-011.md) 和分支 CI。后续优先评估已批准第三方服务请求 Roots 时的逐服务授权和路径隐私，不能把客户端未筛选的目录交给下游。Sampling 和 Elicitation 仍待验证。
Review 011 and CI. Next assess per-service consent and path privacy for approved downstream Roots requests. Do not forward raw client roots. Sampling and Elicitation remain pending.

## UAMB-012 · M1

先检查 [012 复审](docs/devlogs/2026-12-21-UAMB-012.md) 和 CI。建议下一步验证 Elicitation 表单协商、明确同意及拒绝路径，保留无能力客户端兼容性，不向服务自动发送用户信息。Sampling 待验证。
Check 012 and CI. Next consider form elicitation negotiation, consent, denial and unsupported clients. Do not send user data automatically. Sampling remains pending.

## UAMB-013 · M1

先检查 [013 复审](docs/devlogs/2026-12-21-UAMB-013.md) 和 PR CI。建议后续评估 Sampling 的客户端能力、逐服务授权、数据边界和拒绝流程，避免自动传递其他会话上下文。仍需真实平台验证。
Check 013 and PR CI first. Review Sampling capabilities, per-peer grants, context isolation and denial next. Real provider acceptance remains open.

## UAMB-014 · M1

先核对 [014 复审](docs/devlogs/2026-12-21-UAMB-014.md)、分支和 CI。下一阶段建议复核 M1 验收表并验证真实开发客户端配置、能力协商及文件调用。不得用模拟模型结果代替真实平台验收。保留默认关闭 Sampling 的设置。
Check 014, branch and CI. Next review the M1 gates and verify configuration, capabilities and file calls with a real developer client. Scripted sampling does not certify a provider. Keep sampling off by default.

## UAMB-015 · M1

检查 [015 复审](docs/devlogs/2026-12-21-UAMB-015.md)、分支及 CI。下一阶段建议先复核注册表与上游 Electron 健康检查，再实现已授权服务状态展示。不得仅为刷新状态启动未经批准的进程，严格 Roots 不自动降级。
Check the stage review, branch and CI. Review registry and upstream Electron health checks before exposing approved peer status. Do not launch unapproved processes or downgrade strict Roots.

## UAMB-016 · M1

先核对 [016 复审](docs/devlogs/2026-12-21-UAMB-016.md) 和分支 CI。下一阶段建议让用户在桌面查看注册表授权摘要及失效原因，核验取消、变更和重新批准。保留手动检测，不自动信任新哈希，不向本机共享会话隐式添加服务。
Check the review and CI first. Next consider desktop approval summaries and invalidation reasons with cancellation, mutation and reapproval checks. Keep checks manual. Never auto-approve hashes or implicitly expose peers.

## UAMB-017 · M1

先核对 [017 复审](docs/devlogs/2026-12-22-UAMB-017.md)、分支和 CI。下一步建议用独立授权将已审核的工具服务显式接入桌面网关，验证令牌范围、停用及会话撤权。严禁直接沿用健康检查授权。
Review 017 and CI. Next consider explicit desktop gateway opt-in for reviewed tool peers with separate token scope, shutdown and session revocation. Never reuse health grants as sharing permission.

## UAMB-018 · M1

先核对 [018 复审](docs/devlogs/2026-12-22-UAMB-018.md)及 CI。建议下一步实测服务运行中断、恢复与在途调用撤销。不得重放有副作用的请求或自动新增授权。
Review 018 and CI. Next verify live worker failure, recovery and in-flight revocation. Do not replay side effects or expand grants automatically.

## UAMB-019 · 当前优先级 / Current priority

先读[路线复审](docs/WEB_ROADMAP_REVIEW.md)和[阶段日志](docs/devlogs/2026-12-22-UAMB-019.md)。用户要求市面上所有 AI 网页均有通用入口，不绑定单一厂商。下一阶段推进真实工具栏 activeTab 验证、同地址会话防串用、刷新和编辑器回退。模拟站点不能代替真实平台验收。
Read the review and log first. Keep web access provider-independent. Next verify real toolbar permissions, same-URL session boundaries, reload handling and editor fallback. Do not count simulated pages as live provider certification.

## UAMB-020 · 网页优先 / Web first

复查 [020 证据](docs/devlogs/2026-12-22-UAMB-020.md)和 CI。下阶段优先覆盖真实网页差异、首条消息导致的导航、编辑器降级及账号隔离。恢复时重新授权，不重放调用。不得将模拟页面当作在线平台验证。
Review 020 and CI. Next prioritize live site differences, first-message navigation, editor fallbacks and account boundaries. Require fresh approval on recovery. Never replay pending calls or count fixtures as live sites.

## UAMB-021 · 网页验收 / Web acceptance

先读[兼容性记录](docs/COMPATIBILITY_MATRIX.md)。下一阶段优先验证真实回答识别、逐轮审批、结果回填及下一轮请求。验证同网址换账号与刷新失效，禁止自动重放。公开页检测不代表真实对话通过。
Review the compatibility matrix. Verify actual replies, per-call approval, result insertion and follow-up requests. Test account switches at unchanged URLs and reload invalidation. Never replay. Public checks do not certify live chat.

## UAMB-022 · Web 0.4

[复审](docs/devlogs/2026-12-22-UAMB-022.md)后继续处理真实网页差异。用户计划自行测试在线账号。优先改善跨页面恢复和安装流程，保留逐轮授权。不得从公开诊断推断真实模型已完成调用。
Review the 022 log before continuing live compatibility work. The user plans to test signed-in accounts. Prioritize recovery and setup with fresh approval. Public diagnostics do not prove actual model calls.

## UAMB-023 · Web 0.5

先读[复审](docs/devlogs/2026-12-22-UAMB-023.md)。继续桌面安装与注册检查，保留用户确认和浏览器管理策略。真实账号由用户后续验证。不要扩大站点权限。
Review 023, then improve desktop setup and registration checks while preserving user approval and browser policy. The user plans live account checks. Keep site permissions narrow.

## UAMB-024 · Web 0.6

先读[复审](docs/devlogs/2026-12-23-UAMB-024.md)。桌面源码入口与独立包应选一处注册。下一步优先复测 Edge 浏览器通信、处理桌面发行依赖与多份安装的冲突。用户自行测试真实账号。
Review 024 first. Register from one location. Prioritize Edge browser messaging, desktop packaging dependencies and conflicts across installations. The user plans to test live accounts.

## UAMB-025 · 桌面预览 / Desktop preview

先读[复审](docs/devlogs/2026-12-23-UAMB-025.md)。使用便携版只注册一次，移动目录后重新注册。下一阶段验证完整解压路径下的注册、实际网页多轮交互与更新迁移。用户计划自己测试账号。不要把 Edge 本机诊断当作账号对话验收。
Review 025 first. Register one installation and repeat after moving it. Next verify registration after extraction, real web conversations and upgrade migration. The user plans account testing. Edge native diagnostics do not certify conversations.

## UAMB-026 · 0.7

先读[验收表](docs/ACCEPTANCE-026.md)、[安全边界](docs/SECURITY.md)及[日志](docs/devlogs/2026-12-23-UAMB-026.md)。请使用便携构建验证自动任务，npm start 仍为原桌面入口。优先记录受许可的真实账号双轮验证、自动任务中断恢复和远程授权。不要用公开页诊断代替真实模型调用。不要升级为默认全盘或任意命令权限。
Review acceptance, security and log before changes. Use the portable build for automation. npm start remains the inherited dashboard. Prioritize permitted live-account runs, interrupted tasks and remote authorization. Never infer real model calls from public probes. Do not default to disk-wide access or arbitrary shell commands.

## UAMB-027 · 0.7.1

[PR #39](https://github.com/luckierboria-coder/General-Projects/pull/39) · caf5b02 · [发送诊断 / Send diagnostics](docs/devlogs/2026-12-23-UAMB-027.md)。桌面与扩展一起更新，按说明核实真实 ChatGPT。不要把模拟测试当成真实网页通过。Update both desktop and extension. Keep live ChatGPT acceptance separate from fixture evidence.

## UAMB-028 · 0.7.2

[PR #40](https://github.com/luckierboria-coder/General-Projects/pull/40) · f41197b · [复现与验收 / Reproduction](docs/devlogs/2026-12-23-UAMB-028.md)。升级扩展及桌面后，用固定网址、仅 list/read 的测试目录验证一次首发和两次结果。真实网页尚未验收。Verify one initial submission and two result messages on a live stable URL with only list/read granted.

## UAMB-029 · 0.8.0

[PR #41](https://github.com/luckierboria-coder/General-Projects/pull/41) · 8f5587a · [路线与证据 / Review](docs/devlogs/2026-12-23-UAMB-029.md)。保留 main.js、原版服务及控制台，平台差异放在接入层。真实隧道、原生客户端和聊天网页分别验收。不要恢复独立的 portable.js 界面。
Preserve main.js, upstream services and dashboard. Adapt client connections only. Verify real tunnels, native clients and live websites separately. Do not reintroduce the alternate portable renderer.

## UAMB-030 · 0.8.1

[PR #42](https://github.com/luckierboria-coder/General-Projects/pull/42) · 90f0130 · [证据 / Evidence](docs/devlogs/2026-12-24-UAMB-030.md)。在线验收仍待完成。固定 ChatGPT 对话，保持前台，仅授权 workspace/list 和 workspace/read，上限 2。按一次 Alt+Shift+U，核对三次提交、两次执行与最终短语。仅保留脱敏阶段日志。
Live acceptance pending. Use a stable foreground ChatGPT conversation and a single shortcut with only list/read granted. Check three submissions, two calls and the final phrase. Retain redacted stages only.

## UAMB-031 · 0.8.2

[PR #42](https://github.com/luckierboria-coder/General-Projects/pull/42) · 20ee071 · [回归 / Regression](docs/devlogs/2026-12-24-UAMB-031.md)。下一步在真实 ChatGPT 查看编辑框阻断原因及两类消息定位结果，保持原授权和一次启动。不得根据模拟测试宣布在线验收通过。
Next verify editor blockers and both role traces in live ChatGPT with the original grants and a single start. Synthetic results cannot establish live acceptance.
