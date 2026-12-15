import LocalAgentSettings from "./LocalAgentSettings.js";
import { MemoryPanel } from "./MemoryPanel.js";
import { useEffect, useRef, useState } from "react";
import { TEST_PROMPT, type SignInBrowserState, type LocalChatAction, type LocalWorkspace, type ContextUsage, type AccountState, type ModelChoice, type Result, type ProviderOption, type ConversationSummary, type ConversationDetail, type ConversationSearchHit } from "../../shared/api.js";

const errors: Record<string,string> = {
  discovery_failed: "无法验证 OpenAI 登录配置。请检查 auth.openai.com 是否可以访问，然后再试。 / Could not verify OpenAI sign-in configuration. Check that auth.openai.com is reachable and retry.",
  network_error: "无法连接 OpenAI。请检查此电脑的网络连接。 / Could not reach OpenAI. Check the network connection on this PC.",
  api_error: "OpenAI 登录服务返回 HTTP 错误。请检查系统代理和网络后重试。 / OpenAI returned an HTTP error. Check the system proxy and network, then retry.",
  callback_port_unavailable: "此电脑无法打开登录回调端口，请重试。 / Could not open the local sign-in callback port. Try again.",
  callback_failed: "未收到有效的登录回调，请重新授权。 / The local sign-in callback failed. Start authorization again.",
  browser_unavailable: "Windows 无法打开默认浏览器。 / Windows could not open the default browser.",
  sign_in_link_unavailable: "授权链接已失效，请重新发起登录。 / The sign-in link has expired. Start sign-in again.",
  storage_encryption_unavailable: "Windows 安全存储不可用 / Windows secure storage unavailable.",
  sharing_not_enabled: "尚未授权订阅用量 / Plan usage not authorized.",
  subscription_sharing_usage_limit_exceeded: "已达到使用限额，请管理用量 / Usage limit reached. Manage usage.",
  subscription_sharing_usage_unavailable: "订阅用量暂不可用 / Plan usage unavailable.",
  connection_busy: "已有操作正在执行 / Another operation is active.",
  cancelled: "已取消 / Cancelled.",
  account_changed: "账号已变化，请重新加载模型 / Account changed. Reload models.",
  model_not_available: "请重新加载模型 / Reload available models."
};
export default function App(): React.JSX.Element {
  const [state, setState] = useState<AccountState | null>(null);
  const [models, setModels] = useState<ModelChoice[]>([]);
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [output, setOutput] = useState("");
  const [consent, setConsent] = useState(false);
  const [browserState,setBrowserState] = useState<SignInBrowserState>("idle");
  const [linkCopied,setLinkCopied] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [view,setView] = useState<"chat"|"settings">("chat");
  const [providers,setProviders] = useState<ProviderOption[]>([]);
  const [selectedProviderId,setSelectedProviderId] = useState("");
  const [conversations,setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversation,setActiveConversation] = useState<ConversationDetail|null>(null);
  const [folder,setFolder] = useState<ConversationSummary["status"]>("active");
  const currentFolder = useRef<ConversationSummary["status"]>("active");
  const [rename,setRename] = useState<string|null>(null);
  const [concurrency,setConcurrency] = useState(8);
  const [dataNotice,setDataNotice] = useState("");
  const [dataBusy,setDataBusy] = useState(false);
  const [chatBusy,setChatBusy] = useState(false);
  const [chatNotice,setChatNotice] = useState("");
  const [chatSearch,setChatSearch] = useState("");
  const [searchResults,setSearchResults] = useState<ConversationSearchHit[]>([]);
  const [localWorkspaces,setLocalWorkspaces] = useState<LocalWorkspace[]>([]);
  const [localWorkspace,setLocalWorkspace] = useState<Record<string,string>>({});
  const [localActions,setLocalActions] = useState<Record<string,LocalChatAction|null>>({});
  const [showMemory,setShowMemory] = useState(false);
  const [sourceMessage,setSourceMessage] = useState("");
  const [contexts,setContexts] = useState<Record<string,ContextUsage>>({});
  const [drafts,setDrafts] = useState<Record<string,string>>({});
  const [chatModels,setChatModels] = useState<Record<string,ModelChoice[]>>({});
  const [chatModel,setChatModel] = useState<Record<string,string>>({});
  const [requestErrors,setRequestErrors] = useState<Record<string,string>>({});
  const [running,setRunning] = useState<Set<string>>(new Set());
  const requests = useRef(new Set<string>());
  const currentChat = activeConversation?.conversation;
  const chatId = currentChat?.id ?? "";
  const pendingLocalAction = localActions[chatId];
  const localAction = pendingLocalAction && activeConversation?.messages.some(message=>message.id===pendingLocalAction.messageId)
    ? pendingLocalAction : null;
  const localRunning = localAction?.state === "running";
  const generating = running.has(chatId);
  const contextUsage = contexts[chatId];
  const modelChoice = chatModel[chatId] ?? "";
  const lastMessage = activeConversation?.messages.at(-1);
  const canRetry = lastMessage !== undefined && lastMessage.sequence >= (currentChat?.messageCount ?? 0) && lastMessage.role === "assistant" && ["failed","interrupted"].includes(lastMessage.status);
  const active = useRef(false);
  const selected = state?.profiles.find(p => p.id === state.profileId);
  const authorized = state?.status === "connected" && state.sharing;
  const showError = (code: string, details?: { status?: number; requestId?: string }) => {
    const message = errors[code] ?? "操作失败 / Operation failed: " + code;
    const diagnostic = [
      details?.status !== undefined ? "HTTP " + details.status : "",
      details?.requestId ? "Request ID " + details.requestId : ""
    ].filter(Boolean).join(" · ");
    setNotice(diagnostic ? message + " (" + diagnostic + ")" : message);
  };
  function updateState(value: AccountState) {
    setState(value);
    if (value.sharing && value.profileId && !localStorage.getItem("pic.welcome." + value.profileId)) setWelcome(true);
  }
  async function execute<T>(name: string, action: () => Promise<Result<T>>, success: (value:T)=>void) {
    if (active.current) return;
    active.current = true; setBusy(name); setNotice("");
    try {
      const result = await action();
      if (result.ok) success(result.value); else showError(result.code, result);
    } catch { showError("operation_failed"); }
    finally { active.current = false; setBusy(""); }
  }
  function change(name: string, action: () => Promise<Result<AccountState>>) {
    setModels([]); setModel(""); setOutput(""); setCompleted(false);
    void execute(name, action, updateState);
  }
  function startSignIn(mode: "new" | "selected", id?: string) {
    if (!consent) {
      setNotice("请先勾选「我已阅读并同意上述说明」。 / Read the notice and tick the checkbox to continue.");
      return;
    }
    setLinkCopied(false);
    change("sign-in",()=>window.pic.signIn(mode,id));
  }
  async function copySignInLink() {
    setLinkCopied(false);
    try {
      const result = await window.pic.copySignInLink();
      if (result.ok) setLinkCopied(true);
      else showError(result.code, result);
    } catch { showError("sign_in_link_unavailable"); }
  }
  async function changeFolder(next: ConversationSummary["status"]) {
    setChatBusy(true);
    currentFolder.current = next;
    setFolder(next);
    setActiveConversation(null);
    setRename(null);
    try {
      const result = await window.pic.listConversations(next);
      if (result.ok) setConversations(result.value);
      else setChatNotice(result.code);
    } catch { setChatNotice("operation_failed"); }
    finally { setChatBusy(false); }
  }
  async function refreshWorkspace() {
    setChatBusy(true);setChatNotice("");
    try {
      const plan=await window.pic.accounts();
      if(plan.ok)updateState(plan.value);else showError(plan.code);
      const [providerResult,conversationResult]=await Promise.all([
        window.pic.listProviders(),window.pic.listConversations(folder)
      ]);
      if(providerResult.ok) {
        setProviders(providerResult.value);
        const connected=providerResult.value.filter(p=>p.status==="connected");
        if(!connected.some(p=>p.id===selectedProviderId))setSelectedProviderId(connected[0]?.id??"");
      } else setChatNotice("无法加载账号 / Failed to load providers: "+providerResult.code);
      if(conversationResult.ok)setConversations(conversationResult.value);
      else setChatNotice("无法加载聊天 / Failed to load conversations: "+conversationResult.code);
    } catch { setChatNotice("本地聊天数据读取失败 / Failed to load local chat data."); }
    finally { setChatBusy(false); }
  }
  async function createChat() {
    setChatBusy(true);setChatNotice("");
    try {
      const providerResult=await window.pic.listProviders();
      if(!providerResult.ok){setChatNotice(providerResult.code);return;}
      setProviders(providerResult.value);
      const connected=providerResult.value.filter(p=>p.status==="connected");
      const provider=connected.find(p=>p.id===selectedProviderId)??connected[0];
      if(!provider){setChatNotice("请先在连接设置中连接 ChatGPT。 / Connect ChatGPT in Settings first.");return;}
      setSelectedProviderId(provider.id);
      const result=await window.pic.createConversation(provider.id,null);
      if(!result.ok){setChatNotice(result.code);return;}
      currentFolder.current = "active";
      setFolder("active");
      setRename(null);
      setActiveConversation(result.value);
      const list=await window.pic.listConversations();
      if(list.ok)setConversations(list.value);
      setSearchResults([]);
    } catch {setChatNotice("创建聊天失败 / Failed to create conversation.");}
    finally {setChatBusy(false);}
  }
  async function openChat(id:string,before?:number) {
    setChatBusy(true);setChatNotice("");
    try {
      const result=await window.pic.openConversation(id,before);
      if(result.ok) {setRename(null);setActiveConversation(result.value);}else setChatNotice(result.code);
    } catch {setChatNotice("读取聊天失败 / Failed to open conversation.");}
    finally {setChatBusy(false);}
  }
  async function loadOlder() {
    const before = activeConversation?.messages[0]?.sequence;
    if (!before || !chatId) return;
    const id = chatId;
    setChatBusy(true);
    try {
      const result = await window.pic.openConversation(id,before);
      if (!result.ok) { setChatNotice(result.code); return; }
      setActiveConversation(old=>old?.conversation.id===id ? {...old,hasOlder:result.value.hasOlder,
        messages:[...result.value.messages,...old.messages]} : old);
    } catch { setChatNotice("operation_failed"); }
    finally { setChatBusy(false); }
  }
  async function renameChat() {
    if(!activeConversation)return;
    if (!rename?.trim()) return;
    const id = activeConversation.conversation.id;
    const result=await window.pic.renameConversation(id,rename);
    if(!result.ok){setChatNotice(result.code);return;}
    setRename(null);
    setActiveConversation(old=>old?.conversation.id===id?{...old,conversation:result.value}:old);
    const list=await window.pic.listConversations(folder);if(list.ok)setConversations(list.value);
  }
  async function archiveChat() {
    if(!activeConversation)return;
    if(!window.confirm("归档此聊天？原始消息会保留。 / Archive this chat? Original messages will be retained."))return;
    const result=await window.pic.archiveConversation(activeConversation.conversation.id);
    if(!result.ok){setChatNotice(result.code);return;}
    setActiveConversation(null);
    const list=await window.pic.listConversations(folder);if(list.ok)setConversations(list.value);
  }
  async function moveChat(id: string, action: "trash"|"restore") {
    setChatBusy(true);
    try {
      const result = action === "trash" ? await window.pic.trashConversation(id) : await window.pic.restoreConversation(id);
      if (!result.ok) { setChatNotice(result.code); return; }
      await changeFolder(folder);
      setSearchResults([]);
    } catch { setChatNotice("operation_failed"); }
    finally { setChatBusy(false); }
  }
  async function runData<T>(action: () => Promise<Result<T>>, describe: (value: T) => string) {
    setDataBusy(true);
    setDataNotice("");
    try {
      const result = await action();
      setDataNotice(result.ok ? describe(result.value) : result.code);
    } catch { setDataNotice("operation_failed"); }
    finally { setDataBusy(false); }
  }

  async function searchChats() {
    if(!chatSearch.trim()){setSearchResults([]);return;}
    const result=await window.pic.searchConversations(chatSearch,30);
    if(result.ok)setSearchResults(result.value);else setChatNotice(result.code);
  }
  async function loadChatModels() {
    if (!currentChat) return;
    const id = currentChat.id;
    setChatBusy(true);
    setRequestErrors(old => ({...old,[id]:""}));
    try {
      const result = await window.pic.chatModels(id);
      if (!result.ok) {
        setChatModels(old => ({...old,[id]:[]}));
        setChatModel(old => ({...old,[id]:""}));
        setRequestErrors(old => ({...old,[id]:result.code}));
        return;
      }
      setChatModels(old => ({...old,[id]:result.value}));
      setChatModel(old => ({...old,[id]:result.value.some(item=>item.slug===currentChat.model)
        ? currentChat.model! : result.value[0]?.slug ?? ""}));
    } catch { setRequestErrors(old => ({...old,[id]:"operation_failed"})); }
    finally { setChatBusy(false); }
  }

  async function refreshAction(id: string) {
    if (!id) return;
    const response = await window.pic.getLocalChatAction(id);
    if (response.ok) setLocalActions(old=>({...old,[id]:response.value}));
  }

  async function runLocalAction() {
    if (!localAction || localAction.state!=="ready") return;
    const id = chatId;
    setLocalActions(old=>({...old,[id]:{...localAction,state:"running"}}));
    try {
      const result = await window.pic.runLocalChatAction(id,localAction.proposalId);
      if (!result.ok) setRequestErrors(old=>({...old,[id]:result.code}));
    } catch { setRequestErrors(old=>({...old,[id]:"operation_failed"})); }
    finally { await refreshAction(id).catch(()=>{}); }
  }

  async function sendChat(retry: boolean, workspace?: string, proposal?: string) {
    if (!currentChat || !modelChoice || localRunning || requests.current.has(chatId)) return;
    const id = chatId;
    const content = retry || proposal ? null : drafts[id] ?? "";
    if (content !== null && !content.trim()) return;
    requests.current.add(id);
    setRunning(new Set(requests.current));
    setRequestErrors(old => ({...old,[id]:""}));
    if (!retry && !proposal) setDrafts(old => ({...old,[id]:""}));
    try {
      const result = proposal ? await window.pic.continueLocalChat(id,proposal,modelChoice) :
        await window.pic.sendChat(id,modelChoice,content,workspace);
      if (!result.ok && result.code !== "cancelled") {
        setRequestErrors(old => ({...old,[id]:result.code}));
        const detail = await window.pic.openConversation(id);
        if (content !== null && detail.ok && detail.value.messages.at(-1)?.id === lastMessage?.id) {
          setDrafts(old => ({...old,[id]:old[id] || content}));
        }
      }
      if (currentFolder.current === "active") {
        const list = await window.pic.listConversations("active");
        if (list.ok && currentFolder.current === "active") setConversations(list.value);
      }
    } catch {
      setRequestErrors(old => ({...old,[id]:"operation_failed"}));
      if (content !== null) setDrafts(old => ({...old,[id]:old[id] || content}));
    } finally {
      await refreshAction(id).catch(()=>{});
      requests.current.delete(id);
      setRunning(new Set(requests.current));
    }
  }

  useEffect(() => {
    const offBrowser = window.pic.onSignInBrowserState(setBrowserState);
    const off = window.pic.onDelta(delta => setOutput(old => old + delta));
    const offChat = window.pic.onChatUpdate(update => {
      const usage = update.context;
      if (usage) setContexts(old=>({...old,[update.conversationId]:usage}));
      setActiveConversation(previous => {
        if (previous?.conversation.id !== update.conversationId) return previous;
        const messages = new Map(previous.messages.map(message => [message.id,message]));
        for (const message of update.messages) messages.set(message.id,message);
        return {...previous,conversation:{...previous.conversation,model:update.model},messages:[...messages.values()]};
      });
    });
    // No automatic model calls, sign-in, or background inference.
    void refreshWorkspace();
    void window.pic.getConcurrency().then(result=>{if(result.ok)setConcurrency(result.value);}).catch(()=>{});
    return () => { offBrowser(); off(); offChat(); };
  }, []);
  useEffect(()=>{
    if (!sourceMessage || !activeConversation?.messages.some(message=>message.id===sourceMessage)) return;
    document.getElementById("message-"+sourceMessage)?.scrollIntoView({block:"center"});
    setSourceMessage("");
  },[activeConversation,sourceMessage]);
  useEffect(()=>{
    if (view!=="chat") return;
    let activeView = true;
    void window.pic.listLocalWorkspaces().then(result=>{
      if (activeView && result.ok) setLocalWorkspaces(result.value.filter(workspace=>workspace.available));
    }).catch(()=>{});
    void refreshAction(chatId).catch(()=>{});
    return ()=>{activeView=false;};
  },[view,chatId]);
  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">∞</div><div><div className="brand-name">PIC</div><div className="brand-caption">PERSONAL INFINITE CHAT</div></div></div>
      <button className="new-chat" disabled={chatBusy || !providers.some(p=>p.status==="connected")} onClick={()=>void createChat()}>＋ New chat / 新对话</button>
      <div className="sidebar-section-label">CONVERSATIONS / 聊天</div>
      <select className="chat-folder" aria-label="Chat folder / 聊天文件夹" value={folder} disabled={chatBusy}
        onChange={event=>void changeFolder(event.target.value as ConversationSummary["status"])}>
        <option value="active">Chats / 聊天</option>
        <option value="archived">Archive / 归档</option>
        <option value="deleted">Trash / 回收站</option>
      </select>
      <div className="conversation-list">
        {conversations.map(c=><button key={c.id} className={"conversation-item"+(activeConversation?.conversation.id===c.id?" selected":"")} onClick={()=>folder === "deleted" ? void moveChat(c.id,"restore") : void openChat(c.id)} disabled={chatBusy}>
          <strong>{c.title}</strong><small>{folder === "deleted" ? "Restore to archive / 恢复到归档" : ((running.has(c.id) ? "Generating… / 正在生成…" : c.lastMessage) || c.providerLabel || "No messages yet / 尚无消息")}</small>
        </button>)}
        {!conversations.length && <div className="empty-list">此处没有聊天 / No chats here.</div>}
      </div>
      <div className="sidebar-footer"><div className="profile-avatar">A</div><div className="profile-label"><strong>Local profile</strong><span>Private on this device</span></div></div>
    </aside>
    <section className="main-panel">
      <header className="topbar">
        <div className="view-tabs">
          <button className={view==="chat"?"active":""} onClick={()=>{setView("chat");void refreshWorkspace();}}>Chats / 聊天</button>
          <button className={view==="settings"?"active":""} onClick={()=>setView("settings")}>Connections / 连接设置</button>
        </div>
        <div className="connection-state"><i className={authorized ? "status-dot ready":"status-dot"}/>{state?.status ?? "Initializing"}</div>
      </header>
      {view==="settings" ? <div className="lab">
        <h2>Use your ChatGPT plan / 使用 ChatGPT 订阅</h2>
        <p>仅用于本应用中的授权请求。订阅资格和使用限额仍适用；不共享账号、不自动换号、不自动付费。<br/>Eligible in-app requests use your plan or credits. Existing limits apply. No account sharing, automatic account rotation or paid fallback.</p>
        <details><summary>隐私说明 / Privacy notice</summary><p>PIC 在本设备保存连接档案；OAuth 凭证由 Windows DPAPI 加密。账号基础信息由官方授权流程提供，测试请求仅发送下方固定文本给 OpenAI。不读取网页聊天历史，不上传本地数据库，不运行后台推理。断开可撤销当前连接；在 ChatGPT 设置中管理授权和用量。</p><p>Connection profiles stay on this device; OAuth credentials are protected by Windows DPAPI. OpenAI authorization provides account metadata. The test sends only the fixed prompt below to OpenAI. No web history access, database uploads or background inference. Disconnect the selected connection or manage authorization and usage in ChatGPT settings.</p></details>
        <label className="consent"><input type="checkbox" checked={consent} disabled={!!busy} onChange={e=>{setConsent(e.target.checked);setNotice("");}}/> 我已阅读并同意上述说明 / I have read and agree to this notice.</label>
        <div className="row">
          <button disabled={!!busy} onClick={()=>startSignIn("new")}>Continue with ChatGPT</button>
          {busy==="sign-in" && <button onClick={()=>void window.pic.cancelSignIn()}>取消登录 / Cancel sign-in</button>}
          <button disabled={!!busy} onClick={()=>void execute("load",()=>window.pic.accounts(),updateState)}>刷新 / Refresh</button>
          <button onClick={()=>void window.pic.manageUsage()}>Manage usage / 管理用量</button>
        </div>
        {notice && <p role="alert" className="error-text">{notice}</p>}
        {busy==="sign-in" && browserState!=="idle" && <div className="notice">
          <p role="status">{browserState==="preparing" ? "正在获取 OpenAI 登录配置… / Getting OpenAI sign-in configuration…" :
            browserState==="browser_unavailable" ? "Windows 无法打开默认浏览器。请复制授权链接，在此电脑的浏览器中打开。 / Windows could not open the default browser. Copy the link and open it in a browser on this PC." :
            browserState==="opening" ? "正在打开浏览器… / Opening the browser…" : "请在浏览器中完成授权。 / Complete authorization in your browser."}</p>
          {browserState!=="preparing" && <button onClick={()=>void copySignInLink()}>复制官方授权链接 / Copy official sign-in link</button>}
          {linkCopied && <p role="status">已复制。请在此电脑的浏览器地址栏中打开。 / Copied. Paste it into the address bar on this PC.</p>}
        </div>}

        <h3>连接档案 / Connections</h3>
        <select disabled={!!busy} value={state?.profileId ?? ""} onChange={e=>change("select",()=>window.pic.selectAccount(e.target.value))}>
          <option value="" disabled>选择账号 / Select connection</option>
          {state?.profiles.filter(p=>!p.pending).map(p=><option key={p.id} value={p.id}>{p.label}{p.identityLabel ? " · " + p.identityLabel : ""} · {p.status}</option>)}
        </select>
        <div className="row">
          {state?.profiles.filter(p=>p.pending).map(p=><button key={p.id} disabled={!!busy} onClick={()=>startSignIn("selected",p.id)}>继续 / Resume {p.label}</button>)}
          <button disabled={!!busy || !selected || selected.requiresNewRegistration} onClick={()=>selected && startSignIn("selected",selected.id)}>重新授权 / Reconnect</button>
          <button disabled={!!busy || !selected || selected.status!=="connected"} onClick={()=>change("disconnect",()=>window.pic.disconnect())}>断开 / Disconnect</button>
        </div>
        {welcome && authorized && <div className="notice" role="dialog"><strong>You're using your ChatGPT plan / 正在使用 ChatGPT 订阅</strong><p>Eligible requests use your ChatGPT plan. Manage usage in ChatGPT settings.</p><button onClick={()=>{if(state?.profileId)localStorage.setItem("pic.welcome."+state.profileId,"1");setWelcome(false);}}>Got it / 知道了</button></div>}
        <h3>模型与流式响应 / Model and streaming test</h3>
        <p>{authorized ? "Using ChatGPT plan / 使用 ChatGPT 订阅" : "未授权订阅用量 / Plan usage not authorized"}</p>
        <div className="row">
          <button disabled={!!busy || !authorized || welcome} onClick={()=>{setModels([]);setModel("");void execute("models",()=>window.pic.models(),list=>{setModels(list);setModel(list[0]?.slug ?? "");});}}>加载模型 / Load models</button>
          <select disabled={!!busy || !models.length} value={model} onChange={e=>setModel(e.target.value)}>{models.map(m=><option key={m.slug} value={m.slug}>{m.displayName}</option>)}</select>
        </div>
        <p>固定测试消息 / Fixed test prompt: <code>{TEST_PROMPT}</code></p>
        <div className="row">
          <button disabled={!!busy || !authorized || !model || welcome} onClick={()=>{setOutput("");setCompleted(false);void execute("response",()=>window.pic.testResponse(state!.profileId!,model),r=>{setOutput(r.text);setCompleted(true);});}}>发送测试（使用订阅用量） / Send test (uses plan)</button>
          {busy==="response" && <button onClick={()=>void window.pic.cancelResponse()}>取消 / Cancel</button>}
        </div>
        <pre className="response">{output || "No response yet / 尚无响应"}</pre>
        {completed && <p role="status">完整响应已收到 / Complete response received.</p>}
        {busy && <p role="status">Working / 处理中: {busy}</p>}

        <small>连接测试输出不会写入聊天历史。 / Connection diagnostics are kept out of chat history.</small>
      <LocalAgentSettings />
      <section className="settings-panel">
        <h2>Local data / 本机数据</h2>
        <p>此设备的历史单独保存。JSON 备份含聊天原文，请妥善保管。导入会创建归档副本。 / This device keeps its own history. JSON backups contain the chat text. Imports create archived copies.</p>
        <div className="row">
          <button disabled={dataBusy} onClick={()=>void runData(()=>window.pic.exportChats(),saved=>saved?"Backup saved / 已保存备份":"")}>Back up chats / 备份聊天</button>
          <button disabled={dataBusy} onClick={()=>void runData(()=>window.pic.importChats(),count=>count===null?"":`Imported / 已导入 ${count}`)}>Import or restore / 导入或恢复</button>
          <button disabled={dataBusy} onClick={()=>void runData(()=>window.pic.saveDeviceBackup(),
            saved=>saved?"Device backup saved / 已备份本机数据库":"")}>Back up this device / 备份本机数据库</button>
          <button disabled={dataBusy} onClick={()=>{
            if (window.confirm("下次打开时用本机备份恢复数据库，并保留恢复前数据库副本。继续？ / Restore this device’s database on next launch and keep a copy of the previous database?"))
              void runData(()=>window.pic.restoreDeviceBackup(),staged=>staged?"Restart PIC to restore / 重启 PIC 以恢复":"");
          }}>Restore this device / 恢复本机数据库</button>
          <button disabled={dataBusy} onClick={()=>void runData(()=>window.pic.checkIntegrity(),()=>"Database checks passed / 数据库检查通过")}>Check database / 检查数据库</button>
        </div>
        <label>Concurrent chats / 并发聊天
          <select aria-label="Concurrent chats / 并发聊天" disabled={dataBusy} value={concurrency}
            onChange={event=>{const value=Number(event.target.value);void runData(()=>window.pic.setConcurrency(value),
              updated=>{setConcurrency(updated);return "Concurrency saved / 并发设置已保存";});}}>
            {Array.from({length:16},(_,index)=>index+1).map(value=><option key={value}>{value}</option>)}
          </select>
        </label>
        {dataNotice && <p role="status">{dataNotice}</p>}
      </section>



      </div> : <div className="chat-workspace">
        <div className="chat-toolbar">
          <div>
            <strong>{activeConversation?.conversation.title ?? "Personal workspace / 个人工作区"}</strong>
            <small>{activeConversation?.conversation.providerLabel ?? "Choose an account for a new conversation / 为新对话选择账号"}</small>
          </div>
          <div className="row">
            <select aria-label="Account for new chats / 新聊天账号" disabled={chatBusy || !providers.length} value={selectedProviderId} onChange={e=>setSelectedProviderId(e.target.value)}>
              <option value="">选择账号 / Select account</option>
              {providers.map(p=><option key={p.id} value={p.id} disabled={p.status!=="connected"}>{p.label} · {p.provider} · {p.status}</option>)}
            </select>
            {currentChat?.status === "active" && <button disabled={chatBusy} onClick={()=>setRename(currentChat.title)}>Rename / 重命名</button>}
            {currentChat?.status === "archived" && currentChat.providerAccountId &&
              <button disabled={chatBusy} onClick={()=>void moveChat(chatId,"restore")}>Unarchive / 取消归档</button>}
            {currentChat && <button disabled={chatBusy || generating || localRunning} onClick={()=>void moveChat(chatId,"trash")}>Move to trash / 移到回收站</button>}
            {currentChat?.providerAccountId && <button onClick={()=>setShowMemory(old=>!old)}>Memory / 记忆</button>}
            {currentChat && <button disabled={dataBusy} onClick={()=>void runData(()=>window.pic.exportChats(chatId),
              saved=>saved?"Chat exported / 已导出聊天":"")}>Export / 导出</button>}
            {activeConversation && <button disabled={chatBusy || generating || localRunning || currentChat?.status!=="active"} onClick={()=>void archiveChat()}>Archive</button>}
            <button disabled={chatBusy} onClick={()=>void refreshWorkspace()}>Refresh</button>
          </div>
        </div>
        {dataNotice && <div role="status" className="chat-status">{dataNotice}</div>}
        {rename !== null && <form className="chat-search" onSubmit={event=>{event.preventDefault();void renameChat();}}>
          <input aria-label="Chat title / 聊天名称" autoFocus value={rename} maxLength={200} onChange={event=>setRename(event.target.value)}/>
          <button disabled={!rename.trim()}>Save / 保存</button>
          <button type="button" onClick={()=>setRename(null)}>Cancel / 取消</button>
        </form>}
        <div className="chat-search">
          <input value={chatSearch} placeholder="Search all saved messages / 搜索全部历史消息" onChange={e=>setChatSearch(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void searchChats();}} />
          <button disabled={chatBusy} onClick={()=>void searchChats()}>Search</button>
          {searchResults.length>0 && <button onClick={()=>setSearchResults([])}>Clear</button>}
        </div>
        {searchResults.length>0 && <div className="search-results">
          {searchResults.map(hit=><button key={hit.id} onClick={()=>{setSearchResults([]);setSourceMessage(hit.id);void openChat(hit.conversationId,hit.sequence+51);}}>
            <strong>{hit.conversationTitle}</strong><small>{hit.content.slice(0,180)}</small>
          </button>)}
        </div>}
        {showMemory && currentChat?.providerAccountId && activeConversation && <MemoryPanel key={chatId}
          id={chatId} messages={activeConversation.messages} openSource={source=>{
            setShowMemory(false);
            setSourceMessage(source.messageId);
            if (source.conversationId !== chatId || !activeConversation.messages.some(message=>message.id===source.messageId))
              void openChat(source.conversationId,source.sequence+51);
          }}/>}
        {activeConversation ? <>
          <div className="chat-message-list">
            {activeConversation.hasOlder && <button disabled={chatBusy} onClick={()=>void loadOlder()}>Load older messages / 加载更早消息</button>}
            {!!activeConversation.messages.length && activeConversation.messages.at(-1)!.sequence < activeConversation.conversation.messageCount &&
              <button disabled={chatBusy} onClick={()=>void openChat(chatId)}>Jump to latest / 跳到最新</button>}
            {activeConversation.messages.map(message=><article id={"message-"+message.id} key={message.id} className={"chat-message "+message.role}>
              <div className="message-role">{message.role==="tool" ? "Local result / 本机结果" : message.role} · {message.status}</div>
              <div className="message-content">{message.content || (message.status==="streaming"?"Generating…":"")}</div>
            </article>)}
            {!activeConversation.messages.length && <div className="chat-empty">加载模型后发送第一条消息。<br/>Load models to send your first message.</div>}
          </div>
          <div className="chat-composer">
            {contextUsage && <small className="chat-status">
              上下文 / Context: {contextUsage.inputTokens.toLocaleString()} / {contextUsage.inputLimit.toLocaleString()} tokens
              {contextUsage.estimated ? " (estimated / 估算)" : ""} ·
              摘要版本 / Summary revision: {contextUsage.summaryRevision}
            </small>}
            <div className="row">
              <button disabled={chatBusy || generating || localRunning || currentChat?.status!=="active"} onClick={()=>void loadChatModels()}>Load models / 加载模型</button>
              <select aria-label="Chat model / 聊天模型" value={modelChoice} disabled={generating || !chatModels[chatId]?.length}
                onChange={e=>setChatModel(old=>({...old,[chatId]:e.target.value}))}>
                <option value="">Select model / 选择模型</option>
                {chatModels[chatId]?.map(item=><option key={item.slug} value={item.slug}>{item.displayName}</option>)}
              </select>
            </div>
            <textarea aria-label="Message / 消息" disabled={currentChat?.status!=="active"} maxLength={2*1024*1024}
              value={drafts[chatId] ?? ""} onChange={e=>setDrafts(old=>({...old,[chatId]:e.target.value}))}
              placeholder="Write a message / 输入消息" />
            <div className="row">
              {generating ? <button onClick={()=>void window.pic.cancelChat(chatId)}>Stop / 停止</button> :
                <button disabled={!modelChoice || !drafts[chatId]?.trim() || currentChat?.status!=="active" || currentChat.provider!=="chatgpt-plan" || localRunning}
                  onClick={()=>void sendChat(false)}>Send / 发送</button>}
              {localWorkspaces.length>0 && currentChat?.provider==="chatgpt-plan" && currentChat.status==="active" && <>
                <select aria-label="Local workspace / 本机工作区" value={localWorkspace[chatId]??""}
                  disabled={generating||localRunning} onChange={event=>setLocalWorkspace(old=>({...old,[chatId]:event.target.value}))}>
                  <option value="">Choose local workspace / 选择本机工作区</option>
                  {localWorkspaces.map(workspace=><option value={workspace.id} key={workspace.id}>{workspace.label}</option>)}
                </select>
                <button disabled={!localWorkspace[chatId] || !modelChoice || !drafts[chatId]?.trim() || generating || localRunning}
                  onClick={()=>void sendChat(false,localWorkspace[chatId])}>Propose local action / 提议本机操作</button>
              </>}
              {localAction?.state==="ready" && <button disabled={generating} onClick={()=>void runLocalAction()}>
                Run shown action in {localAction.workspaceLabel} / 执行所示操作
              </button>}
              {localRunning && <button onClick={()=>void window.pic.cancelLocalChatAction(chatId)}>Cancel local action / 取消本机操作</button>}
              {localAction?.state==="result" && <button disabled={generating || !modelChoice} onClick={()=>{
                if (window.confirm("将聊天中显示的本机执行结果发送到当前 ChatGPT Plus 对话？ / Send the displayed local result to this ChatGPT Plus conversation?"))
                  void sendChat(false,undefined,localAction.proposalId);
              }}>Send reviewed result / 发送已审阅结果</button>}
              {canRetry && <button disabled={generating || !modelChoice || currentChat?.status!=="active"}
                onClick={()=>void sendChat(true)}>Retry last response / 重试上次回复</button>}
            </div>
            {requestErrors[chatId] && <p role="alert">{errors[requestErrors[chatId]!] ?? requestErrors[chatId]}</p>}
          </div>
        </> : <div className="chat-empty">
          <div className="welcome-symbol">∞</div>
          <h2>Persistent conversations / 持久化聊天</h2>
          <p>聊天记录保存在本机 SQLite 数据库。创建多个独立会话；归档不会删除原始消息。<br/>Conversations are stored in the local SQLite database. Create independent sessions; archiving never deletes raw messages.</p>
          <button disabled={chatBusy || !providers.some(p=>p.status==="connected")} onClick={()=>void createChat()}>＋ New conversation / 新建对话</button>
          {!providers.some(p=>p.status==="connected") && <p>先到 Connections 设置连接 ChatGPT。<br/>Connect ChatGPT in Connections first.</p>}
        </div>}
        {chatBusy && <p className="chat-status">Working / 处理中…</p>}
        {chatNotice && <p className="chat-error" role="alert">{chatNotice}</p>}
      </div>}
    </section>
  </main>;
}
