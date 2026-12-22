'use strict';

// The native picker and confirmation are independent of health-check grants.
// Keep the dialog short enough to show every grant. Never silently truncate it.
async function selectToolShare({ choose, review, confirm }) {
  const file = await choose();
  if (!file) return;
  const result = await review(file);
  if (result.status !== 'review') throw Error('Invalid registry');
  if (result.peers.some(peer => peer.mount || peer.sampling || peer.form || peer.catalog.length)) {
    throw Error('Expected a tools-only registry');
  }
  const tools = result.peers.flatMap(peer => peer.tools.map(name => '@' + peer.name + '.' + name));
  if (!tools.length || tools.length > 12 || tools.join('\n').length > 600) {
    throw Error('Use a smaller registry');
  }
  if (!await confirm(file, result.digest, tools)) return;
  // The child verifies this exact digest and every entry again before listening.
  return { file, digest: result.digest, tools };
}
module.exports = { selectToolShare };
