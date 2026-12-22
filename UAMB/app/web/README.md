# UAMB Web 0.1 · 通用网页预览 / Website-independent preview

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

## 两分钟自测 / Quick check

1. 在普通网页选中下面一行 JSON，然后点击扩展图标。也可以打开扩展后手动粘贴并点击“检查请求”。Select the following JSON on a normal page and open the popup, or paste it there and click Review.

```json
{"tool":"local_terminal","arguments":{"command":"node_version"}}
```

2. 核对来源和请求，点击“确认执行一次”。扩展临时启动本机网关，仅查询 Node 版本，不会开放 Shell。Review the origin and payload, then choose Run once. This fixed diagnostic starts a temporary local gateway and returns the Node version.
3. 检查返回值，按需复制，或点击“填入空白输入框”。输入框必须唯一、可见且为空。网站可能立即读取或处理已填入的内容。扩展不会点击发送。Review the result. Copy it or insert it into one visible empty editor. Sites may process input immediately. The extension does not press Send.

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
