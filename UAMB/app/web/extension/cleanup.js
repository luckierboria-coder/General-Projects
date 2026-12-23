importScripts("sites.js","automatic.js");
// Browser tab IDs are scoped to this browser session. Never retain a closed tab's state.
function forget(tabId) {
  const key = 'turn:' + tabId;
  return navigator.locks.request(key, () => chrome.storage.session.remove(key));
}
chrome.tabs.onRemoved.addListener(forget);
chrome.tabs.onReplaced.addListener((_added, removed) => forget(removed));
