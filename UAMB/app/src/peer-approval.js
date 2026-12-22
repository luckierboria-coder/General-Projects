// Main process owns both the pending snapshot and the active, session-only grant.
function peerApproval({ file, pin, run, choose, confirm }) {
  let snapshot;
  let busy = false;
  async function control(action) {
    if (action === 'revoke') {
      snapshot = undefined;
      pin = undefined;
      return { status: 'revoked' };
    }
    if (action === 'health') {
      snapshot = undefined;
      if (!file || !pin) return { status: 'unset' };
      return run('health', file, pin);
    }
    if (action === 'approve') {
      const pending = snapshot;
      snapshot = undefined;
      if (!pending) return { status: 'stale' };
      if (!await confirm(pending.file, pending.digest)) return { status: 'cancelled' };
      const next = await run('review', pending.file);
      if (next.status !== 'review') return next;
      if (next.digest !== pending.digest) return { status: 'stale' };
      file = pending.file;
      pin = pending.digest;
      return { status: 'approved' };
    }
    snapshot = undefined;
    const candidate = action === 'choose' ? await choose() : file;
    if (!candidate) return { status: action === 'choose' ? 'cancelled' : 'unset' };
    const result = await run('review', candidate);
    if (result.status !== 'review') return result;
    const current = file === candidate && pin === result.digest;
    if (!current) snapshot = { file: candidate, digest: result.digest };
    return { ...result, current, changed: !!pin && file === candidate && !current };
  }
  return async action => {
    if (busy) return { status: 'busy' };
    busy = true;
    try { return await control(action); }
    finally { busy = false; }
  };
}
module.exports = { peerApproval };
