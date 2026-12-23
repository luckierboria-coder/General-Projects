(() => {
  const $ = id => document.getElementById(id);
  const val = id => $(id).value.trim();
  const text = (el,value) => { el.textContent = value; return el; };
  const el = (tag,value='') => text(document.createElement(tag),value);
  let current, revision=0;
  function button(label,fn) {
    const b=el('button',label); b.onclick=fn; return b;
  }
  function edit(c) {
    $('auto-settings').open=true;
    $('alias').value=c.name;
    $('transport').value=c.type;
    $('endpoint').value=c.command || c.url;
    $('args').value=(c.args || []).join('\n');
    $('transport').onchange();
  }
  function render(state) {
    current=state;
    text($('autoState'), state.active?'已授权':'未授权');
    $('enabled').checked=state.active;
    $('arm').disabled=true;
    $('cancelTask').disabled=!state.active;
    $('services').replaceChildren();
    const rows=new Set([...state.configs,...state.peers].map(c=>c.name));
    for (const name of rows) {
      const c=state.configs.find(item=>item.name===name);
      const p=state.peers.find(item=>item.name===name);
      const row=el('div');row.className='service';
      row.append(el('strong',name+' · '+(p?.status || '未启动')));
      if (p) {
        row.append(button('停止',()=>request('disconnect',{name})));
        row.append(el('small',(p.capabilities || []).join(' · ')+' / '+p.tools.length+' 个工具'));
      } else if (c) {
        row.append(button('启动',()=>{
          const token=$('secret').value;
          $('secret').value='';
          request('start',{name,token});
        }),button('编辑',()=>edit(c)),button('移除',()=>request('remove',{name})));
      }
      $('services').append(row);
    }
    const checked = selected();
    $('grants').replaceChildren();
    for (const peer of state.peers) for (const name of peer.tools) {
      const label=el('label'), box=el('input');
      box.type='checkbox';box.value=peer.name+'/'+name;
      box.checked=checked.includes(box.value) && !state.active;
      box.disabled=state.active || peer.status!=='已连接';
      label.append(box,box.value); $('grants').append(label);
    }
    if (!$('grants').children.length) text($('grants'),'启动服务后会自动读取工具。');
    text($('answer'),state.answer);
    if (state.answer) $('notesPanel').open=true;
    $('notes').replaceChildren(...state.notes.map(n=>{
      const row=el('div');row.className='service';
      row.append(el('span',n.text.slice(0,60)),button('查看',()=>{$('note').value=n.text;}),
        button('加入任务',()=>{$('prompt').value+='\n'+n.text;}),
        button('删除',()=>request('forget',{id:n.id})));
      return row;
    }));
    $('auto-activity').replaceChildren(...state.logs.slice().reverse().map(l=>
      el('div',new Date(l.time).toLocaleString('zh-CN')+'  '+(l.id || '系统')+'  '+l.message)));
  }
  const selected = ()=>[...$('grants').querySelectorAll('input:checked')].map(box=>box.value);
  async function request(op,data) {
    const version=++revision;
    try {
      const result=await window.bridge.auto(op,data);
      if (result.error) throw Error(result.error);
      if (result.found) {
        $('found').replaceChildren(...result.found.map(c=>button('查看 '+c.name,()=>edit(c))));
        text($('feedback'),'发现 '+result.found.length+' 项，跳过 '+result.skipped+' 项。查看并保存后才能启动。');
      } else if(version===revision) {
        render(result);
        if (op!=='state') text($('feedback'),result.active?'已授权，请在目标标签页按 Alt+Shift+U。':'操作结束，请核对服务状态和记录。');
      }
    } catch(error){text($('feedback'),error.message);}
  }
  $('transport').onchange=()=>{$('argLabel').hidden=!['stdio','job'].includes(val('transport'));};
  $('auto-save').onclick=()=>request('save',{name:val('alias'),type:val('transport'),
    ...(['stdio','job'].includes(val('transport'))?{command:val('endpoint'),args:val('args')?val('args').split('\n'):[]}:{url:val('endpoint')})});
  for(const [id,op] of Object.entries({originalLocal:'originalLocal',originalChrome:'originalChrome',workspace:'workspace',scan:'scan',importFile:'import',panic:'panic',cancelTask:'cancel'}))
    $(id).onclick=()=>request(op);
  for (const id of ['copyLocal','copyChrome']) $(id).onclick=async()=>{
    const result=await window.bridge.auto(id,{format:val('clientFormat')});
    text($('profileStatus'),result.error || (result.copied?'已复制到剪贴板。':'已取消。'));
  };
  $('enabled').onchange=()=>{
    if (current?.active) request('cancel');
    else $('arm').disabled=!$('enabled').checked;
  };
  $('arm').onclick=()=>request('arm',{href:val('href'),prompt:val('prompt'),limit:Number(val('limit')),
    editor:val('editor'),send:val('send'),reply:val('reply'),tools:selected()});
  for (const action of ['save','load','reset']) {
    $(action+'Adapter').onclick=()=>{
      try {
        const origin=new URL(val('href')).origin;
        if (origin==='null') throw Error();
        const key='uamb-selector:'+origin;
        const keys=['editor','send','reply'];
        if (action==='save') {
          const data=keys.map(k=>val(k));
          for (const selector of data) if (selector) document.createDocumentFragment().querySelector(selector);
          localStorage.setItem(key,JSON.stringify(data));
        } else {
          if(action==='reset') localStorage.removeItem(key);
          const data=JSON.parse(localStorage.getItem(key) || '[]');
          keys.forEach((k,i)=>$(k).value=data[i] || '');
          if(action==='load' && !data.length) return text($('feedback'),'没有该网站的适配记录，已使用默认值。');
        }
        text($('feedback'),origin+' · '+({save:'已保存',load:'已读取',reset:'已删除'})[action]);
      } catch {text($('feedback'),'请检查网址和 CSS 选择器。');}
    };
  }
  $('capture').onclick=()=>{$('note').value=current.answer.slice(0,6000);};
  $('saveNote').onclick=()=>request('note',{text:val('note')});
  $('clearHistory').onclick=()=>request('clear');
  window.bridge.onAuto(()=>request('state'));
  request('state');
})();
