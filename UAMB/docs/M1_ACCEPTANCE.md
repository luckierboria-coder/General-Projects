# UAMB 0.14.0 · M1 验收 / Acceptance

2026-12-21 · [原始需求 §§2–4、末项 / Requirements](USER_REQUIREMENTS.md) · [路线 / Roadmap](../ROADMAP.md) · [测试 / Evidence](TEST_REPORT.md)

**首项关键验收通过，M1 部分完成。** 无模型密钥启动，Codex CLI 0.179.0 的 MCP 客户端通过 stdio 发现并调用文件和终端工具。终端只提供诊断。本次未登录、未发起模型对话，不能据此判断模型能否自主选用工具，也未验证网页或桌面产品。
**First gate passed, M1 partial.** The Codex CLI 0.179.0 MCP client discovered and invoked file and diagnostic tools without a model key over stdio. No login or model turn was used. Tool selection by a model and web or desktop products remain untested.

## Codex 配置 / Setup

保留整个网关包，将下面一节加入个人 ~/.codex/config.toml。替换 Node 24、入口和授权目录的绝对路径。Windows 可用 C:/UAMB/gateway.mjs 形式。只授权可信且无敏感信息的目录，删除 --terminal 可禁用诊断。
Keep the whole bundle. Add this section to ~/.codex/config.toml with absolute paths to Node 24, the entry and a trusted folder without secrets. Use forward slashes on Windows. Remove --terminal to disable diagnostics.

```toml
[mcp_servers.uamb]
command = "/absolute/path/to/node"
args = ["/absolute/path/to/gateway.mjs", "/absolute/path/to/project", "--terminal"]
```

临时抓取握手字段显示双方协商 2025-06-18。客户端声明 Elicitation 表单和 URL，未声明 Roots 或 Sampling。因此 --client-roots 下工具列表为空。要求双重目录授权的环境应保持严格模式，改用支持 Roots 的客户端。此配置仅适用于允许单独按本机目录授权的环境。
A temporary handshake trace showed 2025-06-18 and client form/URL elicitation capabilities, with no Roots or Sampling. Strict mode exposes no tools here. Keep strict mode and use a Roots-capable client if required. The example assumes local folder grants alone are acceptable.

## 对照清单 / Gate review

| 目标 / Gate | 已有证据 / Verified scope | 待验收 / Open |
|---|---|---|
| M0 | 保留上游源码及许可证，双平台 CI / upstream source, license and two CI targets | 独立 Fork / independent fork |
| 启动 / Startup | 独立网关、Electron 本地入口无需密钥 / keyless local launch | 原隧道仍需凭据，未联机复验 / legacy tunnel requires credentials, live test pending |
| 双向接入 / Roles | Codex → UAMB stdio，另有 UAMB → 官方 Filesystem 测试 / separate client and server tests | 远程服务接入 / remote peers |
| 传输与协商 / Transport | stdio、本机 HTTP 和 SSE，SDK 会话及能力测试 / loopback, SDK sessions and negotiation | 最新稳定规范逐项符合性、断线恢复 / full current spec and recovery |
| 聚合 / Aggregation | 授权服务、命名空间、工具、受限资源、模板及提示词 / approved peers, scoped tools, resources, templates and prompts | 注册、更新、健康检查全流程 / lifecycle and health management |
| 高级能力 / Advanced | Roots 撤权、受限表单及单条文本 Sampling / SDK revocation, form and text fixtures | 真实交互、更多输入类型 / live interaction and broader inputs |
| 会话 / Sessions | 进度、取消、通知、部分日志 / progress, cancellation, notifications and limited logging | SSE 稳定性、完整日志覆盖 / SSE stability and logging coverage |
| 安全 / Security | 本机令牌、目录授权、操作审计 / loopback tokens, directory grants and action audit | OAuth、远程认证、完整审计 / OAuth, remote authentication and full auditing |

下一项建议在现有 Electron 概览中显示已授权 MCP 服务的健康状态，验证服务不可用、授权失效及恢复，保持默认权限不变。M2 浏览器扩展与 M3 ChatGPT 普通聊天及 Instant 仍待实测。
Next, surface approved peer health in Electron and test failures, revoked approval and recovery with unchanged defaults. Browser integration and ChatGPT normal and Instant chat are still open.
