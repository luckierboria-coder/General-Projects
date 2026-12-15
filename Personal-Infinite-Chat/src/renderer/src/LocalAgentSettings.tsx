import { useEffect, useState } from "react";
import type { LocalToolDefinition, LocalWorkspace } from "../../shared/api.js";

export default function LocalAgentSettings(): React.JSX.Element {
  const [workspaces, setWorkspaces] = useState<LocalWorkspace[]>([]);
  const [tools, setTools] = useState<LocalToolDefinition[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function refresh() {
    setBusy(true);
    setNotice("");
    try {
      const [workspaceResult, toolResult] = await Promise.all([
        window.pic.listLocalWorkspaces(), window.pic.listLocalTools()
      ]);
      if (workspaceResult.ok) setWorkspaces(workspaceResult.value);
      else setNotice("工作目录读取失败 / Failed to load workspaces: " + workspaceResult.code);
      if (toolResult.ok) setTools(toolResult.value);
      else setNotice("工具目录读取失败 / Failed to load tools: " + toolResult.code);
    } catch {
      setNotice("本地代理状态读取失败 / Failed to load Local Agent status.");
    } finally { setBusy(false); }
  }

  async function addWorkspaces() {
    setBusy(true);
    setNotice("");
    try {
      const result = await window.pic.addLocalWorkspaces();
      if (result.ok) setWorkspaces(result.value);
      else setNotice("添加工作目录失败 / Failed to add workspace: " + result.code);
    } catch { setNotice("添加工作目录失败 / Failed to add workspace."); }
    finally { setBusy(false); }
  }

  async function removeWorkspace(id: string) {
    setBusy(true);
    setNotice("");
    try {
      const result = await window.pic.removeLocalWorkspace(id);
      if (result.ok) setWorkspaces(result.value);
      else setNotice("移除工作目录失败 / Failed to remove workspace: " + result.code);
    } catch { setNotice("移除工作目录失败 / Failed to remove workspace."); }
    finally { setBusy(false); }
  }

  useEffect(() => { void refresh(); }, []);

  return <section className="settings-panel">
    <h2>Local Agent / 本地执行代理</h2>
    <p>
      为 PIC 明确授权可访问的项目目录。文件写入、程序执行和 PowerShell 每次都需要 Windows 确认；读取仅限已选目录。
      <br />
      Explicitly authorize project folders for PIC. Every file write, process execution and PowerShell run requires Windows confirmation; reads are restricted to selected folders.
    </p>
    <details>
      <summary>执行安全边界 / Execution safety boundary</summary>
      <p>
        PIC 不会自动获得管理员权限。文件操作限制在已选工作目录；子进程本身没有操作系统级沙箱，可能访问工作目录以外的资源，因此每次启动前都会显示命令并要求确认。读取工具会拦截已知凭证路径和 .git。
        <br />
        PIC never elevates to administrator. File tools are scoped to selected workspaces. Child processes are not OS-sandboxed and may access resources outside a workspace, so every launch shows the command and requires confirmation. The file tools block known credential paths and .git.
      </p>
    </details>
    <div className="row">
      <button disabled={busy} onClick={() => void addWorkspaces()}>＋ 添加工作目录 / Add workspace</button>
      <button disabled={busy} onClick={() => void refresh()}>刷新 / Refresh</button>
    </div>
    <h3>已授权工作目录 / Authorized workspaces</h3>
    {workspaces.length ? workspaces.map(workspace => <div className="row" key={workspace.id}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong>{workspace.label}</strong>
        <div><small>{workspace.path}</small></div>
        <small>{workspace.available ? "可用 / Available" : "目录不可用 / Unavailable"}</small>
      </div>
      <button disabled={busy} onClick={() => void removeWorkspace(workspace.id)}>移除 / Remove</button>
    </div>) : <p>尚未授权任何目录。/ No workspace has been authorized.</p>}
    <h3>已注册工具 / Registered tools</h3>
    <ul>
      {tools.map(tool => <li key={tool.name}>
        <code>{tool.name}</code> — {tool.description}
        {tool.approval === "per-call" ? "（每次确认 / approval required）" : "（只读 / read-only）"}
      </li>)}
    </ul>
    <small>在聊天中选择工作区后，使用「提议本机操作」。你可以先查看模型的提议，再执行和审阅结果。 / Choose a workspace in chat, then select Propose local action. You can review the proposal before running it and inspect the result.</small>
    {notice && <p role="alert" className="error-text">{notice}</p>}
  </section>;
}
