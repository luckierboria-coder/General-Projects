# UAMB · 2026-12-22 路线审核 / Roadmap review

**有偏离，集中在交付顺序和验收口径。** 016–018 的权限、健康检查、工具共享符合 M1，但 018 结束时仍然不能从普通 AI 网页触发本机调用。用户明确网页优先并覆盖整个市场，不能把单一供应商适配或 CLI 测试当作网页交付。
**Delivery priorities drifted.** Stages 016–018 met M1 needs, yet ordinary AI pages had no user-facing bridge. The current priority is broad web coverage. A single provider or CLI test cannot establish it.

## 对照依据 / Evidence

[原始需求](USER_REQUIREMENTS.md) §§1–5、9–11、14 · [里程碑](../ROADMAP.md) · [上次审核](ROADMAP_REVIEW.md) · [上游 0.3.3](https://github.com/haseebgb92/ChatGPT-MCp/tree/1e31c648c50f0cd135e2cc3164314fb4e2a61714)

| 项目 / Gate | 上游、差距和纠偏 / Findings and action |
|---|---|
| M0 | 开工时 main 955538e 没有 UAMB，#11–30 依次依赖，未合并。源码快照不等同独立 Fork。按依赖次序审查，不能把开发分支称作正式发布。Main lacked UAMB. Twenty stacked PRs were open. Snapshot only, no independent fork or release. |
| M1 | 上游 src/main.js 的 startTunnelImpl 要求密钥，bundled/local-mcp/server.js 已有独立 stdio。新增本地入口、目录授权、工具代理和无模型密钥验收。OAuth、远程认证、完整协议和生命周期仍未验收。Original tunnel needs credentials. Standalone stdio was inherited. Local access passed, full protocol and remote auth remain open. |
| M1 恢复 / Recovery | 上游 src/service-recovery.js 重启服务，不解决单次工具执行是否已生效。019 修复停止时客户端悬挂，明确结果未知。禁止重放有副作用的操作。Upstream service restarts do not settle individual calls. Return an unknown outcome on stop without replay. |
| M2 | 上游 bundled/browser-companion/extension/background.js 管理受控标签、暂停和接管。018 时该目录仍为原版。019 复用原生通信封包、扩展配对、注册及样式，新增独立、无站点白名单的 MV3 入口。Original tab controls were unchanged. The new generic entry adapts native framing, identity checks, registration and styles. |
| M3–6、M11 | Codex CLI 有真实工具证据。所有商业 AI 网站仍需逐端测试。通用选区模式不需要供应商 API，不能推断 Native MCP、特定订阅权益或自动对话可用。Real Codex CLI evidence only. Website, plan and model modes need separate verification. |
| M7–10、M12 | 尚无完整技能管理、持久任务、长期记忆、跨账号隔离或桌面发行验收。当前下载包仍依赖 Node 24。Skills, durable tasks, memory, account isolation and installers remain open. |

## 现在如何交付 / Delivery policy

1. 网页通用路径优先。保留用户已有 AI 入口，先支持用户选择或粘贴标准请求、明确审批、本地执行、预览及手动返回。无站点名单限制。Keep the generic selection and paste flow available to any compatible site.
2. 有官方接口时独立核验 Native/Remote MCP。专用适配器作为可选增强，按域名、账号、会话、模式与浏览器记录真实结果。禁止读取凭据、使用未授权接口或声称模拟网页等同线上平台。Verify official interfaces separately. Optional adapters require real site evidence without credential collection or private APIs.
3. 下一项优先验证浏览器工具栏真实授权、跨标签与刷新、同 URL 会话变化、多个编辑器和兼容回退。随后按站点规则验证真实网页。不要因单家登录受阻停止通用测试。Next prioritize actual toolbar permissions, session changes, reloads, ambiguous editors and fallback behavior. Keep generic verification independent of individual logins.

[安装与自测](../app/web/README.md) · [兼容性](COMPATIBILITY_MATRIX.md) · [测试边界](TEST_REPORT.md)
