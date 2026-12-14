import { useEffect, useRef, useState } from "react";
import { TEST_PROMPT, type AccountState, type ModelChoice, type Result } from "../../shared/api.js";

const errors: Record<string,string> = {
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
  const [completed, setCompleted] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const active = useRef(false);
  const selected = state?.profiles.find(p => p.id === state.profileId);
  const authorized = state?.status === "connected" && state.sharing;
  const showError = (code: string) => setNotice(errors[code] ?? "操作失败 / Operation failed: " + code);
  function updateState(value: AccountState) {
    setState(value);
    if (value.sharing && value.profileId && !localStorage.getItem("pic.welcome." + value.profileId)) setWelcome(true);
  }
  async function execute<T>(name: string, action: () => Promise<Result<T>>, success: (value:T)=>void) {
    if (active.current) return;
    active.current = true; setBusy(name); setNotice("");
    try {
      const result = await action();
      if (result.ok) success(result.value); else showError(result.code);
    } catch { showError("operation_failed"); }
    finally { active.current = false; setBusy(""); }
  }
  function change(name: string, action: () => Promise<Result<AccountState>>) {
    setModels([]); setModel(""); setOutput(""); setCompleted(false);
    void execute(name, action, updateState);
  }
  useEffect(() => {
    const off = window.pic.onDelta(delta => setOutput(old => old + delta));
    // No automatic model calls, sign-in, or background inference.
    void execute("load", () => window.pic.accounts(), updateState);
    return off;
  }, []);
  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">∞</div><div><div className="brand-name">PIC</div><div className="brand-caption">PERSONAL INFINITE CHAT</div></div></div>
      <button className="new-chat" disabled>＋ New chat / 新对话 (M0.2)</button>
      <div className="sidebar-section-label">M0.1 · CONNECTION LAB</div>
      <div className="empty-list">本地账号授权与模型连接测试<br/>Local account and model verification</div>
      <div className="sidebar-footer"><div className="profile-avatar">A</div><div className="profile-label"><strong>Local profile</strong><span>Private on this device</span></div></div>
    </aside>
    <section className="main-panel">
      <header className="topbar"><div className="breadcrumb">Settings / 设置 · M0.1</div><div className="connection-state"><i className={authorized ? "status-dot ready":"status-dot"}/>{state?.status ?? "Initializing"}</div></header>
      <div className="lab">
        <h2>Use your ChatGPT plan / 使用 ChatGPT 订阅</h2>
        <p>仅用于本应用中的授权请求。订阅资格和使用限额仍适用；不共享账号、不自动换号、不自动付费。<br/>Eligible in-app requests use your plan or credits. Existing limits apply. No account sharing, automatic account rotation or paid fallback.</p>
        <details><summary>隐私说明 / Privacy notice</summary><p>PIC 在本设备保存连接档案；OAuth 凭证由 Windows DPAPI 加密。账号基础信息由官方授权流程提供，测试请求仅发送下方固定文本给 OpenAI。不读取网页聊天历史，不上传本地数据库，不运行后台推理。断开可撤销当前连接；在 ChatGPT 设置中管理授权和用量。</p><p>Connection profiles stay on this device; OAuth credentials are protected by Windows DPAPI. OpenAI authorization provides account metadata. The test sends only the fixed prompt below to OpenAI. No web history access, database uploads or background inference. Disconnect the selected connection or manage authorization and usage in ChatGPT settings.</p></details>
        <label className="consent"><input type="checkbox" checked={consent} disabled={!!busy} onChange={e=>setConsent(e.target.checked)}/> 我已阅读并同意上述说明 / I have read and agree to this notice.</label>
        <div className="row">
          <button disabled={!!busy || !consent} onClick={()=>change("sign-in",()=>window.pic.signIn("new"))}>Continue with ChatGPT</button>
          {busy==="sign-in" && <button onClick={()=>void window.pic.cancelSignIn()}>取消登录 / Cancel sign-in</button>}
          <button disabled={!!busy} onClick={()=>void execute("load",()=>window.pic.accounts(),updateState)}>刷新 / Refresh</button>
          <button onClick={()=>void window.pic.manageUsage()}>Manage usage / 管理用量</button>
        </div>
        <h3>连接档案 / Connections</h3>
        <select disabled={!!busy} value={state?.profileId ?? ""} onChange={e=>change("select",()=>window.pic.selectAccount(e.target.value))}>
          <option value="" disabled>选择账号 / Select connection</option>
          {state?.profiles.filter(p=>!p.pending).map(p=><option key={p.id} value={p.id}>{p.label}{p.identityLabel ? " · " + p.identityLabel : ""} · {p.status}</option>)}
        </select>
        <div className="row">
          {state?.profiles.filter(p=>p.pending).map(p=><button key={p.id} disabled={!!busy || !consent} onClick={()=>change("sign-in",()=>window.pic.signIn("selected",p.id))}>继续 / Resume {p.label}</button>)}
          <button disabled={!!busy || !consent || !selected || selected.requiresNewRegistration} onClick={()=>selected && change("sign-in",()=>window.pic.signIn("selected",selected.id))}>重新授权 / Reconnect</button>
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
        {notice && <p role="alert" className="error-text">{notice}</p>}
        <small>测试输出暂不保存；永久聊天历史和多会话将在 M0.2 接入。 / Diagnostic output is not saved yet. Persistent chat and multiple conversations follow in M0.2.</small>
      </div>
    </section>
  </main>;
}
