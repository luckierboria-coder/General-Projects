(() => {
  const field = name => document.getElementById('gateway' + name);
  const labels = {
    stopped: '已停止 / Stopped', starting: '启动中 / Starting',
    running: '运行中 / Running', stopping: '停止中 / Stopping'
  };
  function render({ status, root, url, terminal, browse, checkJS, roots }) {
    field('Status').dataset.state = status;
    field('Status').textContent = labels[status];
    field('Details').hidden = field('Copy').hidden = status !== 'running';
    field('Root').textContent = root || '';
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
    field('Start').disabled = true;
    try {
      render(await window.bridge.gateway(action, field('Terminal').checked, field('Browse').checked, field('CheckJS').checked, field('Roots').checked));
      if (action === 'copy') {
        field('Notice').textContent = '令牌已复制，请留意剪贴板历史。Token copied. Check clipboard history.';
        field('Notice').hidden = false;
      }
    } catch {
      field('Start').disabled = false;
      field('Notice').textContent = '操作失败，请检查目录与 Node.js 24。Check folder access and Node.js 24.';
      field('Notice').hidden = false;
    }
  }
  window.bridge.onGateway(render);
  for (const action of ['Start', 'Stop', 'Copy']) {
    field(action).onclick = () => control(action.toLowerCase());
  }
  control('state');
})();

(() => {
  const button = document.getElementById('gatewayHealth');
  const output = document.getElementById('gatewayPeers');
  const labels = {
    unset: '请先配置注册表路径和批准哈希 / Set UAMB_REGISTRY_PATH and UAMB_REGISTRY_SHA256',
    invalid: '注册表或入口校验失败，请核对授权 / Check registry and entry approvals',
    failed: '检查失败，请检查 Node.js 24 / Check Node.js 24',
    ready: '可用 / Ready',
    offline: '连接失败 / Unavailable',
    timeout: '超时 / Timed out',
    missing: '部分授权能力缺失 / Missing capabilities',
    roots: '已跳过，需要客户端目录授权 / Client Roots required'
  };
  button.onclick = async () => {
    button.disabled = true;
    output.textContent = '检查中 / Checking…';
    try {
      const result = await window.bridge.gateway('health');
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
      button.disabled = false;
    }
  };
})();
