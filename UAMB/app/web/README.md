# UAMB Web 0.7 · 通用网页预览 / Website-independent preview


0.7 自动任务请看便携版根目录的中文使用说明。以下内容主要说明手动模式。For automatic tasks use the portable dashboard, approve one task and press Alt+Shift+U in its target tab. The rest of this guide describes manual mode.
任何允许扩展运行的普通 HTTP(S) 顶层网页均可尝试。无需站点白名单、模型密钥、登录信息或网页私有 API。当前为用户选取、逐次确认、手动发送的 Browser Bridge。尚未逐站验证，不能保证所有网页兼容。仅在站点规则允许时使用。
Try on ordinary HTTP(S) top-level pages that allow extensions. No provider allowlist, model key, login data or private API required. This is a user-mediated Browser Bridge. Site compatibility is unverified. Respect site rules.

## 安装 / Install

使用 Node.js 24。完整解压后固定目录位置，在包含 gateway.mjs 的目录运行一条命令。脚本为当前用户注册 org.uamb.web，输出宿主路径和扩展 ID。Windows 修改当前用户注册表，Linux 写入浏览器 NativeMessagingHosts。移动目录后重新注册。
Use Node.js 24. Extract the whole archive to a stable location. Run one command beside gateway.mjs. Registration writes a per-user native host and prints its location and extension ID. Repeat after moving.

| 浏览器 / Browser | Windows | Linux |
|---|---|---|
| Chrome | `node web/register-windows.mjs` | `node web/register-linux.mjs` |
| Edge | `node web/register-windows.mjs --edge` | `node web/register-linux.mjs --edge` |
| Chromium | 尚未验证 / unverified | `node web/register-linux.mjs --chromium` |

在扩展管理页开启开发者模式，加载已解压的 web/extension 文件夹。核对 ID。受管理设备若禁止此操作，请遵守管理员策略。不要加载来源不明的副本。
In the extensions manager, enable developer mode, load unpacked web/extension and verify the ID. Respect managed browser restrictions. Use a trusted copy only.

## 多轮会话 / Linked turns

1. 打开任意允许此类交互的聊天网页，先进入固定会话。点击扩展，选择“体验”可用内置的 Node 版本查询演示流程，无需令牌。若想使用自己的 MCP 工具，选择“生成工具清单”，填写自己桌面端的共享地址和令牌，点击“读取清单”。只有外部工具会列出。核对后再将清单填入网页。工具名和参数名可能包含敏感信息。
   Start in a stable conversation. Demo uses a fixed Node version query without a token. For shared tools choose Start session, enter the trusted desktop share URL and token, then select List tools. Review names and argument summaries before sharing.
2. 手动发送清单和任务。要求助手仅返回一个 JSON 代码块，例如下方格式。用清单中的实际编号、工具和参数替换示例。清单只提供顶层参数名、类型及必填标志。网关仍校验完整参数。
   Send the instructions and task manually. Ask for one JSON code block using the current ID and a listed tool. The catalog summarizes top-level fields. Full validation stays at the gateway.

```json
{"uamb":"<Turn ID>","tool":"ext_demo__echo","arguments":{"text":"hello"}}
```

3. 回复完整显示后重新打开扩展。未选中文本时，扩展在代码块和普通段落（含纯文本 div）各最近 80 项中查找本轮可见请求。多个匹配项或特殊排版请选中需要的 JSON，或手动粘贴。检查参数，再次填写同一连接信息并确认一次。网页无法自行触发调用。
   Reopen after the reply renders. With no selection, the popup checks visible matches among the last 80 code elements and last 80 paragraph or text-only div elements. Select or paste JSON when ambiguous. Verify the arguments and re-enter the same credentials before approving. Pages cannot initiate calls.
4. 返回的 uambResult 标记原请求，next 用于下一次请求。核对后复制或填入并自行发送。每次调用都需要确认。点击“结束”清除当前会话，不会停止桌面共享。
   The result references the original turn and supplies the next ID. Review and send it manually. Each call needs fresh approval. End clears the conversation binding only.

会话有效期为创建后十分钟。首条消息若在同一文档内改变网址且账号和原有会话标记未变，重新打开弹窗，核对当前请求并勾选“同一账号的同一对话”后才能执行。若不是同一对话，请结束会话。后续换网址或可识别账号变化后需重开会话。执行请求一经接受就消耗编号。失败或中途取消后先核对副作用，再重新生成清单。不要在共享设备上依赖网页标记进行身份验证。
Sessions expire ten minutes after creation. After a first-message URL change within the same document, reopen and confirm the same account and chat before running. Existing account and conversation markers must match. End if unsure. Later navigation or detectable account changes require a fresh session. IDs are consumed before invocation. Verify side effects before restarting after failures. Page markers are not identity verification.

## 两分钟自测 / Quick check

1. 在普通网页选中下面一行 JSON，然后点击扩展图标。也可以打开扩展后手动粘贴并点击“检查请求”。Select the following JSON on a normal page and open the popup, or paste it there and click Review.

```json
{"tool":"local_terminal","arguments":{"command":"node_version"}}
```

2. 核对来源和请求，点击“确认执行一次”。扩展临时启动本机网关，仅查询 Node 版本，不会开放 Shell。Review the origin and payload, then choose Run once. This fixed diagnostic starts a temporary local gateway and returns the Node version.
3. 检查返回值，按需复制，或点击“填入空白输入框”。输入框必须可见且为空。多个编辑框时请先聚焦目标输入框再打开扩展，无法确定时手动复制。网站可能立即读取或处理已填入的内容。扩展不会点击发送。Review the result. Copy it or insert it into a visible empty editor. With multiple editors, focus the intended one before opening the popup. Copy manually if unsure. Sites may process input immediately. The extension does not press Send.

## 调用自选工具 / Shared tools

在桌面选择“仅共享工具”，或使用网关说明中的本机 HTTP 注册表和授权范围。将清单 @demo.echo 转为 ext_demo__echo。例子仅在对应工具确实存在时可用。
Use a trusted desktop tool-only share or a scoped loopback gateway. Map @demo.echo to ext_demo__echo. The following example requires that actual tool.

```json
{"tool":"ext_demo__echo","arguments":{"text":"hello"}}
```

可以要求任意聊天助手“若需要工具，请只输出一条 JSON，格式为 tool 和 arguments，等待我手动返回结果”。无需平台识别。只在扩展弹窗填写自己桌面显示的地址和令牌，禁止把令牌发给网页或模型。核对每项参数，第三方工具可能产生副作用。不要批准不熟悉的请求。
Ask any assistant to output one JSON request with tool and arguments, then wait for your result. Enter only your own desktop URL and token in the popup. Never send secrets to the page or model. Check each argument. Third-party tools may have side effects.

## 限制与移除 / Limits and removal

仅接受单个 JSON 对象，最长 4096 字符。只返回有限长度文本。切换标签、刷新或路由变化后请重新选择。相同 URL 内的账号切换无法可靠识别。取消、超时和断线无法撤销已发生的操作，请先核查执行结果。未支持自动多轮调用、跨域子框架、隐式账号识别或自动重放。
One JSON object up to 4096 characters. Bounded text results only. Re-select after tab, document or route changes. Same-URL account switches cannot be reliably detected. Check outcomes after cancellation, timeout or disconnection. No automatic multi-turn calls, cross-origin frame support or automatic replay.

移除扩展后删除注册输出中的宿主清单。Linux 可删除对应 wrapper。Windows 仅删除相应浏览器当前用户 NativeMessagingHosts 下的 org.uamb.web 子键。若共用宿主，先移除所有相关注册再删除程序目录。
Remove the extension and its registered manifest. On Linux remove the wrapper. On Windows remove only the org.uamb.web subkey under the selected browser's current-user NativeMessagingHosts. Remove all registrations sharing the host before deleting its directory.

## Web 0.4

支持独立 JSON 和完整的 Markdown JSON 围栏。针对开放 Shadow DOM，先聚焦空白编辑器，再打开扩展。聚焦时恢复草稿会阻止填入。封闭组件请手动复制。
Standalone JSON and complete JSON fences are supported. Focus an empty editor in an open shadow root before opening the popup. Restored drafts block insertion. Copy manually for closed components.

## Web 0.5 · 刷新恢复 / Reload recovery

在同一个标签页刷新后重新打开扩展。完整网址和可见的账号、会话标记必须与保存时一致。当前轮次仍有效时，核对账号和对话后勾选确认，重新提供共享连接信息并逐次批准。演示无需连接信息。不会恢复批准、自动重试或延长十分钟期限。若未恢复，先确认上次执行结果，再生成新清单。
Reopen after reloading the same tab. The exact URL and available account and conversation markers must match. For a valid turn, confirm the account and chat, re-enter share details unless using Demo, and approve once. No approval restoration, automatic retry or extension of the ten-minute deadline. If recovery fails, verify the last outcome before starting again.

新增 storage 权限，仅在浏览器会话内保存标签对应的轮次编号、工具名、文档编号、期限和校验摘要。未保存令牌原文、请求、结果或聊天内容。结束会话、关闭标签或浏览器重启后不能恢复。无法判断账号时请结束会话。
The new storage permission keeps per-tab turn IDs, tool names, document IDs, deadlines and fingerprints in browser session memory. No plaintext tokens, tool payloads, results or chats are saved. End, tab close and browser restart prevent recovery. End if identity is uncertain.

## Web 0.6 · 注册与连接 / Setup and connection

使用配套桌面端时，展开“网页扩展”，选择 Chrome 或 Edge。点击“检查注册”只读核对本机配置。需要时点击“注册本机通信”，核对路径后确认。点击“打开扩展目录”，按上方安装步骤手动加载。桌面版使用自己的扩展目录和共享启动脚本。不要再从另一份解压包重复注册。
In the companion desktop app, expand Web extension and choose Chrome or Edge. Check inspects registration without writing. Register host requires confirmation. Open folder and load the unpacked extension manually as above. The desktop app uses its own extension folder and shared launcher. Avoid registering a second copy.

独立压缩包无需桌面端。在安装命令末尾加 `--check` 可只读检查。注册成功并不保证浏览器已加载扩展。打开弹窗，点击“检测连接”。这只向本机宿主发出固定的 Node 版本查询，不读取聊天作为参数、不消耗轮次、不测试第三方服务。失败时核对浏览器、扩展 ID、Node.js 和目录是否移动。
The standalone archive works without the desktop app. Append `--check` to a registration command for read-only inspection. Registration does not prove browser connectivity. Select Test connection in the popup for a local Node version query. It uses no chat arguments, consumes no turn and does not test external tools. Check the browser, extension ID, Node.js and installation path on failure.
