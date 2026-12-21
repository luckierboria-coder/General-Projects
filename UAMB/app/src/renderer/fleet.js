(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let busy=false, initialized=false, visible=false;
  function message(text){$('fleetMessage').textContent=text;}
  function element(tag, text, cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
  function updateFields(){const agent=$('fleetMode').value==='agent',master=$('fleetMode').value==='master',tls=master&&$('fleetTransport').value==='direct',cf=master&&$('fleetTransport').value==='cloudflare';$('fleetCloudflareFields').hidden=!cf;$('fleetMasterOrigin').required=cf;$('fleetTunnelToken').required=cf;$('fleetAgentFields').hidden=!agent;$('fleetMasterFields').hidden=!master;$('fleetTlsFields').hidden=!tls;$('fleetOrigin').required=agent;$('fleetToken').required=agent;$('fleetCert').required=tls;$('fleetKey').required=tls;}
  function button(text,fn,disabled=false){const b=element('button',text,'outline-btn');b.type='button';b.disabled=disabled;b.addEventListener('click',()=>run(fn));return b;}
  function show(state){
    $('fleetStatus').textContent=state.mode+' · '+state.status;
    if(!initialized){$('fleetMode').value=state.mode;$('fleetTransport').value=state.cloudflare?'cloudflare':state.directTls?'direct':'loopback';if(state.origin)$('fleetMasterOrigin').value=state.origin;updateFields();initialized=true;}
    $('fleetMasterPanel').hidden=state.mode!=='master';
    if(state.mode!=='master')return;
    $('fleetProvision').hidden=!state.cloudflare;
    $('fleetListener').textContent=state.cloudflare?'Cloudflare · '+state.status+' · '+state.origin:state.directTls?'Direct HTTPS listener on port '+state.port+'. A reachable route and trusted certificate are required.':'Local listener: 127.0.0.1:'+state.port+'. Remote devices require a trusted HTTPS route to this machine.';
    const registered=state.devices.filter(d=>!d.revoked);
    const installed=registered.filter(d=>d.lastSeen);
    const countries=Object.create(null);for(const d of installed){const key=d.country||'Unknown';countries[key]=(countries[key]||0)+1;}
    $('fleetCounts').textContent=installed.length+' reporting installations · '+installed.filter(d=>d.online).length+' online · '+(registered.length-installed.length)+' awaiting first connection';
    $('fleetCountries').textContent='Approximate country: '+(Object.entries(countries).map(([k,v])=>k+': '+v).join(' · ')||'No reports yet');
    const area=$('fleetDevices');
    const open=new Set([...area.querySelectorAll('details[open]')].map(n=>n.dataset.device));
    area.replaceChildren();
    if(!state.devices.length){area.append(element('p','No devices enrolled yet.','soft-note'));return;}
    for(const d of state.devices){
      const item=element('article',null,'card');
      item.append(element('h3',d.name));
      item.append(element('p',(d.revoked?'Revoked':d.online?'Online':'Offline')+' · '+(d.snapshot?.platform||'Not reported')+' · '+(d.snapshot?.version||'Unknown version')+(d.country?' · '+d.country:''),'soft-note'));
      if(d.lastSeen)item.append(element('p','Last seen: '+new Date(d.lastSeen).toLocaleString(),'soft-note'));
      if(d.snapshot)item.append(element('p',Object.entries(d.snapshot.services).map(([k,v])=>k+': '+(v?'running':'stopped')).join(' · ')));
      if(d.pending)item.append(element('p','Queued: '+d.pending.action+' '+d.pending.version,'soft-note'));
      const details=element('details');details.dataset.device=d.id;details.open=open.has(d.id);details.append(element('summary','Diagnostics & update history'));
      const entries=[...(d.snapshot?.events||[]),...(d.snapshot?.metaEvents||[])];
      const pre=element('pre',entries.length?entries.map(x=>[x.at,x.component,x.kind,x.httpStatus].filter(Boolean).join(' | ')).join('\n'):'No categorized errors reported.','diagnostic-preview');details.append(pre);
      const hist=d.history||[];details.append(element('pre',hist.length?hist.map(x=>x.at+' | '+x.version+' | '+x.state).join('\n'):'No update requests completed.','diagnostic-preview'));
      item.append(details);
      const actions=element('div',null,'actions');
      actions.append(button('Check update',()=>latest(d.id,'check'),d.revoked||!!d.pending),button('Download update',()=>latest(d.id,'download'),d.revoked||!!d.pending),
        button('Revoke device',async()=>{if(window.confirm('Revoke '+d.name+'? This device will no longer be able to report or receive updates.')){await window.bridge.fleetRevoke(d.id);message('Device revoked.');}},d.revoked));
      item.append(actions);area.append(item);
    }
  }
  async function refresh(){show(await window.bridge.fleetState());}
  async function run(fn){
    if(busy)return;busy=true;
    try{message('Working…');await fn();await refresh();}
    catch(e){message(e?.message||'Fleet operation failed.');}
    finally{busy=false;}
  }
  async function latest(id,action){
    if(!window.confirm('Queue the latest stable GitHub release for '+(id==='all'?'all enrolled devices':'this device')+'?')){message('Cancelled.');return;}
    const r=await window.bridge.fleetLatest(id,action);message(r.queued+' queued; '+r.skipped+' skipped.');
  }
  $('fleetMode').addEventListener('change',updateFields);
  $('fleetTransport').addEventListener('change',updateFields);
  $('fleetModeForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{
    const mode=$('fleetMode').value;
    if(mode==='agent'&&!window.confirm('Allow this master to receive categorized diagnostics and request updates under the selected policy?')){message('Cancelled.');return;}
    if(mode==='master'&&$('fleetTransport').value==='direct'&&!window.confirm('Enable an authenticated HTTPS listener on this computer? Only enroll trusted devices.')){message('Cancelled.');return;}
    const input={mode,transport:$('fleetTransport').value,masterOrigin:$('fleetMasterOrigin').value.trim(),tunnelToken:$('fleetTunnelToken').value.trim(),certPath:$('fleetCert').value.trim(),keyPath:$('fleetKey').value.trim(),origin:$('fleetOrigin').value.trim(),caPath:$('fleetCa').value.trim(),token:$('fleetToken').value.trim(),policy:$('fleetPolicy').value};
    try{await window.bridge.fleetConfigure(input);message('Fleet mode saved.');}finally{$('fleetToken').value='';$('fleetTunnelToken').value='';}
  });});
  $('fleetEnrollForm').addEventListener('submit',e=>{e.preventDefault();run(async()=>{await window.bridge.fleetEnroll($('fleetDeviceName').value.trim());$('fleetDeviceName').value='';message('Private enrollment token copied. Share it only with the named device owner.');});});
  $('fleetImport').addEventListener('click',()=>run(async()=>{const r=await window.bridge.fleetImport();if(!r.canceled){initialized=false;message('Company enrollment imported.');}}));
  $('fleetProvision').addEventListener('click',()=>run(async()=>{const r=await window.bridge.fleetProvision($('fleetDeviceName').value.trim());if(!r.canceled){$('fleetDeviceName').value='';message('Enrollment file saved. Share privately with the authorized device administrator.');}}));
  $('fleetRefresh').addEventListener('click',()=>run(async()=>{message('Refreshed.');}));
  $('fleetCheckAll').addEventListener('click',()=>run(()=>latest('all','check')));
  $('fleetDownloadAll').addEventListener('click',()=>run(()=>latest('all','download')));
  document.addEventListener('bridge:tabchange',e=>{visible=e.detail.to==='fleet';if(visible&&!busy)refresh().catch(()=>{});});
  if(location.hash==='#fleet'){visible=true;refresh().catch(()=>{});}
  setInterval(()=>{if(visible&&!busy&&!$('fleetDevices').contains(document.activeElement))refresh().catch(()=>{});},15000);
})();
