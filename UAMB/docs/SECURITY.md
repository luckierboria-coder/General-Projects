# 安全边界 / Security boundary

仅授权可信项目目录。目录内所有文件均可能被读取。禁止选择包含密钥、硬链接或不可信写入者的目录。路径检查与打开之间仍存在竞态。只读限制适用于网关，不能推断旧版桌面服务同样受限。
Use trusted, non-sensitive folders only. All files beneath the root are readable. Avoid hard links and concurrent untrusted writers. Path checks and opens are not atomic. The gateway policy does not cover legacy desktop services.

Terminal diagnostics require --terminal. No shell interpreter, free-form arguments or inherited command environment. This is not OS sandboxing.

默认所有挂载对同一客户端可见。命名空间仅分流，不隔离账号。
By default all mounts share one client principal. Namespaces route requests and provide no account isolation.

HTTP 仅绑定 127.0.0.1。检查 Host、Origin 和每个请求的 Bearer 凭据。每个会话绑定令牌，权限在注册工具时应用。令牌泄漏者可重用令牌。无 TLS、OAuth 或防重放保证，严禁公网转发。目录之间不可嵌套或通过链接共享敏感文件。
HTTP binds to 127.0.0.1. Host, Origin and bearer credentials are checked on each request. Sessions are token-bound. Grants filter tool registration. Stolen bearer tokens are reusable. No TLS, OAuth or replay protection. Do not forward ports. Keep roots disjoint and avoid linked sensitive files.

外部服务仅允许固定 Node 入口。独立复核注册表及 SHA-256，禁止自动更新审批哈希。目录须由可信用户控制，避免校验后替换及链接逃逸。未覆盖依赖完整性、网络限制和进程级恶意代码隔离。服务返回的内容仍须视作不可信数据。
Review the registry and entry independently. Never refresh approval hashes automatically. Use protected directories to avoid post-check changes or link escape. Dependencies are not pinned by the entry digest. Node permissions do not sandbox hostile code or guarantee network isolation. Treat tool output as untrusted data.

目录按会话与服务隔离。外部 URI 仅用于内部映射；模板参数拒绝路径分隔符、百分号和点。不要给同一凭据同时授予可绕过单文件限制的工具或目录。提示词文本和资源内容均为不可信数据。
Catalog grants are scoped by session and peer. IDs reject separators, percent signs and dots. Avoid broader directory or tool grants that overlap a pinned file. Treat prompts and resource content as untrusted.

订阅默认关闭。必须同时满足配置、会话授权、当前目录与下游订阅能力要求。更新按连接、服务和目标 URI 精确匹配。单会话上限 64。下游退出后重新核验入口哈希。
Subscriptions require manifest opt-in, scope, current catalog membership and peer capability. Match events by connection, peer and exact URI. Limit 64 per session. Recheck the entry digest before restart.

目录刷新仅能展示预先批准的工具名。授权按名称匹配，下游改变参数规则不会触发重新审批。需固定接口时请固定整个服务包并审核更新。撤销不能回滚已执行操作。
Refresh never grants additional names. Approval is by name, so schema changes do not require renewed approval. Pin and review the entire service package where a fixed interface is required. Withdrawal cannot roll back side effects.

进度令牌只在本会话当前请求内有效。仅传回进度值、总量和限长消息，不转发下游私有元数据。将消息视作不可信文本。取消不保证中止副作用。
Progress tokens are scoped to active requests in a session. Only progress, total and a capped message are forwarded. Treat messages as untrusted text. Cancellation cannot guarantee interruption of side effects.

## D01 · 桌面 / Desktop

每次启动使用独立的回环端口和随机令牌。令牌不进入渲染层状态，点击复制后会进入系统剪贴板。停止时仅清除仍与本次令牌相同的当前文本，无法删除历史记录或其他应用保存的副本。共享期间仅向可信客户端提供令牌。原隧道授权与本地共享互相独立。
Each launch gets an ephemeral loopback endpoint and fresh token. Copying bypasses renderer state but exposes the token to clipboard readers. Stopping clears matching current text only. History and other copies may remain. Legacy tunnel grants are separate.

## D02 · 目录发现 / Discovery

搜索返回文件名及可能敏感的正文片段，扫描范围可超过 read_file 的 512000 字节限制。构建目录过滤仅是遍历优化，不能作为权限隔离。列表可能显示链接本身的元数据，指向授权目录外的目标不可用于读取或搜索。仅共享可信目录。参阅[授权示例](../app/GATEWAY.md)。
Search can reveal names and snippets from files larger than the read_file limit. Skipped build folders are a traversal optimization, not access controls. Listings may include link metadata. Out-of-root link targets are denied. Only share trusted folders.

## D03 · 检查与审计 / Checks and auditing

仅授权可信主目录。语法检查使用固定 Node --check、独立临时工作目录、空环境和标准输入，限制为 512000 字节、5 秒及 64 KiB 输出。不接受任意参数，不回传原始解析错误。它不提供隔离运行用户程序的能力，目录竞态和硬链接限制仍适用。
Checks use fixed Node --check arguments, a temporary working directory, empty environment and stdin. Bounds are 512000 source bytes, five seconds and 64 KiB output. No arbitrary arguments or raw parser diagnostics. Trusted directories only. Hard link and concurrent modification risks still apply.

审计仅覆盖已进入工具分派的请求，记录时间、固定类别和调用结果。桌面复用滚动活动记录，命令行 --audit 写 stderr，MCP 通知仅发往设置级别的调用会话。此机制不覆盖认证失败、资源、提示词和所有协议错误，不保证持久留存。旧服务与第三方日志另行管理。
Events cover dispatched tool calls only, with time, fixed category and outcome. Desktop uses rolling activity, CLI --audit uses stderr, and MCP notifications go to opted-in calling sessions. No durable retention guarantee or coverage of authentication, resources, prompts or all protocol errors. Legacy and third-party logs are separate.

## UAMB-011 · Roots

客户端能自行声明目录，不能把声明当成身份认证。严格模式在原有挂载及令牌权限内按目录匹配，既不探测客户端路径，也不把它传给下游。声明子目录不会自动收窄父目录，需要本机单独挂载子目录。撤销通知令在途校验失效，不能撤回已经发送的数据。即便客户端不通知，每次调用仍重新查询。自 0.12 起，第三方工具需按下文显式绑定。
Client assertions are untrusted. Strict mode filters existing grants only. Client paths are neither probed nor sent downstream. Mount narrower subfolders explicitly. Change notifications invalidate pending checks but cannot recall data already sent. Every call rechecks even without notifications. Since 0.12, strict registries require the binding described below.

## UAMB-012 · 第三方目录授权 / Peer Roots

严格模式下，注册表哈希涵盖目录别名和规范绝对路径。挂载、已批准的服务和工具、令牌范围及客户端声明均须匹配。下游只能从 Roots 响应收到本机生成的单个 URI，不包含客户端名称和元数据。绑定意味着该服务在本次请求期间可读取整个目录，包括工具发现期间。服务包目录始终可读。不要使用含敏感数据、链接或不可信写入者的目录。仅适用于受信任的服务，Node 权限不保证网络隔离，令牌撤销不能收回已披露的数据。
A pinned registry binds both alias and path. The tool allowlist, mount, token and client declaration must agree. The gateway constructs one URI without client metadata. The worker may read its entire project and package even during discovery. Keep secrets, links and untrusted writers out. Use trusted peers only. Node permissions cannot ensure network isolation or recall disclosed data.

每会话最多四个同时运行的绑定进程。每次发现和调用都重新协商，收到目录变更通知时关闭当前会话的全部绑定进程。未发通知时在下次请求重新验证。该模式不支持持久服务状态、资源和提示词。
Up to four bound workers per session. Each list or call rechecks grants. A Roots notification stops all bound workers in the affected session. Silent changes take effect at the next request. No persistent peer state, resources or prompts in this mode.

## UAMB-013 · 表单 / Forms

仅审核明确的非敏感布尔和枚举问题。注册表中 form 必须匹配提示语和字段，限单工具、无 catalog、每次调用一个表单。客户端负责真实展示与确认。拒绝、取消或失败不传字段，额外字段或类型不符时丢弃整份答案。调用日志不写入表单内容。工具自行生成的结果和进度仍可能包含用户数据，应独立审核服务的处理方式。
Only approve non-sensitive boolean and fixed-choice questions. Pin the message and schema for one tool without a catalog. The client is responsible for presenting each prompt and obtaining consent. Decline and cancel carry no field values. Invalid and extra fields invalidate the whole answer. Audit events omit form data. Peer-generated tool outputs and progress may still contain sensitive data.

此功能限制信息转发，不能保证下游服务收到答复前没有执行操作，也不能撤回已发送的答复。不要把表单当成写入、删除或其他高风险操作的独立权限控制。表单进程与 Roots 绑定进程共用每会话四个并发名额。
Form handling controls disclosure. It cannot prevent earlier peer actions or recall sent answers. Do not rely on forms alone to authorize destructive operations. Form and Roots workers share the limit of four concurrent processes per session.

## UAMB-014 · Sampling

仅使用经过审核的客户端和单工具服务。按参数原文转发一条用户消息，输入可能包含个人信息或项目秘密，须在发送前检查。工具和模型都可能看到该文本，模型结果会返回给工具。只允许 includeContext=none，不转发系统提示、模型偏好、历史消息、工具定义或提供商元数据。该约束限制网关传输的内容，不能控制客户端自行添加的内容。客户端须负责用户确认、模型选择、费用和返回内容审核。网关不持有模型凭据。
Use a reviewed client and one-tool peer. The approved argument goes to the worker and may go to a model provider. The worker receives the completion. Inspect inputs for private information. The relay requests no additional context and sends no system prompt, model preferences, history, tools or provider metadata. Clients control their own context, review, consent, model selection and charges. No model credentials are held by the gateway.

每次调用仅允许一次尝试。服务启动、发现阶段、拒绝、取消、超限或撤权后都不能获得新回复。工具调用审计不记录输入输出。服务自身仍可能在工具结果或进度中包含敏感信息。超时或撤销不能保证提供商侧推理已经停止或已免除费用。
One attempt per invocation. Discovery, refusal, cancellation, over-limit requests and revocation cannot release a new reply. Audit events exclude message contents. Peers can still disclose data in outputs or progress. A cancellation or timeout does not guarantee provider execution or billing stopped.

## UAMB-017 · 本次运行授权 / Session grants

桌面选择文件和确认操作由主进程控制。渲染进程只发送操作名，不能指定要运行的文件或批准哈希。摘要检查读取文件但不启动第三方服务。确认后再校验入口和注册表，检查服务时再次验证。依赖、目录内容和链接仍需独立审查。撤销仅影响本次应用后续健康检查，不会修改环境变量、其他进程或网关权限。
The main process owns selection and confirmation. The renderer cannot supply the executable or approved hash. Review reads files without launching peers. Validation repeats after confirmation and during checks. Review dependencies, directories and links independently. Revocation affects future checks in this app session only. Environment settings, other processes and gateway grants remain unchanged.

## UAMB-018 · 工具共享 / Tool sharing

确认前仅检查注册表和入口。网关启动时重新验证 SHA-256，按明确的工具列表发放本机令牌。内部空目录用于兼容现有启动参数，未授权给客户端。持有令牌的本机程序均可调用批准的工具，无逐次确认。Node 权限不能替代操作系统沙箱，依赖目录和服务参数需单独核查。停止共享不能撤回先前的操作或清空系统剪贴板历史。
The gateway rechecks registry and entry hashes at startup and scopes the loopback token to the confirmed tool list. Its empty compatibility mount is not granted. Any local bearer can invoke approved tools without per-call confirmation. Node permissions do not replace OS isolation. Verify dependencies and arguments separately. Stopping cannot undo prior actions or clear clipboard history.

## UAMB-019 · 通用网页 / Browser Bridge

0.5 请求 activeTab、scripting、nativeMessaging 和 storage。无常驻网站权限、后台浏览监听或页面消息执行入口。打开弹窗时读取当前选区。仅授权当前标签、文档和地址的一次调用。检查前后若页面已变化不展示结果。相同地址的账号切换无法可靠检测。确认框必须由本人逐项审查。对话内容及工具输出都视为不可信。仅在选择填入时才将结果交给网页，页面可立即处理输入。取消不保证撤销已发生的行为。
The popup uses activeTab, scripting, nativeMessaging and storage. No persistent site access or page-triggered calls. It checks the tab, document and URL before execution and result display. Same-URL account changes are not reliably detectable. Review untrusted requests and results. Sites can act on inserted drafts. Cancellation cannot undo completed effects.

只向自有本机共享输入令牌，切勿向网页提供令牌。不保存令牌明文或调用批准。手动复制须注意系统剪贴板历史。浏览器安装开发版仅使用可信来源，保护宿主目录、配置及扩展密钥对应的身份。
Enter tokens only in the trusted popup for your own loopback share. Plaintext tokens and approvals are never saved. Consider clipboard history. Protect the unpacked extension and host registration from replacement.

## UAMB-020 · 多轮边界 / Turn boundaries

浏览器隔离环境按文档保留十分钟的轮次信息，包括编号、工具名、页面上下文和地址与令牌的组合摘要。不将令牌明文写入持久存储或生成的清单。每轮重新输入连接信息。清单本身包含工具名与参数名，复制前请确认允许披露。扩展不信任网页声明的角色，不假定可见代码一定来自 AI。执行前必须检查参数并确认。只对带编号的多轮协议防止旧编号重复使用，独立手动请求仍可重复提交。
The isolated extension world keeps per-document metadata for ten minutes including IDs, tool names, context and an endpoint/token fingerprint. No plaintext token is persisted or placed in the generated catalog. Re-enter credentials each turn. Review names before disclosure. Visible code may come from any page author. Only linked calls consume single-use IDs. Standalone manual requests may be repeated.

主区域或可识别的账号、会话标记变化时失效。无法识别无标记且 URL 和页面结构不变的账号切换。切换账号前结束会话。结束网页会话不撤销桌面令牌。扩展不会自动发送结果、重试失败的调用或恢复刷新前的执行权限。
Changes to the main container or detectable account and conversation markers invalidate the session. Invisible same-page identity changes remain undetectable. End before switching accounts. Ending does not revoke the desktop token. No automatic sending, retry or restoring permission after reload.

## UAMB-021 · 首轮导航 / First navigation

仅限同一文档内首次发出工具调用之前的地址变化。若仍能匹配未使用的首轮编号、工具、连接摘要和原账号及会话标记，用户可在新地址重新确认仍为同一对话。不会恢复旧弹窗的执行权限。后续切换对话或账号标记变化仍需新会话。网页标记不等同可靠身份，若对话或账号不确定请点“结束”。
An unused first ID may follow a same-document route change only with fresh user confirmation, matching tool, connection fingerprint and existing identity markers. Old popup approvals expire. Later navigation and account marker changes require a new session. End if unsure about identity.

同页多个编辑框时，仅在用户点击填入且目标为空、可见、处于焦点时尝试插入。网页脚本也能改变焦点。敏感结果请手动复制并核对目的地。公开站点测试不提交对话，不向网页插入诊断结果。
With multiple editors, insertion needs a focused visible empty target and an explicit click. Sites can also change focus. Copy sensitive results manually and verify the destination. Public page tests do not submit messages or insert results.

## Web 0.4

网页内容不可信。只有独立 JSON 或完整围栏可以进入预览，无法验证作者身份。逐次核对参数。扩展只向已聚焦的开放组件编辑器或唯一可用的普通空编辑器填入内容，聚焦后重新检查。网页可能读取已填入的草稿。
Page text is untrusted. Standalone JSON and complete fences can reach preview without author verification. Review each call. Focused open component editors and unambiguous empty page editors are checked again after focus. Sites can read inserted drafts.

## Web 0.5 · 刷新 / Reload

chrome.storage.session 以标签编号区分未使用的轮次，保存轮次和文档编号、工具名、过期时间、连接摘要及完整网址与页面标记的组合摘要。摘要不提供身份认证。十分钟后不可恢复，过期记录可能留在内存中直至下次打开、标签关闭或浏览器会话结束。未保存网页原文、工具参数、结果或令牌原文。
Session memory stores per-tab unspent turn and document IDs, tool names, expiration and fingerprints of the connection and URL with markers. Fingerprints do not authenticate identity. Recovery expires after ten minutes. Expired entries may remain in memory until next access, tab close or browser exit. No page text, arguments, results or plaintext tokens are saved.

按标签串行更新。已编号请求在启动本地调用之前删除旧记录，成功收到结果并复核文档后才记录下一轮。刷新后须再次确认账号与对话。切换账号前请主动结束。若执行时刷新，先核查实际结果，禁止自动重放。
Updates serialize per tab. A linked call removes the old record before native execution and saves the next only after success and document checks. Confirm account and chat after reload. End before switching accounts. If interrupted during execution, verify the outcome before continuing. No automatic replay.

## Web 0.6 · 本机通信 / Native messaging

仅桌面主窗口可发起网页接入操作。浏览器和动作使用固定选项，目录由主进程决定。注册对话框默认取消。确认会更新当前用户配置、共享启动脚本及 Windows 下相应的 HKCU 注册项。检查不执行注册文件指定的程序。扩展连接测试只发送固定的 node_version 请求，不传递聊天信息或共享令牌。配置匹配不代表浏览器允许安装。
The desktop main frame can request fixed operations for supported browsers. Paths are resolved in the main process. Registration defaults to cancel and updates per-user configuration, the shared launcher and the selected Windows HKCU entry. Inspection does not execute registered programs. The popup sends only a fixed node_version request without chat data or share credentials. Registration does not establish browser policy approval.

## UAMB-025 · 本地便携版 / Portable

本地窗口独立使用沙箱、上下文隔离和受限预加载接口。只提供网关、工具审核和网页接入。未启用上游隧道、远程控制和自动更新。便携包未签名。请使用可信来源，核对校验值，保留浏览器和系统安全策略。注册会引用解压位置，不能置于他人可写的目录。
The sandboxed local window uses context isolation and limited preload methods. It exposes the gateway, tool approvals and web setup. No upstream tunnels, remote controls or automatic updater. Archives are unsigned. Verify checksums and retain browser and OS policy. Registration points into the extracted installation. Keep it out of directories writable by others.

## UAMB-026 · 自动任务 / Automatic tasks

默认关闭。用户在本机核对指定 URL、工具列表、上限和数据去向，并在目标标签启动。自动任务与手动轮次使用独立通道。一个本机用户运行一个前台任务。浏览器只访问已激活的当前标签。随机命名的本机管道或 Unix 套接字通过用户主目录 .uamb-local/active 定位。该文件是临时访问凭据，须保护本机用户目录，不要放入共享目录或交给工具。安全边界不覆盖同账号恶意进程。

Off by default. Authorize the exact URL, tools, limit and destination, then activate the target tab. Automatic and manual turns have separate paths. One foreground task per user. The per-user .uamb-local/active file names a random local pipe or Unix socket and must remain private. Malicious processes under the same OS account are outside this isolation model.

网页能伪造助手回复和工具请求。轮次号只防止误用和重放，不验证作者身份。只允许已授权工具，调用前消耗编号。结果发送给网页，可能包含敏感信息。不要对不可信页面授权。服务承诺和工具说明均不构成安全保证。写文件与执行编译组合可能运行生成的代码。固定命令、第三方 stdio 进程使用当前用户权限，目录选择并非系统沙箱。开始前核对所有参数。使用独立低权限账户和无敏感数据的测试目录，避免并发修改。配置、笔记、CSS 选择器、工具名称和运行事件明文保存。认证输入不写入配置。

Pages can forge assistant replies. Turn IDs limit replay but do not authenticate authors. Results go to the site. Do not trust tool descriptions or grant sensitive access. Writing files together with running builds can execute generated code. Fixed jobs and third-party stdio programs run as the OS user. Folder selection is not OS sandboxing. Review arguments, avoid concurrent external mutation and isolate sensitive data. Config, notes, selector profiles, tool names and event metadata are plaintext. The secret field is not persisted.

自动调用失败、终止或重连均不重放。停止不能保证撤回外部操作或清理服务自行派生的全部进程。新连接需要重新授权工具。浏览器导航、标记变化或重载结束自动任务。无标记且不换地址的身份变化无法可靠识别。远程服务仅通过指定 HTTPS 来源，禁止重定向，回环 127.0.0.1 可用 HTTP。非回环令牌仅提交至用户明确启动的服务。没有自动 OAuth 流程。
Failed, stopped and reconnected tasks do not replay. Stop cannot undo external effects or guarantee descendant termination. Reconnected tools require fresh grants. Navigation, observed identity changes and reloads abort automated work. Invisible same-URL account changes remain undetectable. Use HTTPS with an explicit token outside IPv4 loopback. No redirects or automatic OAuth.
