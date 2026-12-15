import { useEffect, useState } from "react";
import type { ConversationMessage, MemoryEntry, MemoryKind, MemoryPreference, MemoryScope, MemorySource, Result } from "../../shared/api.js";

const categories: Record<MemoryKind,string> = {
  preference:"User preference / 用户偏好", project:"Project / 项目", conversation:"Conversation / 会话",
  decision:"Decision / 决策", task:"Task / 待办", technical:"Technical / 技术"
};

interface Props {
  id: string;
  messages: ConversationMessage[];
  openSource: (source: MemorySource) => void;
}

export function MemoryPanel({id,messages,openSource}: Props): React.JSX.Element {
  const [prefs,setPrefs] = useState<MemoryPreference|null>(null);
  const [entries,setEntries] = useState<MemoryEntry[]>([]);
  const [query,setQuery] = useState("");
  const [since,setSince] = useState("");
  const [messageId,setMessageId] = useState("");
  const [kind,setKind] = useState<MemoryKind>("conversation");
  const [scope,setScope] = useState<MemoryScope>("conversation");
  const [importance,setImportance] = useState(2);
  const [edit,setEdit] = useState<{id:string;content:string}|null>(null);
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);

  async function load() {
    const result = await window.pic.listMemories(id,query,since);
    if (result.ok) setEntries(result.value);
    else setNotice(result.code);
  }

  useEffect(()=>{
    let mounted = true;
    void Promise.all([window.pic.memoryPreferences(id),window.pic.listMemories(id)])
      .then(([preferences,list])=>{
        if (!mounted) return;
        if (preferences.ok) setPrefs(preferences.value);
        else setNotice(preferences.code);
        if (list.ok) setEntries(list.value);
        else setNotice(list.code);
      }).catch(()=>{if(mounted)setNotice("operation_failed");});
    return ()=>{mounted=false;};
  },[id]);

  async function run<T>(action: () => Promise<Result<T>>, onSuccess?: (value:T)=>void) {
    setBusy(true);
    setNotice("");
    try {
      const result = await action();
      if (!result.ok) { setNotice(result.code); return; }
      onSuccess?.(result.value);
      await load();
    } catch { setNotice("operation_failed"); }
    finally { setBusy(false); }
  }

  return <section className="memory-panel">
    <h2>Memory / 记忆</h2>
    {notice && <p role="alert">{notice}</p>}
    {prefs && <>
      <label><input type="checkbox" checked={prefs.extract}
        onChange={event=>setPrefs({...prefs,extract:event.target.checked})}/> Extract marked notes locally / 本机提取带标记的笔记</label>
      <label><input type="checkbox" checked={prefs.share}
        onChange={event=>setPrefs({...prefs,share:event.target.checked})}/> Share scoped memories in this account on this device / 在本机同账号的聊天间共享指定记忆</label>
      <label>Project name / 项目名 <input value={prefs.project} maxLength={100}
        onChange={event=>setPrefs({...prefs,project:event.target.value})}/></label>
      <fieldset><legend>Use in context / 参与上下文</legend>
        {(Object.keys(categories) as MemoryKind[]).map(category=><label key={category}>
          <input type="checkbox" checked={!prefs.disabled.includes(category)} onChange={event=>setPrefs({...prefs,
            disabled:event.target.checked ? prefs.disabled.filter(item=>item!==category) : [...prefs.disabled,category]})}/>
          {categories[category]}
        </label>)}
      </fieldset>
      <button disabled={busy} onClick={()=>void run(()=>window.pic.setMemoryPreferences(id,prefs),setPrefs)}>Save preferences / 保存设置</button>
      <p>标记示例：记住：项目路径。共享的记忆可能随相关聊天发送给同一服务商账号。 / Example: “Remember: the project path.” Shared memories can be sent with relevant requests to the same provider account.</p>
    </>}
    <form className="row" onSubmit={event=>{event.preventDefault();void load().catch(()=>setNotice("operation_failed"));}}>
      <input aria-label="Search memories / 搜索记忆" placeholder="Search memories / 搜索记忆" maxLength={500} value={query} onChange={e=>setQuery(e.target.value)}/>
      <label>Updated since / 更新于 <input type="date" value={since} onChange={e=>setSince(e.target.value)}/></label>
      <button>Search / 搜索</button>
    </form>
    <form className="row" onSubmit={event=>{event.preventDefault();void run(()=>window.pic.captureMemory(id,messageId,kind,scope,importance));}}>
      <select aria-label="Source message / 来源消息" value={messageId} onChange={event=>setMessageId(event.target.value)}>
        <option value="">Choose a message / 选择消息</option>
        {messages.filter(message=>message.status==="complete" && message.content.trim()).map(message=>
          <option key={message.id} value={message.id}>#{message.sequence} {message.content.slice(0,60)}</option>)}
      </select>
      <select aria-label="Memory type / 记忆类别" value={kind} onChange={event=>setKind(event.target.value as MemoryKind)}>
        {(Object.keys(categories) as MemoryKind[]).map(category=><option key={category} value={category}>{categories[category]}</option>)}
      </select>
      <select aria-label="Memory scope / 记忆范围" value={scope} onChange={event=>setScope(event.target.value as MemoryScope)}>
        <option value="conversation">This chat / 本聊天</option>
        <option value="project" disabled={!prefs?.share || !prefs.project}>Project / 项目</option>
        <option value="user" disabled={!prefs?.share}>This account / 本账号</option>
      </select>
      <label>Importance / 重要性 <select value={importance} onChange={event=>setImportance(Number(event.target.value))}>
        <option value={1}>Low / 低</option><option value={2}>Normal / 普通</option><option value={3}>High / 高</option>
      </select></label>
      <button disabled={busy || !messageId}>Save memory / 保存记忆</button>
    </form>
    {entries.map(entry=><article key={entry.id}>
      <small>{categories[entry.kind]} · {entry.scope} · {entry.state} · {entry.updatedAt.slice(0,10)}</small>
      {edit?.id === entry.id ? <div>
        <textarea aria-label="Memory text / 记忆内容" maxLength={4000} value={edit.content}
          onChange={event=>setEdit({id:entry.id,content:event.target.value})}/>
        <button disabled={busy || !edit.content.trim()} onClick={()=>void run(()=>window.pic.reviseMemory(id,entry.id,edit.content),()=>setEdit(null))}>Save revision / 保存修订</button>
        <button onClick={()=>setEdit(null)}>Cancel / 取消</button>
      </div> : <p>{entry.content}</p>}
      <div className="row">
        {entry.sources.map(source=><button key={source.messageId} onClick={()=>openSource(source)}>Source / 来源 #{source.sequence}</button>)}
        {entry.state==="active" && <button disabled={busy} onClick={()=>setEdit({id:entry.id,content:entry.content})}>Edit / 编辑</button>}
        <button disabled={busy} onClick={()=>{
          if (window.confirm("删除这条记忆？聊天原文仍会保留。 / Delete this memory? The source chat message will remain."))
            void run(()=>window.pic.deleteMemory(id,entry.id));
        }}>Delete / 删除</button>
      </div>
    </article>)}
  </section>;
}
