# M0 / M1 · 部分完成 / Partial

已导入上游并验证本地 stdio 网关。Windows、Linux [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50720219657) 已通过。独立 Fork 被 GitHub 权限阻止，当前工作分支 agent/codex/uamb-init，PR #11。
Upstream source and a working stdio gateway are present. Both CI platforms passed. Fork creation remains blocked. See [tasks](TASKS.md) and [test evidence](docs/TEST_REPORT.md).

## UAMB-003 · agent/codex/uamb-003

内置服务多路读取已验证。下一步为认证传输，第三方服务注册另列 UAMB-005。
Multi-worker reads verified. Authenticated transport is next. Third-party registration tracked separately in UAMB-005.

## UAMB-004 · agent/codex/uamb-004

已实现本机认证传输。独立仓库、第三方服务和 OAuth 仍待完成。Authenticated local transports verified. Separate fork, third-party servers and OAuth remain pending.

## UAMB-005 · agent/codex/uamb-005

第三方 Node stdio 已通过真实只读调用。下一项 UAMB-006。远程服务、Python、OAuth 和完整协议仍待实现。
Approved Node stdio verified with a real read. Next UAMB-006. Remote backends, Python, OAuth and protocol completion remain pending.

## UAMB-006 · agent/codex/uamb-006
已验证静态会话目录和官方文件服务单文件访问。下一项 UAMB-007。M1 仍未完成。
Session catalogs and pinned reads verified. Next UAMB-007. M1 remains partial.

## UAMB-007 · agent/codex/uamb-007

已验证两种本机 HTTP 传输的会话隔离和订阅恢复。M1 未完成，下一项 UAMB-008。
Verified event isolation over both local HTTP transports and worker recovery. M1 remains partial. Next UAMB-008.

## UAMB-008 · agent/codex/uamb-008

验证两服务同名工具隔离、动态撤销和参数变化。M1 仍未完成，下一项为 UAMB-009。
Verified isolated peers, dynamic withdrawal and schema changes. M1 remains partial. Next UAMB-009.

## UAMB-009 · agent/codex/uamb-009

新增进度令牌映射、消息排序和取消测试。M1 仍未完成，下一项为 UAMB-010。
Progress token mapping, frame ordering and cancellation tested. M1 remains partial. Next UAMB-010.

[UAMB-R01 · 0.8.0 阶段审核及后续复审模板 / Stage review and checklist](docs/ROADMAP_REVIEW.md) · M0/M1 部分完成 / partial.

## UAMB-D01 · agent/codex/uamb-desktop-01

[桌面独立启动](docs/BUILD_GUIDE.md) 已接入原 Electron 概览。M1 仍部分完成。见[本阶段复审](docs/devlogs/2026-12-21-UAMB-D01.md)。
Standalone mode is integrated into the existing overview. M1 remains partial. See the stage review above.

## UAMB-D02 · agent/codex/uamb-desktop-02

0.9 预览网关及桌面接入原列表和搜索工具。M1 部分完成，见[复审](docs/devlogs/2026-12-21-UAMB-D02.md)。
Gateway 0.9 preview and desktop expose opt-in upstream listing and search. M1 remains partial.

## UAMB-D03 · agent/codex/uamb-desktop-03

文件详情、语法检查及工具级日志已接入，M1 仍部分完成。见[阶段复审](docs/devlogs/2026-12-21-UAMB-D03.md)。
File metadata, syntax checks and tool logging integrated. M1 remains partial. See stage review.

## UAMB-011 · agent/codex/uamb-roots-01

内置工具接入可选 Roots 协商。M1 部分完成，见[本阶段审查](docs/devlogs/2026-12-21-UAMB-011.md)。
Built-in tools now support optional Roots negotiation. M1 remains partial.

## UAMB-012 · agent/codex/uamb-roots-02

严格模式支持工具型服务的单目录转发，M1 部分完成。见[复审记录](docs/devlogs/2026-12-21-UAMB-012.md)。
Strict mode supports a single bound Root per tools-only service. M1 remains partial.

## UAMB-013 · agent/codex/uamb-013

M1 仍部分完成。已实现工具级受限表单转发，见[阶段审查](docs/devlogs/2026-12-21-UAMB-013.md)。
M1 remains partial. Approved tool forms are supported. See the stage review.

## UAMB-014 · agent/codex/uamb-014

按服务转发单条文本 Sampling，M1 部分完成。参见[阶段复审](docs/devlogs/2026-12-21-UAMB-014.md)。
Per-peer single-message sampling implemented. M1 remains partial. See the stage review.

## UAMB-015 · agent/codex/uamb-015

[首项验收与 Codex 配置 / First gate and Codex setup](docs/M1_ACCEPTANCE.md) · [阶段复审 / Review](docs/devlogs/2026-12-21-UAMB-015.md)

真实 Codex CLI 通过无密钥 stdio 验收，M1 仍部分完成。未变更运行代码。
Real Codex CLI passed keyless stdio checks. M1 remains partial. Runtime unchanged.

## UAMB-016 · agent/codex/uamb-016

Electron 概览新增已授权 stdio 服务的按需检测。M1 仍部分完成，详见[复审](docs/devlogs/2026-12-21-UAMB-016.md)。
Electron Overview now checks approved stdio servers on demand. M1 remains partial.

## UAMB-017 · agent/codex/uamb-017

[桌面授权](docs/BUILD_GUIDE.md#peer-approval)支持选择、摘要、重新批准和本次运行撤销，仅限健康检查。M1 部分完成。见[复审](docs/devlogs/2026-12-22-UAMB-017.md)。
Session-only approval management for health checks. M1 remains partial.

## UAMB-018 · agent/codex/uamb-018

[仅共享工具](docs/BUILD_GUIDE.md#share-tools)已接入桌面，按次确认，停止后撤权。M1 部分完成，见[复审](docs/devlogs/2026-12-22-UAMB-018.md)。
Desktop tool sharing requires fresh approval per launch. Stop revokes the token. M1 remains partial.

## UAMB-019 · agent/codex/uamb-019

[复审](docs/WEB_ROADMAP_REVIEW.md)确认交付顺序偏离，转为通用网页优先。[Web 0.1](app/web/README.md)及 Gateway 0.15 提供手动网页调用和中断反馈。M1/M2 均部分完成。
Generic web access now takes priority. The preview supports manual calls and shutdown feedback. M1 and M2 remain partial.

## UAMB-020 · agent/codex/uamb-020

[Web 0.2](app/web/README.md)支持清单发现、按轮识别与结果关联。M2 部分完成，见[阶段复审](docs/devlogs/2026-12-22-UAMB-020.md)。
Web 0.2 links approved web turns through tool discovery and per-turn IDs. M2 remains partial.

## UAMB-021 · agent/codex/uamb-021

[Web 0.3](app/web/README.md)在首轮地址变化后要求重新确认，支持空白富文本输入框。详见[复审](docs/devlogs/2026-12-22-UAMB-021.md)。
Web 0.3 supports confirmation after first-turn navigation and focused empty editors. M2 remains partial.

## UAMB-022 · agent/codex/uamb-022

[Web 0.4](app/web/README.md)新增独立段落请求识别、开放 Shadow DOM 聚焦回填和聚焦后草稿检查。M2 部分完成。
Web 0.4 adds paragraph detection, focused open shadow editor insertion and draft rechecks after focus. M2 remains partial.

## UAMB-023 · agent/codex/uamb-023

[Web 0.5](app/web/README.md)在同一标签刷新后保留未使用的轮次，重新核对账号和对话。见[路线复审](docs/devlogs/2026-12-22-UAMB-023.md)。M2 部分完成。
Web 0.5 offers same-tab reload recovery for an unused turn with fresh confirmation. M2 remains partial.

## UAMB-024 · agent/codex/uamb-024

[Web 0.6](app/web/README.md) 新增桌面端 Chrome 与 Edge 本机通信注册和检查、打开目录及弹窗连接检测。[复审](docs/devlogs/2026-12-23-UAMB-024.md)。M2 部分完成。
Web 0.6 adds desktop Chrome and Edge registration, inspection, folder opening and a popup connection test. M2 remains partial.

## UAMB-025 · agent/codex/uamb-025

[UAMB Local 0.6](app/PORTABLE.md) Windows、Linux x64 便携预览通过 CI 启动检查。Windows Edge 已从扩展取得 Node 版本。[复审](docs/devlogs/2026-12-23-UAMB-025.md)。M2 部分完成。
Portable x64 previews passed launch checks on both systems. The Edge popup returned the Node version. M2 remains partial.

## UAMB-026 · agent/codex/uamb-026

[0.7 自动任务与服务管理](docs/ACCEPTANCE-026.md) · 便携版在已核对的对话网址上逐轮执行受限任务。服务配置、工具权限、历史、笔记、取消和紧急停止已接入中文桌面入口。真实平台、协议与安装仍有未验收范围。
Portable 0.7 adds automatic turns on approved chat URLs, service management, task grants, history, notes and emergency stop. Live platforms, protocol coverage and distribution remain partial.

## 2026-12-23 · UAMB-027 · 0.7.1

[首发诊断及验收 / Send diagnostics and acceptance](docs/devlogs/2026-12-23-UAMB-027.md) · agent/codex/uamb-027 · #38 → 1c83810。已复现富文本换行误判，真实 ChatGPT 受访问限制。Rich text false rejection reproduced. Live ChatGPT blocked.

[PR #39](https://github.com/luckierboria-coder/General-Projects/pull/39) · caf5b02 · [构建与测试 / Build and tests](https://github.com/luckierboria-coder/General-Projects/actions/runs/51261829028)。Chrome 富文本模拟页单次连接、三条发送、两次 echo，Windows 便携包 Edge 模拟页列目录及读取通过。下一步用固定网址实际验收。Chrome rich-text fixture verified one connection, three sends and two echo calls. Packaged Edge fixture passed list/read. Live fixed-URL validation remains open.

## 2026-12-23 · UAMB-028 · 0.7.2

agent/codex/uamb-028 · #39 b2dd527 → [动态编辑框与提前提交 / Remount and early submission](docs/devlogs/2026-12-23-UAMB-028.md)。本地复现旧版错过首轮请求，已在模拟页验证修复。真实 ChatGPT 访问受限。Reproduced the missed first request on fixtures. Live acceptance blocked.

[PR #40](https://github.com/luckierboria-coder/General-Projects/pull/40) · f41197b · [Windows / Chrome / Edge CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/51272589232)。本地 11 项任务及 4 项打包原生通信测试通过。真实对话仍待核查。Eleven local automation tests and four packaged native tests passed. Live chat remains unverified.

## 2026-12-23 · UAMB-029

agent/codex/uamb-029 · #40 fe3ebcf · [恢复原版主程序与扩展 AI 连接 / Restore original entry and extend AI connections](docs/devlogs/2026-12-23-UAMB-029.md)。原生调用优先，网页扩展补充。Native MCP first, optional web fallback.

[PR #41](https://github.com/luckierboria-coder/General-Projects/pull/41) · 586d87b → bab105e → 8f5587a · [便携构建 / Portable CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/51274989117) · [Windows 原版文件调用 / Windows upstream file calls](https://github.com/luckierboria-coder/General-Projects/actions/runs/51274637395/job/158387429358)。恢复原版总览和服务，新增三种客户端格式、八组候选网页规则，待验证在线账号。
Restored upstream overview and services, added three client formats and eight candidate website profiles. Live accounts are unverified.

## 2026-12-24 · UAMB-030 · 0.8.1

agent/codex/uamb-030 · #41 e473a71 · [提交确认和接收分段日志 / Delivery confirmation and receipt traces](docs/devlogs/2026-12-24-UAMB-030.md)。真实网页未验收。Live acceptance pending.

[PR #42](https://github.com/luckierboria-coder/General-Projects/pull/42) · 90f0130 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/51497594576) · [Windows x64](https://github.com/luckierboria-coder/General-Projects/actions/runs/51497594576/artifacts/17731588383) · [网页扩展 / Extension](https://github.com/luckierboria-coder/General-Projects/actions/runs/51497594576/artifacts/17733040041)。Chrome 模拟页面与本机两次调用通过，Windows 便携版自检通过。真实站点 HTTP 403。
Chrome fixture passed with two local tool calls. Windows portable self-check passed. HTTP 403 blocked live validation.

## 2026-12-24 · UAMB-031 · 0.8.2

[PR #42](https://github.com/luckierboria-coder/General-Projects/pull/42) · [提交确认回归 / Submission regression](docs/devlogs/2026-12-24-UAMB-031.md)。线上未验收。Live verification pending.

20ee071 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/51502484813) · [Windows x64](https://github.com/luckierboria-coder/General-Projects/actions/runs/51502484813/artifacts/17734286181) · [扩展 / Extension](https://github.com/luckierboria-coder/General-Projects/actions/runs/51502484813/artifacts/17733398586)。八项通过，在线任务跳过。Eight jobs passed, public web skipped.
