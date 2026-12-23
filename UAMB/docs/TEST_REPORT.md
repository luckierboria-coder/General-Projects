# 结果 / Results

[Windows and Linux CI · 02f9084](https://github.com/luckierboria-coder/General-Projects/actions/runs/50720219657)

- npm run check — Linux 上游 43 项通过 / 43 Linux upstream tests passed.
- npm run test:gateway — Node 24，源码及构建产物各两组 / two cases each against source and bundle.
- SDK 无密钥启动、工具发现、中文文件、pwd 和 node_version 实际调用通过；拒绝越界、链接逃逸、命令拼接与额外参数。
- SDK launched without model credentials, discovered tools, read UTF-8 and executed fixed commands. Traversal, link escape, injected commands and extra arguments were denied.
- Linux 解压包独立复测通过 / Extracted Linux-tested ZIP passed outside the source tree.
- 未覆盖真实 AI 账号或安装升级 / Provider accounts and installer upgrades untested.

## 0.2.0 · 2ad6d45

Linux Node 24 · npm run test:gateway · 6/6。三项 stdio 测试使用独立解压产物，包括双服务并发和跨目录拒绝。三项内存测试验证能力缺失、断线重连和取消。
Three stdio tests used the extracted ZIP including parallel multi-root reads and traversal denial. Three SDK in-memory tests covered missing capabilities, reconnect and cancellation.

## 0.3.0 · 981c6ff

Node 24 Linux · npm run check 43/43 · npm run build:gateway · npm run test:gateway 8/8 twice.
解压复测时四项进程测试指向解压包，另四项直接验证源模块。验证两种 HTTP 传输读取、令牌权限、跨会话拒绝、删除与无效来源。未测真实平台、负载上限及长时间过期。
On the second run four process tests targeted the extracted gateway and four module tests used source. Covered both HTTP transports, scoped reads, cross-session denial, deletion and invalid origins. Provider integrations, saturation and long idle expiry remain unverified.

## 0.4 · b117344

Linux Node 24 · npm run check 43/43 · npm run test:gateway 10/10 · npm run build:gateway.
独立解压包经网关测试及官方文件服务回读。新增生命周期断言在源码复测，终止一个会话释放其子进程，其他会话仍可响应。
Extracted gateway passed the integration suite and official filesystem read. Source lifecycle checks confirmed terminating one session stops its worker while another remains responsive.

复现 / Reproduction
1. 在临时目录准备已审核的 @modelcontextprotocol/server-filesystem 2.5.0，将 dist 内容、package.json 和 node_modules 放在同一目录。Prepare the reviewed package with dist contents, package.json and dependencies together.
2. 创建 sample/file.txt，内容为 real-read。按 app/GATEWAY.md 配置 files，指定 --read-only 和 sample 绝对路径。Create the sample, configure files as documented and pin the reviewed manifest.
3. From app run node scripts/check-approved-filesystem.mjs /absolute/registry.json /absolute/package/sample/file.txt. 通过 GATEWAY_ENTRY 指定解压后的 gateway.mjs。Set GATEWAY_ENTRY to test the extracted build.

## 0.5 · 3dd7657
Linux Node 24 · npm run check 43/43 · npm run build:gateway · npm run test:gateway 14/14 twice (source and GATEWAY_ENTRY pointing to extracted gateway, module tests use source).
两个夹具服务使用同名目录。覆盖分页、参数校验、URI 重写、嵌入资源授权、跨服务与跨令牌拒绝。真实服务仅测文件读取。
Two peers shared catalog names. Covered pagination, validation, URI mapping, embedded resources and cross-token denial. Real-server tests covered file access only.

使用 0.4 测试目录，为 files 服务移除 tools，只设置 file 类型的 report 授权指向 sample/file.txt。创建同目录 other.txt。审核并固定新哈希后运行以下命令。
Use the 0.4 fixture with no tools and one file grant named report pointing at sample/file.txt. Create a sibling other.txt, review and pin the new manifest digest, then run

    node scripts/check-file-resource.mjs /absolute/registry.json file:///absolute/package/sample/other.txt

## 0.6 · 6c2a7a3
Linux Node 24 · npm run check 43/43 · npm run build:gateway · npm run test:gateway 16/16. Extracted gateway exercised via GATEWAY_ENTRY. Direct module tests still use source.

同一令牌创建 Streamable HTTP 和 SSE 会话。夹具验证精确 URI、取消、目录撤销和恢复、订阅恢复及隔离。stdio 测试验证入口替换后拒绝重连。官方文件服务仅验证单文件读取。未实测第三方生产服务通知或长期负载。
Two sessions share one bearer token. Fixture tests cover exact URI filtering, unsubscribe, removal, reappearance, restart and isolation. The stdio test rejects a changed entry. Official filesystem coverage is limited to file access. No production notification or soak tests.

## 0.7 · f959eca

Linux Node 24 · npm run check 43/43 · npm run build:gateway · npm run test:gateway 20/20 twice.
解压后通过 GATEWAY_ENTRY 测试进程入口，模块测试仍使用源码。两台测试服务验证分页、重复通知、同名工具隔离、撤销、无效格式及恢复。独立测试覆盖发现失败、断线后的迟到结果和调用期间撤销。官方文件系统服务仅回归读取，未实测其工具通知。
Process tests ran against source and extracted entry points. Unit tests used source modules. Two fixtures verified pagination, duplicate events, peer isolation, withdrawal and schema recovery. Unit cases covered failed discovery, stale scans and in-flight calls. Official filesystem 2.5.0 was used for read regression only.

## 0.8 · 65c4c6c

Linux Node 24 · npm run check 43/43 · npm run build:gateway · npm run test:gateway 25/25 twice.
进程测试分别针对源码及独立解压入口，模块测试使用源码。测试服务覆盖工具、资源和提示词并发进度，三种传输的工具取消，迟到消息及重复令牌。官方文件服务回归只读工具及单文件授权。
Process tests ran against source and extracted gateway. Module tests used source. Fixtures covered concurrent tool, resource and prompt progress, tool cancellation over all three transports, late updates and token reuse. Official filesystem tests verified read-only tool and single-file access only.

## D01 · 1cd970d / b14ddde

Linux Node 24 · npm run check 43/43。npm run test:gateway 初次 25/26，复测 26/26。npm run build:gateway 成功，GATEWAY_ENTRY=dist/gateway/gateway.mjs 复测 26/26。见 [SSE 偶发问题](../KNOWN_ISSUES.md)。
Local checks passed 43/43. Gateway tests passed 26/26 on rerun and against the build after one intermittent SSE failure.

新增测试验证无令牌拒绝、重新启动令牌轮换、只读读取、可选 pwd、停止监听和剪贴板保留。Electron CI 替代目录选择对话框，操作概览按钮并实际调用 SDK。未测试安装包、物理机、第三方 AI 账号。
Added auth denial, rotation, read, optional pwd, stop and clipboard checks. Electron CI stubs the folder picker and uses real UI buttons and SDK calls. Installer, hardware and AI accounts remain unverified.

[347046e CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50735386501) · Windows 和 Linux 桌面、网关四项任务通过。Both platforms passed desktop and gateway jobs.

## D02 · ee3507b · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50735992077)

Windows、Linux 网关源码和构建产物各 27/27，Electron 选择器替身启动后真实 SDK 列表、正文搜索、读取、pwd、停止通过。Linux 本地 npm run check 43/43，解压 ZIP 入口 27/27。另建 1501 个文件，验证第 1500 项与第 200 个匹配均正确提示可能截断。
Windows and Linux source and build suites passed 27/27 each. Electron used a stub picker and real SDK calls. Linux local checks passed 43/43 and the extracted gateway passed 27/27. A separate 1501-file case confirmed truncation flags at both caps.

## D03 · bcffd8e · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50737777880)

Linux 本地 npm run check 43/43、npm run test:gateway 28/28。npm run build:gateway 后打包，SHA-256 校验及 GATEWAY_ENTRY 指向解压网关的复测 28/28 通过。Windows/Linux Electron 验证文件详情、语法检查、活动日志及 D02 原流程。系统目录对话框用替身。会话阈值测试使用双令牌 HTTP，脱敏事件测试使用 stdio。
Local checks 43/43. Source and ZIP entry tests 28/28 each. Both Electron CI platforms validated metadata, syntax checks, activity records and D02 with a stub picker. Two HTTP sessions tested log thresholds. Stdio covered event redaction.

## UAMB-011 · e5db393 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50738845122)

Linux 本地 npm run check 43/43；npm run test:gateway 源码和 npm run build:gateway 解压后 GATEWAY_ENTRY 各 33/33。独立超时实验约 5012 ms 后返回空列表，下次请求恢复。Windows、Linux Electron 通过 SDK 实测权限撤销、读取、目录、语法及诊断，目录选择器用替身。
Linux local checks passed 43/43, source and extracted gateway 33/33 each. A separate unresponsive client case returned no tools after 5012 ms and recovered on the next request. Windows and Linux Electron tested Roots withdrawal and existing tools via SDK with a stub folder picker.

## UAMB-012 · a222deb · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50791550477)

Linux Node 24 · npm run check 43/43，npm run test:gateway 35/35，npm run build:gateway 完成。SHA-256 校验通过，GATEWAY_ENTRY 指向解压包 35/35。官方 @modelcontextprotocol/server-filesystem 2.5.0 只传 --read-only，源码及解压包均能通过 Roots 读取临时项目并在撤销后拒绝。双服务夹具使用 HTTP 和 SSE，验证错配拒绝、跨目录读取失败、只转发单一 URI、元数据过滤、在途撤销和会话隔离。
Linux checks passed 43/43. Source and extracted gateway tests passed 35/35. The official filesystem server received no project path in its arguments and read the temporary project through Roots. Withdrawal blocked subsequent access in both runs. HTTP/SSE fixtures checked bindings, sibling denial, one-URI forwarding, metadata removal, in-flight withdrawal and session isolation.

## UAMB-013 · 30ed6ee · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50793073444)

Linux Node 24 · npm run check 43/43。npm run test:gateway 40/40。npm run build:gateway 后 ZIP SHA-256 通过，GATEWAY_ENTRY 指向解压产物复测 40/40。独立超时测试约 45.1 秒取消反向请求，下一次调用保留 false。最初的首次取消用例超时，已修复并保留回归，见开发说明。
Linux passed 43 upstream checks and 40 gateway tests on source and extracted archive. A separate timeout case cancelled after 45.1 seconds and preserved false on the next call. The initial cancellation timeout is covered by a regression test and documented in development notes.

表单使用 SDK 客户端和测试服务模拟回答，覆盖 stdio、HTTP、SSE。桌面仅回归既有流程。未验证真实平台的表单展示。
SDK clients and a fixture peer exercised scripted responses over stdio, HTTP and SSE. Desktop checks cover existing flows only. Provider UI rendering remains unverified.

## UAMB-014 · 6b664a9 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50800559896)

Linux Node 24 · npm run check 43/43。npm run test:gateway 45/45。npm run build:gateway 后 ZIP SHA-256 校验通过，GATEWAY_ENTRY 指向解压包入口复测 45/45。另用脚本延迟回答，实测约 45.1 秒超时，下一请求恢复。
Local checks passed 43/43. Source and extracted gateway tests passed 45/45 each. Archive checksum verified. A delayed SDK response timed out after 45.1 seconds and the next request succeeded.

官方 MCP SDK 与测试服务覆盖 stdio、HTTP、SSE、未授权令牌、取消、拒绝、上下文及输入篡改、重复请求、目录撤权和元数据过滤。未使用真实模型账号，桌面测试仅回归已有功能。
SDK and fixture checks cover stdio, HTTP, SSE, token denial, cancellation, client refusal, context and input substitution, replay, Roots withdrawal and metadata filtering. No live model account. Desktop CI tests existing flows.

## UAMB-015 · 0.14.0 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50801921454)

Linux Node 24.22.3 · npm run check 43/43，源码与构建目录各 45/45。原 0.14.0 ZIP 的 SHA-256 校验通过。构建目录与解压包均通过 [Codex 检查](BUILD_GUIDE.md)。实验性 app-server 接口直接调用工具，未使用模型回复。
Linux checks passed 43/43. Source and built gateway each passed 45/45. Verified the existing ZIP checksum. Both the build and extracted package passed direct Codex CLI 0.179.0 app-server calls without a model turn.

- 工具发现仅有 local_read_file、local_terminal。读取随机标记，pwd 与临时目录真实路径一致。Only two tools discovered. Read a fresh marker and matched the canonical working directory.
- 读取真实存在的目录外文件、组合命令均返回 isError。严格 Roots 服务工具集合为空。Traversal to an existing sibling file and a compound command both returned errors. Strict Roots advertised no tools.
- [握手观察及未验收项 / Handshake observations and open gates](M1_ACCEPTANCE.md)

## UAMB-016 · [桌面复测 / Desktop retest](https://github.com/luckierboria-coder/General-Projects/actions/runs/50814075591)

Linux Node 24 · 既有检查 43/43，构建成功，源码 46/46。官方 Filesystem 2.5.0 服务仅授权 read_text_file，使用已审核注册表运行 node src/peer-health.mjs 返回 ready。多服务夹具覆盖入口变化、缺少批准、服务离线、缺少工具及 Roots 跳过。
Linux checks passed 43/43, build succeeded and source passed 46/46. The helper reported ready for the approved Filesystem 2.5.0 peer with read_text_file. Fixtures covered entry mutation, absent approval, outage, missing tool and Roots skip.

[首轮](https://github.com/luckierboria-coder/General-Projects/actions/runs/50813857235) Windows 桌面夹具误报离线。将故障标记改为相对已授权包目录定位，未更改权限。Windows、Linux 的 Electron 测试均通过，验证正常、离线、手动复查恢复、注册表变更后清空旧结果。使用测试服务和模拟目录选择器，未验证系统安装包。
The first Windows desktop fixture reported unavailable. Resolving the outage marker relative to the approved package fixed the test without broader permissions. Windows and Linux Electron passed ready, outage, manual recovery and clearing stale results after manifest change. Fixture service and picker stub, no installer test.

## UAMB-017 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50933220739)

Linux Node 24 · 原有检查 43/43，网关构建成功，源码 48/48。注册表测试覆盖隐藏参数、无效 JSON、入口变更、文件缺失、取消、重复确认及撤销后拒绝。另用官方 Filesystem 2.5.0 和已知注册表摘要，注入选择与确认回调，验证真实检查为 ready，撤销后为 unset。
Linux checks passed 43/43, build succeeded and source tests passed 48/48. Coverage includes redaction, malformed or missing files, changed entry, cancellation, concurrent prompts and revocation. With scripted selection and confirmation, real Filesystem 2.5.0 returned ready before revocation and unset afterwards.

Windows、Linux Electron 界面复测通过。原生文件选择和确认框由测试替身控制，测试服务按真实 stdio 连接。审核后修改注册表无法批准，重新审核可恢复检测。未测试人工对话框操作或安装包。
Electron checks passed on Windows and Linux using native dialog stubs and a stdio fixture. Mutation after review blocked approval, and fresh review restored checks. Manual dialog interaction and installers remain untested.

## UAMB-018 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50939391779)

Linux Node 24 · npm run check 43/43，构建成功，源码测试 50/50。配置与入口变化均拒绝启动。SDK 仅发现 echo，未列出的工具、内置读取和终端调用被拒。停止后旧客户端无法列工具，重启后旧令牌返回 401。
Linux checks passed 43/43, build succeeded and source passed 50/50. Registry or entry mutation prevented startup. Only echo was visible. Private tools and built-ins were denied. The old session failed after stop and its token returned 401 on restart.

Electron 通过测试替身处理原生选择和确认，真实 MCP SDK 连接本机 HTTP 测试服务。另在 Linux 通过桌面控制器、脚本选择及已知哈希确认，用 Codex CLI 0.179.0 app-server 的 mcpServerStatus/list 和 mcpServer/tool/call 调用官方 Filesystem 2.5.0 的 ext_files__read_text_file，读取 real-read。无模型请求。先停网关时客户端删除会话会报告连接失败，先退出客户端后停网关复测正常。
Electron uses native dialog stubs and SDK calls to a fixture. Separately, a Linux controller harness with scripted selection and pinned digest confirmed a real Codex CLI HTTP read through Filesystem 2.5.0 without a model turn. Stopping the server first causes a session deletion warning. Closing Codex first avoided it.

## UAMB-019 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50941829298)

Linux Node 24 原有检查 43/43，网关源码和解压入口各 51/51，解压网页宿主 3/3。UAMB-Web-0.1.0.zip SHA-256 为 b24606941a79de566aee4d8ae81a205efa424d3bbeec4d3eec7d14e803050b5f。检查覆盖扩展身份、参数、错误令牌、未授权工具、Windows 注册路径。Windows 与 Linux 网关、桌面 CI 均通过。
Linux checks passed 43/43, source and extracted gateway each 51/51, extracted web host 3/3. Host tests include origin, arguments, bad token, private tool denial and Windows registration plans. Gateway and desktop CI passed on both systems.

上游 Puppeteer 测试方式复用于 Chrome。临时扩展副本对两个回环来源添加测试权限，代替手点工具栏。实际 Native Messaging → stdio 查询 Node 版本、HTTP 调用外部 echo 测试服务。分别填入普通文本框和富文本框，验证已有内容保护、切换标签页及路由后拒绝。浏览器测试先因后台标签等待动画帧超时，改为定时检查 DOM 状态后通过。Windows 注册参数语法错误也已修复。受管理的本机 Chromium 禁止加载未打包扩展，未更改策略。无商业 AI 站点、真实账号、Edge 实机或日常配置验收。
Chrome used a disposable copy with temporary permissions for two loopback origins to simulate toolbar activation. Real native messaging reached a stdio diagnostic and HTTP echo fixture. Tests covered textarea, rich text, existing draft protection, tab and route changes. Polling fixed a background-frame test timeout. Windows registration syntax was corrected. Managed local Chromium policy was left intact. No live AI account, Edge installation or normal-profile certification.

工具进程在记录调用后退出，原请求失败，下一次请求另起进程成功，观察器记录每次调用各一次。执行中停止共享曾触发 30 秒测试超时。现在客户端收到结果未知提示，进程退出且令牌清除。异常断网时仍无法保证错误消息送达。
A loopback observer saw each call once across worker failure and recovery. Shutdown during pending work previously hit a 30-second test timeout. Connected clients now receive an unknown-outcome error and the worker exits. Network loss can still prevent delivery.

## UAMB-020 · [CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50943813877)

Linux Node 24 原有检查 43/43、网关源码与解压入口各 51/51、解压宿主 3/3。UAMB-Web-0.2.0.zip SHA-256 为 9411e119011b3d2bfc86db713361df398a745d00410fa884c16f982d14af06b6。
Linux checks passed 43/43, source and extracted gateway each 51/51, extracted web host 3/3.

Chrome 使用未修改的扩展清单，通过自动化触发工具栏动作，以后台测试页驱动同一弹窗脚本。两种本地来源和两种编辑器，实际 Native Messaging 和 HTTP 测试服务。验证仅列出获准的 echo、不同令牌不通过、嵌套代码块、多个匹配不自动选取、重开弹窗后两轮调用、旧编号失效、模拟账号标记变化、刷新、切换标签及演示模式。测试未使用真实 AI 对话或账号。
Chrome exercised the actual toolbar grant and a background test page running the popup script. Two local origins and editors used real native messaging with a fixture HTTP peer. Coverage includes scoped listing, token mismatch, nested and ambiguous code, two linked calls across popup reloads, replay denial, changed account marker, refresh, tab switch and demo. No live AI account or model.

## UAMB-021 · Web 0.3

- 本地源码及解压版网关各 51/51，解压版原生通信 3/3。Source and extracted gateway suites each passed 51/51. Extracted native messaging passed 3/3.
- [Chrome CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/50945486776/job/157271766302) 在模拟页验证首轮地址变更必须重新确认，换账号标记和后续导航阻断旧请求，多编辑器聚焦与非空保护。Fixtures verified first-turn reconfirmation, marker and route invalidation, focus and overwrite prevention.
- [16 个公开入口](COMPATIBILITY_MATRIX.md)单独记录结果。任务成功仅代表探测完成。未验证真实模型回复、网页回填和账号隔离。Public checks report individual outcomes. Job completion does not certify live replies, draft insertion or account isolation.

## UAMB-022 · Web 0.4

[Chrome CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/51046997423/job/157609189315) 通过独立段落、围栏、隐藏与多请求、开放组件聚焦、恢复草稿保护及原有多轮测试。首次测试未确保页面获焦，复测前显式激活并断言焦点。解压版原生通信 3/3、网关 51/51。未进行真实网站对话。
Chrome fixtures passed paragraph, fence, hidden and ambiguous request, focused open component, draft restoration and linked-turn tests. The first fixture lacked guaranteed focus. The rerun activated the page and asserted focus. Extracted native suite 3/3 and gateway 51/51. No live chats.

## UAMB-023 · Web 0.5

[Chrome CI](https://github.com/luckierboria-coder/General-Projects/actions/runs/51075111336/job/157705415440) 通过同网址标签隔离和关闭清理、刷新后重新授权、过期时间不延长、旧编号拒绝及轮次轮换。显式结束、过期和账号标记不符均不恢复。检查会话存储字段不含原始网址、令牌、工具结果。解压包网关 51/51、原生通信 3/3。新增 storage 权限，仅使用会话存储。十分钟内仍无法可靠识别无标记的账号切换。
Chrome fixtures passed same-URL isolation, close cleanup, reload confirmation, unchanged deadline, spent ID rejection and rotation. End, expiry and marker mismatch block recovery. Checked session fields for raw URLs, tokens and results. Extracted gateway 51/51 and native 3/3. Added storage permission for session memory only. Unmarked identity changes remain unreliable within the ten-minute window.

## UAMB-024 · Web 0.6

[Windows](https://github.com/luckierboria-coder/General-Projects/actions/runs/51214232939/job/158188159057) 和 [Linux](https://github.com/luckierboria-coder/General-Projects/actions/runs/51214232939/job/158188158727) Electron 在模拟确认框下验证取消、Chrome 与 Edge 注册及回读。[Chrome](https://github.com/luckierboria-coder/General-Projects/actions/runs/51214232939/job/158188158695) 扩展连接测试返回 Node 版本，当前轮次未变。Linux 源码和解压包原生测试各 4/4，含错误扩展来源、被替换的启动脚本和只读检查。解压包网关 51/51。未自动操作系统文件管理器、加载 Edge 或登录真实账号。
Electron on Windows and Linux verified cancellation, registration and readback for Chrome and Edge with dialog stubs. Chrome returned the Node version without consuming a turn. Linux native tests passed 4/4 in source and archive, including wrong pairing, changed launcher and read-only checks. Extracted gateway passed 51/51. File manager, Edge browser and live account interactions remain untested.

## UAMB-025

[Windows Edge](https://github.com/luckierboria-coder/General-Projects/actions/runs/51215462808/job/158192267310) 在独立临时配置安装扩展，弹窗取得 Node v24.24.0。[Windows](https://github.com/luckierboria-coder/General-Projects/actions/runs/51215763022/job/158193258849) 和 [Linux](https://github.com/luckierboria-coder/General-Projects/actions/runs/51215763022/job/158193259016) 运行便携程序 --check-install，验证窗口加载、网关停止状态和本机注册读取。
Edge loaded the extension in an isolated profile and returned the correct Node version. Windows and Linux CI launched both portable binaries and verified dashboard loading, stopped gateway and registration inspection.

工作区另行组装的两份包应用目录一致。Linux 原生通信 4/4，网关及桌面选测 9/9。无显示器模式启动失败，改用 Xvfb 解压自检退出码 0。Windows ZIP 完整性及内置 Node 校验通过，工作区未执行该 EXE。未验证在线 AI 会话。
Both workspace archives contain identical application trees. Linux native tests 4/4, selected gateway and desktop tests 9/9. Headless launch failed. Under Xvfb the extracted Linux self-test exited 0. Windows archive integrity and embedded Node digest verified. The local Windows copy was not executed. No live AI chats.

## UAMB-026 · 0.7

- [Chrome](https://github.com/luckierboria-coder/General-Projects/actions/runs/51223388319/job/158218683670) 模拟页实际发送工具清单、两次 stdio echo、两次自动结果及完成信号。 / Two real stdio calls in a scripted chat.
- [Windows Edge 便携版](https://github.com/luckierboria-coder/General-Projects/actions/runs/51223388319/job/158218683813) 加载已打包扩展，经原生通道调用已打包管理器和内置 Node，先列目录再读取 example.txt，校验结果字符串和最终答复。 / Packaged manager, extension, native host and embedded Node listed and read a real fixture file.
- 自动化测试 8/8。三种传输并行、授权、配置恢复、重连、资源与提示词、重放、取消、笔记、文件导出及 SQLite。 / Eight automation checks cover transports, permissions, recovery, replay, cancellation, notes and formats.
- 本地额外用官方 Filesystem 2.5.0 读取临时文件。打包代码创建的五种文件分别由 python-docx、openpyxl、python-pptx、ezdxf、VTK 读回。并非原生应用验收。 / Independent file readers passed. No native application certification.
- npm audit --omit=dev 报告 0 项。完整审计在开发依赖中报告 5 高、5 中，集中在原发行工具链。未将其视作安全验收通过。 / Production dependency audit zero. Five high and five moderate development findings remain. Full security review pending.
