// Prefer scoped composer controls when present. All other hosts use generic
// discovery. Profiles never grant permissions or bypass conversation checks.
const siteProfiles = [
  {hosts:['chatgpt.com','chat.openai.com'],turnRoles:true,editor:'#prompt-textarea',send:'button[data-testid="send-button"],button#composer-submit-button[aria-label*="Send" i],button#composer-submit-button[aria-label*="发送"]',reply:'[data-message-author-role="assistant"]'},
  {hosts:['claude.ai'],editor:'[contenteditable=true].ProseMirror',send:'button[aria-label="Send message"]',reply:'.font-claude-response'},
  {hosts:['gemini.google.com'],editor:'rich-textarea [contenteditable=true]',send:'button.send-button',reply:'model-response'},
  {hosts:['chat.deepseek.com'],editor:'textarea#chat-input',reply:'[data-role="assistant"]'},
  {hosts:['www.doubao.com','doubao.com'],editor:'textarea[data-testid="chat_input_input"]',send:'button[data-testid="chat_input_send_button"]',reply:'[data-testid="assistant-message"]'},
  {hosts:['chat.qwen.ai','www.qianwen.com','www.tongyi.com'],editor:'textarea.message-input-textarea',reply:'.chat-response-message'},
  {hosts:['www.kimi.com','kimi.com','kimi.moonshot.cn'],editor:'.chat-input-editor[contenteditable=true]',reply:'.segment-assistant'},
  {hosts:['grok.com'],editor:'form textarea',reply:'[data-testid="assistant-message"]'}
];
function siteProfile(href) {
  const host=new URL(href).hostname;
  const {editor,send,reply,turnRoles}=siteProfiles.find(p=>p.hosts.includes(host)) || {};
  return {editor,send,reply,turnRoles};
}
