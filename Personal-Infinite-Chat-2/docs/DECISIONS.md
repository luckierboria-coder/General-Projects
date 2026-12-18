# PIC2 Decision Records — 简体中文

## ADR-0001：Plus 原生 Tool Calling 路线（2026-12-15）

**决定：** PIC2 使用官方 SIWC OAuth + direct Responses API + input additional_tools/namespace function tools。

**原因：** PIC1 固定版 @siwc/local 仅暴露文本流接口；但官方 SIWC 预览文档明确允许 function/custom tools 通过 additional_tools 输入项或 namespace 提供。Responses API 返回结构化 function_call，PIC2 可以将其映射到 MCP Client.callTool，并返回 function_call_output。

**不采用：** 解析助理文本中的 JSON 代码块；读取 PIC1 私有凭证文件；调用未公开端点；自动回退到 API Key；直接嵌入 Codex app-server 作为唯一 Agent Runtime。

**限制：** SIWC HTTP 必须 store:false、stream:true、每次发送完整 input，不能使用 previous_response_id；不支持 hosted MCP、tool_search、Code Interpreter、file search、原生 computer use 等功能。

## ADR-0002：MCP SDK 与 Transport（2026-12-15）

**决定：** 使用官方 MCP TypeScript SDK v2.5.0；首批采用 STDIO Client Transport。

**原因：** v2 将 client/server 包拆分，Node >=20，许可证 Apache-2.0；PIC2 Node 24 兼容。动态 Server 管理由 MCP Host 负责。

## ADR-0003：Windows 执行隔离（2026-12-15）

**决定：** 采用 AppContainer + Job Objects + 原生 Process Broker 作为 M2 目标方案。

**原因：** Job Objects 管理进程树和资源但不是沙箱；AppContainer 提供 OS 访问边界。需要在启动前建立 AppContainer 与 Job 限制。

**状态：** 设计决定，尚未实现或实测。若原生隔离不可建立，必须失败关闭或让用户明确批准降级；不得静默使用普通 spawn。

---

# PIC2 Decision Records — English

## ADR-0001: Native Plus Tool Calling route (2026-12-15)

**Decision:** PIC2 uses official SIWC OAuth + direct Responses API + input additional_tools/namespace function tools.

**Reason:** PIC1's pinned @siwc/local exposes only a text stream, but OpenAI's official SIWC preview documentation explicitly allows function/custom tools through additional_tools input items or namespaces. Responses API returns structured function_call items that PIC2 maps to MCP Client.callTool and returns as function_call_output.

**Rejected:** parsing JSON code blocks in assistant text; reading PIC1 private credential files; undocumented endpoints; automatic API-key fallback; embedding Codex app-server as the only Agent Runtime.

**Constraints:** SIWC HTTP requires store:false, stream:true and complete input on every request; previous_response_id is unavailable. Hosted MCP, tool_search, Code Interpreter, file search and native computer use are unsupported.

## ADR-0002: MCP SDK and transport (2026-12-15)

**Decision:** Use the official MCP TypeScript SDK v2.5.0, starting with STDIO Client Transport.

**Reason:** v2 splits client/server packages, requires Node >=20 and is Apache-2.0; PIC2's Node 24 is compatible. MCP Host owns dynamic server management.

## ADR-0003: Windows execution isolation (2026-12-15)

**Decision:** AppContainer + Job Objects + a native Process Broker is the M2 target.

**Reason:** Job Objects manage process trees and resources but are not a sandbox; AppContainer provides an OS access boundary. Both must be established before execution starts.

**Status:** Design only; not implemented or tested. If native isolation cannot be established, fail closed or require explicit approval for a lower-isolation mode; never silently use ordinary spawn.
