import assert from 'node:assert/strict';
import {puppeteer} from '../node_modules/chrome-devtools-mcp/build/src/third_party/index.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
let browser,client;
const env={...process.env};delete env.AP_COMPANION_CONTROL_DIR;
try{
 browser=await puppeteer.launch({headless:true,executablePath:(process.env.CHROME_PATH||process.env.HOME+'/.local/bin/google-chrome'),args:['--no-first-run','--disable-background-networking']});
 const personal=(await browser.pages())[0];await personal.goto('data:text/html,<title>Legacy</title><button onclick="document.body.dataset.ok=1">Click</button>');
 client=new Client({name:'legacy-regression',version:'1.0.0'});
 const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('../node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js',import.meta.url)),'--wsEndpoint',browser.wsEndpoint(),'--no-usage-statistics','--experimentalVision'],env,stderr:'pipe'}); transport.stderr?.on('data',d=>process.stderr.write(d)); await client.connect(transport);
 const call=(name,args={})=>client.callTool({name,arguments:args});
 const list=await call('list_pages');const text=list.content.map(c=>c.text||'').join('\n');
 const id=Number(text.match(/^\s*(\d+)\s*:.*Legacy/m)?.[1]);assert.ok(id,text);
 assert.ok(!(await call('take_snapshot',{pageId:id})).isError,'existing tab remains accessible in legacy mode');
 assert.ok(!(await call('click_at',{pageId:id,x:25,y:18})).isError,'legacy click works');
 assert.equal(await personal.evaluate(()=>document.body.dataset.ok),'1');
 assert.equal(await personal.evaluate(()=>!!document.getElementById('advertpreneur-agent-cursor-v1')),false);
 assert.ok(!(await call('new_page',{url:'data:text/html,<title>Legacy New</title>',background:false})).isError,'foreground creation remains allowed');
 console.log('PASS legacy runtime: existing-tab inspection, click, foreground new page, no overlay');
}finally{await client?.close().catch(()=>{});await browser?.close().catch(()=>{});}
