import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const base=path.resolve(process.argv[2] || path.join(here,'../../node_modules/chrome-devtools-mcp'));
if(JSON.parse(fs.readFileSync(path.join(base,'package.json'),'utf8')).version!=='1.10.1') throw Error('Unsupported upstream version; review patch');
const d=path.join(base,'build/src');
function edit(file, replacements) {
  let code=fs.readFileSync(path.join(d,file),'utf8');
  if(code.includes('/* AP_COMPANION_V1 */')) return;
  for(const [a,b] of replacements) {
    if(code.split(a).length!==2) throw Error('Anchor mismatch: '+file+' '+a);
    code=code.replace(a,b);
  }
  fs.writeFileSync(path.join(d,file),'/* AP_COMPANION_V1 */\n'+code);
}
fs.copyFileSync(path.join(here,'companion.mjs'),path.join(d,'ap-companion.mjs'));
fs.copyFileSync(path.join(here,'owner-control.mjs'),path.join(d,'ap-owner-control.mjs'));
fs.copyFileSync(path.join(here,'control-state.mjs'),path.join(d,'ap-control-state.mjs'));
fs.copyFileSync(path.join(here,'interaction.mjs'),path.join(d,'ap-interaction.mjs'));
fs.copyFileSync(path.join(here,'cursor.mjs'),path.join(d,'ap-cursor.mjs'));
fs.copyFileSync(path.join(here,'cursor-session.mjs'),path.join(d,'ap-cursor-session.mjs'));
fs.copyFileSync(path.join(here,'lanes.mjs'),path.join(d,'ap-lanes.mjs'));
edit('McpContext.js',[
 ["async newPage(background, isolatedContextName) {","async newPage(background, isolatedContextName) {\n        if (enabled) background = true;"],
 ["const mcpPage = await this.#createMcpPage(page);\n        await this.createPagesSnapshot();","const mcpPage = await this.#createMcpPage(page);\n        own(mcpPage);\n        await this.createPagesSnapshot();"]
]);
let f=path.join(d,'McpContext.js'), c=fs.readFileSync(f,'utf8');
const legacyImport="import { own, enabled } from './ap-companion.mjs';\n";
if(c.includes('/* AP_COMPANION_V2 */')) {
 c=c.replaceAll(legacyImport,'');
 fs.writeFileSync(f,c);
} else if(!c.includes(legacyImport)) fs.writeFileSync(f,legacyImport+c);
edit('ToolHandler.js',[
 ["import { McpResponse } from './McpResponse.js';","import { McpResponse } from './McpResponse.js';\nimport { requireOwned, guardGlobal, showCursor, requireRunning, deny } from './ap-companion.mjs';"],
 ["const context = await this.getContext();","requireRunning();\n                const context = await this.getContext();"],
 ["response.setPage(page);","requireOwned(page);\n                        response.setPage(page);"],
 ["await this.tool.handler({\n                            params,\n                            page,","await showCursor(page, this.tool.name, params);\n                        requireOwned(page);\n                        await this.tool.handler({\n                            params,\n                            page,"],
 ["else {\n                        await this.tool.handler({\n                            params,","else {\n                        guardGlobal(this.tool.name, params, context);\n                        await this.tool.handler({\n                            params,"]
 ,["response.setError(err);","if(err?.code==='AP_COMPANION_DENIED') return {isError:true,content:[{type:'text',text:err.message}]};\n                    response.setError(err);"]
]);
// Versioned upgrade from the existing V1 patch; each change is anchor checked.
function upgrade(file,replacements){
 const target=path.join(d,file);let source=fs.readFileSync(target,'utf8');
 if(source.includes('/* AP_COMPANION_V2 */'))return;
 for(const [a,b] of replacements){
  if(source.split(a).length!==2)throw Error('V2 anchor mismatch: '+file+' '+a);
  source=source.replace(a,b);
 }
 fs.writeFileSync(target,'/* AP_COMPANION_V2 */\n'+source);
}
upgrade('McpContext.js',[
 ["import { own, enabled }", "import { own, enabled, preparePage, publishManaged }"],
 ["own(mcpPage);","own(mcpPage);\n        await preparePage(mcpPage);"],
 ["return pages.map(p => p.pptrPage);","publishManaged(this);\n        return pages.map(p => p.pptrPage);"]
]);
upgrade('ToolHandler.js',[
 ["showCursor, requireRunning, deny }","showCursor, requireRunning, deny, preparePage, publishManaged }"],
 ["await showCursor(page, this.tool.name, params);","await preparePage(page);\n                        requireOwned(page);\n                        await showCursor(page, this.tool.name, params);"],
 ["devToolsData = await context.getDevToolsData(page);","publishManaged(context);\n                devToolsData = await context.getDevToolsData(page);"]
]);
// evaluate_script has its own target resolution, so guard the exact target
// inside its handler rather than treating every global tool as safe.
function v3(file,replacements){
 const target=path.join(d,file);let source=fs.readFileSync(target,'utf8');
 if(source.includes('/* AP_COMPANION_V3 */'))return;
 for(const [a,b] of replacements){
  if(source.split(a).length!==2)throw Error('V3 anchor mismatch: '+file+' '+a);
  source=source.replace(a,b);
 }
 fs.writeFileSync(target,'/* AP_COMPANION_V3 */\n'+source);
}
v3('tools/script.js',[
 ["import { ToolCategory } from './categories.js';","import { ToolCategory } from './categories.js';\nimport { enabled, requireOwned, preparePage, deny } from '../ap-companion.mjs';"],
 ["if (cliArgs.categoryExtensions && serviceWorkerId) {","if (enabled && serviceWorkerId) deny('service worker evaluation is unavailable in managed-tab mode.');\n                if (cliArgs.categoryExtensions && serviceWorkerId) {"],
 ["const page = mcpPage.pptrPage;","requireOwned(mcpPage);\n                await preparePage(mcpPage);\n                requireOwned(mcpPage);\n                const page = mcpPage.pptrPage;"],
 ["await performEvaluation(evaluatable, fnString, args, response, {","requireOwned(mcpPage);\n                    await performEvaluation(evaluatable, fnString, args, response, {"]
]);
function v4(file,replacements){
 const target=path.join(d,file);let source=fs.readFileSync(target,'utf8');
 if(source.includes('/* AP_COMPANION_V4 */'))return;
 for(const [a,b] of replacements){if(source.split(a).length!==2)throw Error('V4 anchor mismatch: '+file+' '+a);source=source.replace(a,b);}
 fs.writeFileSync(target,'/* AP_COMPANION_V4 */\n'+source);
}
v4('ToolHandler.js',[
 ["preparePage, publishManaged }","preparePage, publishManaged, finishCursor }"],
 ["}, response, context);\n                    }\n                    else {","}, response, context);\n                        await finishCursor(page,this.tool.name);\n                    }\n                    else {"]
]);
function v5(file,replacements){
 const target=path.join(d,file);let source=fs.readFileSync(target,'utf8');
 if(source.includes('/* AP_COMPANION_V5 */'))return;
 for(const [a,b] of replacements){if(source.split(a).length!==2)throw Error('V5 anchor mismatch: '+file+' '+a);source=source.replace(a,b);}
 fs.writeFileSync(target,'/* AP_COMPANION_V5 */\n'+source);
}
v5('ToolHandler.js',[
 ["import { requireOwned, guardGlobal, showCursor, requireRunning, deny, preparePage, publishManaged, finishCursor } from './ap-companion.mjs';","import { enabled, requireOwned, guardGlobal, showCursor, requireRunning, deny, preparePage, publishManaged, finishCursor } from './ap-companion.mjs';\nimport { acquirePageLane } from './ap-lanes.mjs';"],
 ["await this.toolMutex.acquire()","await acquirePageLane(this.toolMutex,this.tool.name,params,enabled)"]
]);
// Do not collect follow-up snapshots or DevTools data after a manual handoff.
function v6(file,replacements){
 const target=path.join(d,file);let source=fs.readFileSync(target,'utf8');
 if(source.includes('/* AP_COMPANION_V6 */'))return;
 for(const [a,b] of replacements){if(source.split(a).length!==2)throw Error('V6 anchor mismatch: '+file+' '+a);source=source.replace(a,b);}
 fs.writeFileSync(target,'/* AP_COMPANION_V6 */\n'+source);
}
v6('ToolHandler.js',[
 ["await finishCursor(page,this.tool.name);","requireOwned(page);\n                        await finishCursor(page,this.tool.name);"],
 ["devToolsData = await context.getDevToolsData(page);","// In companion mode do not inspect an implicitly selected private or paused page.\n                if(!enabled)devToolsData = await context.getDevToolsData(page);"],
 ["const { content, structuredContent } = await response.handle(context, dataFormat);","if(page)requireOwned(page);\n                const { content, structuredContent } = await response.handle(context, dataFormat);"]
]);
v6('tools/script.js',[
 ["}, { handleDialog: dialogAction ?? 'accept', waitForStableDom });\n                response.attachWaitForResult(result);","}, { handleDialog: dialogAction ?? 'accept', waitForStableDom });\n                requireOwned(mcpPage);\n                response.attachWaitForResult(result);"]
]);
console.log('Companion patch applied to isolated dependency',base);
