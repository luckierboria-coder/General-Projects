// Shared by the popup and native host. Web content cannot choose an endpoint.
export function validate(request) {
  if (!request || Object.keys(request).sort().join(',') !== 'arguments,tool' ||
      typeof request.tool !== 'string' || !request.arguments ||
      typeof request.arguments !== 'object' || Array.isArray(request.arguments) ||
      JSON.stringify(request).length > 4096) throw Error('Invalid request');
  if (request.tool === 'local_terminal' &&
      JSON.stringify(request.arguments) === '{"command":"node_version"}') return 'diagnostic';
  if (!/^ext_[a-z][a-z0-9]{0,19}__[a-zA-Z0-9_.-]{1,80}$/.test(request.tool)) throw Error('Not shared');
  return 'shared';
}

export function connection(url, token) {
  const match = typeof url === 'string' && /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/mcp$/.exec(url);
  if (!match || Number(match[1]) > 65535 || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw Error('Invalid local connection');
  }
}
