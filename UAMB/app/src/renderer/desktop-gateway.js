(() => {
  const field = name => document.getElementById('gateway' + name);
  const labels = {
    stopped: '已停止 / Stopped', starting: '启动中 / Starting',
    running: '运行中 / Running', stopping: '停止中 / Stopping'
  };
  function render({ status, root, tools, url, terminal, browse, checkJS, roots }) {
    field('Status').dataset.state = status;
    field('Status').textContent = labels[status];
    field('Details').hidden = field('Copy').hidden = status !== 'running';
    field('Root').textContent = tools ? '共享工具 / Shared tools · ' + tools.join(', ') : root || '';
    field('ShareTools').hidden = status !== 'stopped';
    field('ShareTools').disabled = !!roots;
    field('Url').textContent = url || '';
    field('Start').hidden = field('Terminal').disabled = status !== 'stopped';
    field('Start').disabled = false;
    field('Stop').hidden = status === 'stopped';
    field('Stop').disabled = status !== 'running';
    field('Roots').disabled = status !== 'stopped';
    field('Roots').checked = !!roots;
    field('CheckJS').disabled = status !== 'stopped';
    field('CheckJS').checked = !!checkJS;
    field('Browse').disabled = status !== 'stopped';
    field('Browse').checked = !!browse;
    field('Terminal').checked = !!terminal;
    field('Notice').hidden = true;
  }
  async function control(action) {
    field('Start').disabled = field('ShareTools').disabled = true;
    try {
      render(await window.bridge.gateway(action, field('Terminal').checked, field('Browse').checked, field('CheckJS').checked, field('Roots').checked));
      if (action === 'copy') {
        field('Notice').textContent = '令牌已复制，请留意剪贴板历史。Token copied. Check clipboard history.';
        field('Notice').hidden = false;
      }
    } catch {
      field('Start').disabled = false;
      field('ShareTools').disabled = field('Roots').checked;
      field('Notice').textContent = action === 'sharetools'
        ? '未共享。请核对入口和纯工具注册表，最多 12 项。Check entries and tools-only registry (max 12).'
        : '操作失败，请检查目录与 Node.js 24。Check folder access and Node.js 24.';
      field('Notice').hidden = false;
    }
  }
  field('Roots').onchange = () => {
    field('ShareTools').disabled = field('Start').disabled || field('Roots').checked;
  };
  window.bridge.onGateway(render);
  for (const action of ['Start', 'Stop', 'Copy', 'ShareTools']) {
    field(action).onclick = () => control(action.toLowerCase());
  }
  control('state');
})();

(() => {
  const buttons = document.querySelectorAll('.peer-health button');
  const approve = document.getElementById('gatewayApprove');
  const output = document.getElementById('gatewayPeers');
  const labels = {
    unset: '请先选择并批准注册表 / Select and approve a registry first',
    cancelled: '已取消，原授权未变 / Cancelled, grant unchanged',
    stale: '审核内容已变或已过期，请重新查看 / Review again before approving',
    revoked: '本次运行已撤销授权 / Revoked for this session',
    approved: '本次运行已批准，可手动检查 / Approved for this session. Check manually.',
    entry: '入口文件不可读或哈希不符 / Entry unavailable or hash mismatch',
    malformed: '注册表格式、大小或权限配置无效 / Invalid registry format, size or grants',
    unreadable: '无法读取注册表 / Cannot read registry',
    busy: '操作进行中 / Busy',
    invalid: '注册表或入口校验失败，请核对授权 / Check registry and entry approvals',
    failed: '检查失败，请检查 Node.js 24 / Check Node.js 24',
    ready: '可用 / Ready',
    offline: '连接失败 / Unavailable',
    timeout: '超时 / Timed out',
    missing: '部分授权能力缺失 / Missing capabilities',
    roots: '已跳过，需要客户端目录授权 / Client Roots required'
  };
  function line(text) {
    const row = document.createElement('div');
    row.textContent = text;
    output.append(row);
  }
  function showReview(result) {
    line(result.current ? '已批准 / Approved' : result.changed
      ? '注册表已变，需重新批准 / Registry changed, review required'
      : '候选配置，尚未批准 / Pending review');
    line('SHA-256 ' + result.digest);
    for (const peer of result.peers) {
      line(peer.name + ' · ' + peer.argumentCount + ' 个参数 / arguments');
      line('入口 / Entry SHA-256 ' + peer.sha256);
      if (peer.tools.length) line('工具 / Tools · ' + peer.tools.join(', '));
      for (const item of peer.catalog) {
        line(item.kind + ' · ' + item.alias + (item.subscribe ? ' · 订阅 / Subscribe' : ''));
      }
      if (peer.mount) line('Roots · ' + peer.mount);
      if (peer.sampling) line('模型请求 / Sampling');
      if (peer.form) line('表单 / Elicitation');
    }
    line('参数和目标已隐藏，请另行核对原文件。Arguments and targets hidden. Review the original file.');
    approve.hidden = result.current;
  }
  for (const button of buttons) button.onclick = async () => {
    buttons.forEach(item => { item.disabled = true; });
    approve.hidden = true;
    output.textContent = '处理中 / Working…';
    try {
      const action = button.id.slice('gateway'.length).toLowerCase();
      const result = await window.bridge.gateway(action);
      if (result.status === 'review') {
        output.replaceChildren();
        showReview(result);
        return;
      }
      if (result.status !== 'checked') {
        output.textContent = labels[result.status] || labels.failed;
        return;
      }
      output.textContent = '最近检查 / Last checked ' + new Date().toLocaleTimeString();
      for (const peer of result.peers) {
        const row = document.createElement('div');
        row.dataset.health = peer.status;
        row.textContent = peer.name + ' · ' + labels[peer.status];
        output.append(row);
      }
    } catch {
      output.textContent = labels.failed;
    } finally {
      buttons.forEach(item => { item.disabled = false; });
    }
  };
})();

(() => {
  const field = name => document.getElementById('web' + name);
  const labels = {
    registered: '注册配置匹配。请在扩展中检测连接。 / Registration matches. Test in the extension.',
    unverified: '未注册或配置不匹配。请检查或重新注册。 / Missing or mismatched. Review registration.',
    opened: '已打开扩展目录 / Extension folder opened',
    cancelled: '已取消 / Cancelled',
    missing: '缺少扩展文件，请重新安装。 / Missing files. Reinstall.',
    unsupported: '仅支持 Windows 和 Linux / Windows and Linux only',
    failed: '检查 Node.js 24、文件和注册权限。 / Check Node.js 24, files and permissions.'
  };
  const controls = field('Setup').querySelectorAll('button, select');
  field('Browser').onchange = () => {
    field('Address').textContent = field('Browser').value + '://extensions';
    field('Status').textContent = field('Path').textContent = '';
  };
  for (const name of ['Check', 'Register', 'Open']) {
    field(name).onclick = async () => {
      controls.forEach(el => el.disabled = true);
      field('Status').textContent = '处理中 / Working…';
      if (name !== 'Open') field('Path').textContent = '';
      try {
        const result = await window.bridge.webSetup(name.toLowerCase(), field('Browser').value);
        field('Status').textContent = labels[result.status] || labels.failed;
        if (result.id) field('Path').textContent = 'ID · ' + result.id + '  |  ' + result.extension;
      } catch { field('Status').textContent = labels.failed; }
      finally { controls.forEach(el => el.disabled = false); }
    };
  }
})();
