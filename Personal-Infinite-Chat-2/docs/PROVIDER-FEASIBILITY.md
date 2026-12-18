# Provider Feasibility — 简体中文

## 结论

**ChatGPT Plus 原生结构化 Tool Calling：可行，但不能通过 PIC1 当前固定版 @siwc/local 的 streamResponse 接口实现。**

官方支持路线是：公开 SIWC OAuth -> 获取并验证用户授权的 access_token -> 使用官方 OpenAI Node SDK 访问 https://api.openai.com/v1/responses -> 按 SIWC 预览要求通过 input 中的 additional_tools 项提供 function tools -> 接收结构化 function_call -> 本机执行 MCP -> 通过 function_call_output 返回结果。

这条路线使用用户自己的 ChatGPT 计划授权，不需要 OpenAI API Key，不使用账号池、不自动切换订阅、不访问未公开端点，也不解析普通文本 JSON。

## Provider 能力矩阵

| Provider | 认证 | 结构化工具调用 | 本机 MCP | 上下文状态 | 计费/额度 |
|---|---|---|---|---|---|
| ChatGPT Plus / SIWC Direct Responses | 每个用户独立 OAuth | 是；additional_tools / namespace function tools | 是；由 PIC2 本机 MCP Host 执行 | HTTP 每次发送完整 input；store:false；无 previous_response_id | 消耗用户 ChatGPT 计划共享额度 |
| OpenAI API | 独立 API Key | 是；标准 Responses function tools | 是；同一 MCP Host 映射 | 可按标准 API 能力选择；PIC2 初期统一本机管理完整上下文 | 独立 API 账单 |
| Mock Provider | 无真实凭证 | 是；确定性结构化事件 | 是；用于集成测试 | 测试输入 | 无费用 |
| PIC1 DevKit text stream | PIC1 既有授权 | 否；公开接口没有 tools/事件 | 不可原生连接 | 文本流 | PIC1 过渡接口，不作为 PIC2 Agent Provider |

## SIWC 约束

每个 HTTP Responses 请求必须：
- 设置 store=false。
- 设置 stream=true。
- input 携带本次请求所需完整历史。
- 不发送 previous_response_id。
- 使用 instructions 或 developer message；不能发送 role=system 的 message input item。
- 使用 namespace 或 additional_tools input item 提供 function/custom tools。
- 不依赖 tool_search、hosted MCP/connectors、Code Interpreter、file search、原生 computer use 或 image generation。

PIC2 通过本地 MCP Host 获取工具定义，不使用 OpenAI hosted MCP。工具 Schema 转换后作为 function tools 暴露；Runtime 对模型返回的参数再次按原始 MCP JSON Schema 校验。工具执行结果作为 function_call_output 返回。

## SIWC OAuth 生命周期

- 每台设备保存稳定 ext_agent_host_id。
- 首次注册使用 client_id=dynamic_agent_client 和真实应用名 agent_name_hint；保存回调签发的 client_id，后续重新授权必须复用该 client_id。
- 每次登录使用新 state、nonce、PKCE verifier；callback 使用 127.0.0.1 loopback，验证 state。
- Token exchange 使用公开 token endpoint；验证 ID Token 签名、issuer、audience、expiry、nonce 和用户身份。
- 只有 token response 的 granted scopes 包含 chatgpt.tokens.use.direct 才启用模型请求。
- access_token、refresh_token、id_token 分别受 OS 加密保护；刷新必须串行并原子替换旋转后的 refresh_token。
- 每个账号注册独立保存 client_id、sub、email、token 和 scopes。相同 email 不代表同一注册。
- 登出时按公开 revocation endpoint 撤销 refresh_token；网络失败时如实显示远端撤销未确认。
- 每个朋友必须用自己的 ChatGPT 账号完成授权。不得分享、轮换或共用凭证。

**额度提醒：** OpenAI SIWC 账号文档明确说明，Plus 用户在所有使用 ChatGPT 计划的应用间共享五小时使用额度；PIC2 不会创造独立额度。

## 不选 Codex app-server 的原因

Codex app-server 是官方可行替代方案，可通过 stdio 与应用通信，并由 Codex 运行本地 shell/MCP。PIC2 当前选择 direct Responses + 自建 Agent Runtime，是因为：
1. PIC2 明确要求自有 Agent Runtime、Context Engine 和统一工具审批/日志。
2. Direct Responses 已支持结构化 function tools，不需要将第二套完整 Agent Runtime嵌入应用。
3. 自建 MCP Host 可以同时服务 SIWC 和 OpenAI API Provider。
4. 直接路线的上下文约束明确，可由 PIC2 SQLite 与 Context Engine 统一处理。

若官方 direct route 后续取消函数工具支持，Codex app-server 可作为经过重新审计的备选 Provider Adapter；不得静默切换。

---

# Provider Feasibility — English

## Conclusion

**Native structured Tool Calling with ChatGPT Plus is feasible, but not through the pinned PIC1 @siwc/local streamResponse interface.**

The documented route is: public SIWC OAuth -> obtain and validate the user's authorized access_token -> call https://api.openai.com/v1/responses using the official OpenAI Node SDK -> provide function tools through input additional_tools items as required by the SIWC preview -> receive structured function_call -> execute locally through MCP -> return function_call_output.

This uses the user's own ChatGPT plan authorization. It needs no OpenAI API key, account pool, automatic subscription switching, undocumented endpoint or ordinary-text JSON parsing.

## Provider capability matrix

| Provider | Authentication | Structured tool calling | Local MCP | Context state | Billing/quota |
|---|---|---|---|---|---|
| ChatGPT Plus / SIWC Direct Responses | Independent OAuth per user | Yes; additional_tools / namespace function tools | Yes; executed by PIC2 local MCP Host | Full input per HTTP request; store:false; no previous_response_id | Consumes the user's shared ChatGPT plan allowance |
| OpenAI API | Separate API key | Yes; standard Responses function tools | Yes; mapped through the same MCP Host | Standard API options; PIC2 initially manages full context locally | Separate API billing |
| Mock Provider | No real credentials | Yes; deterministic structured events | Yes; integration tests | Test input | No charge |
| PIC1 DevKit text stream | Existing PIC1 authorization | No; public interface has no tools/events | No native integration | Text stream | PIC1 transition interface; not a PIC2 Agent Provider |

## SIWC constraints

Every HTTP Responses request must:
- Set store=false.
- Set stream=true.
- Include the complete required history in input.
- Omit previous_response_id.
- Use instructions or developer messages; an input message with role=system is rejected.
- Provide function/custom tools through a namespace or additional_tools input item.
- Avoid tool_search, hosted MCP/connectors, Code Interpreter, file search, native computer use and image generation.

PIC2 obtains tool definitions from its local MCP Host and does not use OpenAI-hosted MCP. Converted schemas are exposed as function tools; Runtime validates returned arguments again against the original MCP JSON Schema. Tool results return as function_call_output.

## SIWC OAuth lifecycle

- Persist a stable ext_agent_host_id per device.
- For first registration use client_id=dynamic_agent_client and the actual app name as agent_name_hint; retain the issued client_id and reuse it for reauthorization.
- Use fresh state, nonce and PKCE verifier per login; use a 127.0.0.1 loopback callback and validate state.
- Exchange the code through the public token endpoint; validate ID-token signature, issuer, audience, expiry, nonce and identity.
- Enable inference only when the token response's granted scopes include chatgpt.tokens.use.direct.
- Protect access_token, refresh_token and id_token with OS-backed encryption. Serialize refreshes and atomically replace rotating refresh tokens.
- Store client_id, sub, email, tokens and scopes separately for every account registration. Matching email addresses do not imply the same registration.
- Revoke refresh_token through the public revocation endpoint on sign-out. Report remote revocation as unconfirmed if the network fails.
- Each friend authorizes with their own ChatGPT account. Never share, rotate or pool credentials.

**Quota note:** OpenAI's SIWC account documentation explicitly says Plus users share their five-hour usage limit across all apps using their ChatGPT plan. PIC2 does not create a separate allowance.

## Why Codex app-server is not selected

Codex app-server is an official alternative. It communicates with the app over stdio and can run local shell/MCP tools. PIC2 currently chooses direct Responses + its own Agent Runtime because:
1. PIC2 explicitly requires its own Agent Runtime, Context Engine and unified tool approval/audit.
2. Direct Responses already supports structured function tools; embedding a second full Agent Runtime is unnecessary.
3. A PIC2-owned MCP Host can serve both SIWC and OpenAI API Providers.
4. Direct-route context requirements are explicit and can be managed uniformly by PIC2 SQLite and Context Engine.

If the official direct route later removes function-tool support, Codex app-server may be evaluated as an alternate Provider Adapter after a fresh audit; no silent switch is permitted.


## 2026-12-18 — GPT-6.2 Sol / Instant-like profile adaptation

The current official SIWC documentation provides an account-scoped model catalog and a documented Responses API example using `gpt-6.2-sol`. PIC2 must therefore discover models per authorized account rather than assume a static global model list.

Implementation rules:
- SIWC model discovery calls `GET https://api.openai.com/v1/models` with the selected account's OAuth access token.
- Only entries with `visibility === "list"` are shown. UI label comes from `display_name`; request model value is `slug`.
- Refresh the catalog when the user switches SIWC account/connection. Do not cache one account's catalog into another account.
- GPT-6.2 Sol is treated as structured-function-tool capable when it is present in the account catalog. It uses the SIWC `additional_tools` input-item route and normalizes only structured `function_call` response items.
- GPT-6.2 Sol supports reasoning effort `low`, `medium`, `high`, `xhigh`, and `max`; it rejects `none`. PIC2's default is `low`, with per-request override available.
- `low` is an Instant-like latency/effort profile, **not a claim that PIC2 can exactly reproduce ChatGPT UI Instant routing, scheduling, or adaptive behavior**. The model picker label remains GPT-6.2 Sol; do not label the API profile as an exact "Instant" mode.
- If the selected account does not return the model in its visible catalog, PIC2 must not force the slug or silently fall back to another model.
- Live SIWC validation still requires a user-authorized account; CI tests only the catalog parser, request construction and Mock Provider path.

Official references:
- SIWC models and inference: https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference
- SIWC preview limitations: https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations
- GPT-6.2 Sol model: https://developers.openai.com/api/docs/models/gpt-6.2-sol
- Reasoning effort guide: https://developers.openai.com/api/docs/guides/reasoning
