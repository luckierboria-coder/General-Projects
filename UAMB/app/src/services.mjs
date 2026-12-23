import Ajv from 'ajv';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { randomUUID } from 'node:crypto';

export function normalize(name, config) {
  if (!/^[a-zA-Z][\w.-]{0,39}$/.test(name) || !config || typeof config !== 'object')
    throw Error('服务名限英文、数字、点、短横线和下划线');
  const { command, args = [], url, type = url ? 'http' : 'stdio' } = config;
  if (Object.keys(config).some(k => !['command','args','type','url','name'].includes(k)))
    throw Error('仅支持 command、args、type 和 url，令牌请在启动时填写');
  if (['stdio','job'].includes(type) && !url && typeof command === 'string' && command.trim() &&
      Array.isArray(args) && args.every(a => typeof a === 'string') && args.length <= 64 &&
      JSON.stringify([command,args]).length <= 8192 && !/[\r\n\0]/.test(command))
    return { name, type, command, args };
  if (!command && ['http','streamable-http','sse'].includes(type)) {
    const endpoint = new URL(url);
    if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
        !(endpoint.protocol === 'https:' || (endpoint.protocol === 'http:' && endpoint.hostname === '127.0.0.1')))
      throw Error('仅允许 HTTPS 或 127.0.0.1，地址中不可含凭据、查询和片段');
    return { name, type: type === 'sse' ? 'sse' : 'http', url: endpoint.href };
  }
  throw Error('请检查服务类型、启动命令或地址');
}

export class Services {
  peers = new Map();
  constructor(node, notify = () => {}) { this.node = node; this.notify = notify; }
  async start(spec, secret = '', trustedEnv) {
    const config = normalize(spec.name, spec);
    if (config.type==='job') throw Error('固定命令需要工作目录');
    if (this.peers.has(config.name)) throw Error('服务已启动');
    const peer = { config, secret, trustedEnv, status:'连接中', tools:[], generation:randomUUID() };
    this.peers.set(config.name, peer);
    try { await this.connect(peer); }
    catch {
      await this.stop(config.name, peer);
      throw Error('启动失败，请检查命令、认证、协议和服务响应');
    }
  }
  async connect(peer) {
    const {config,secret} = peer;
    const client = new Client({name:'uamb-local', version:'0.8.0'});
    peer.client = client;
    let transport;
    if (config.type === 'stdio') {
      const {command, args} = config;
      transport = new StdioClientTransport({ command: command === 'node' ? this.node : command,
        args, stderr:'ignore', env: peer.trustedEnv ?? (secret ? {MCP_TOKEN:secret} : {}) });
    } else {
      const endpoint = new URL(config.url);
      if (endpoint.hostname !== '127.0.0.1' && !secret) throw Error('需要认证');
      const guarded = (input, init = {}) => {
        if (new URL(input.url || input).origin !== endpoint.origin) throw Error('拒绝跨站');
        const headers = new Headers(init.headers);
        if (secret) headers.set('Authorization','Bearer ' + secret);
        return fetch(input,{...init, headers, redirect:'error'});
      };
      const Transport = config.type === 'http' ? StreamableHTTPClientTransport : SSEClientTransport;
      transport = new Transport(endpoint,{fetch:guarded, reconnectionOptions:{maxRetries:0,initialReconnectionDelay:500,maxReconnectionDelay:500,reconnectionDelayGrowFactor:1}});
    }
    const current = () => this.peers.get(config.name) === peer && client === peer.client;
    client.onclose = () => {
      if (!current()) return;
      peer.status = '已断开';
      this.notify();
      if (peer.retry) return;
      peer.retry = setTimeout(async () => {
        if (!current()) return;
        try { await this.connect(peer); }
        catch { await peer.client.close().catch(()=>{}); peer.status = '重连失败'; }
        finally { this.notify(); }
      }, 1500);
    };
    const timeout = AbortSignal.timeout(15000);
    const abort = () => { void client.close().catch(()=>{}); };
    timeout.addEventListener('abort', abort);
    try {
      await client.connect(transport,{signal:timeout});
      const caps = client.getServerCapabilities() || {};
      const tools = [];
      const draft = new Ajv({strict:false,validateFormats:false});
      const ajv = new Ajv2020({strict:false,validateFormats:false});
      let cursor;
      const pages = new Set();
      if (caps.tools) do {
        if (pages.has(cursor) || pages.size>=32) throw Error('无效分页');
        pages.add(cursor);
        const page = await client.listTools({cursor},{signal:timeout});
        for (const item of page.tools) {
          if (!/^[\w.-]{1,128}$/.test(item.name) || tools.some(t=>t.name === item.name)) continue;
          try {
            const validate = (item.inputSchema.$schema?.includes("2020-12") ? ajv : draft).compile(item.inputSchema);
            if (validate.$async) continue;
            tools.push({name:item.name, schema:item.inputSchema, validate,
              description:String(item.description || '').slice(0,300)});
          } catch { /* Unsupported schemas cannot be granted. */ }
        }
        cursor = page.nextCursor;
        if (tools.length > 1000) throw Error('工具过多');
      } while (cursor);
      // Each resource and prompt is an individual grant. Never accept a URI from a page.
      for (const kind of ['resources','prompts']) {
        if (!caps[kind]) continue;
        const seen = new Set();
        let next;
        do {
          if (seen.has(next) || seen.size>=32) throw Error('无效分页');
          seen.add(next);
          const page = kind === 'resources' ?
            await client.listResources({cursor:next},{signal:timeout}) :
            await client.listPrompts({cursor:next},{signal:timeout});
          for (const item of page[kind]) {
            if (tools.length >= 1000) throw Error('条目过多');
            const resource = kind==='resources';
            const target = resource ? item.uri : item.name;
            if (!target || target.length>2048) continue;
            const names = resource ? [] : item.arguments || [];
            const schema = {type:'object',additionalProperties:false,
              properties:Object.fromEntries(names.map(a=>[a.name,{type:'string'}])),
              required:names.filter(a=>a.required).map(a=>a.name)};
            const label = (resource?'resource':'prompt')+':'+tools.length+'-'+
              String(item.name).replace(/[^\w.-]/g,'_').slice(0,60);
            tools.push({name:label, schema, validate:draft.compile(schema), target,
              description:(resource?'读取资源 ':'获取提示词 ')+String(item.name).slice(0,100),
              async invoke(args,signal) {
                if (resource) {
                  const reply=await client.readResource({uri:target},{signal,timeout:30000});
                  if (reply.contents.some(i=>i.uri!==target || typeof i.text!=='string')) throw Error('非文本或资源不符');
                  return reply.contents.map(i=>i.text);
                }
                const reply=await client.getPrompt({name:target,arguments:args},{signal,timeout:30000});
                return reply.messages.filter(m=>m.content.type==='text').map(m=>({role:m.role,text:m.content.text}));
              }});
          }
          next=page.nextCursor;
        } while(next);
      }
      if (!current() || timeout.aborted) throw Error('连接已取消');
      peer.retry = undefined;
      peer.tools = tools;
      peer.capabilities = Object.keys(caps);
      peer.generation = randomUUID();
      peer.status = '已连接';
      this.notify();
    } finally { timeout.removeEventListener('abort',abort); }
  }
  list() {
    return [...this.peers.values()].map(({config,status,capabilities,tools}) => ({
      name:config.name,status,capabilities,tools:tools.map(t=>t.name)
    }));
  }
  grant(keys) {
    const grants = new Map();
    for (const key of keys) {
      const [name, tool] = key.split('/');
      const peer = this.peers.get(name);
      const entry = peer?.tools.find(t=>t.name === tool);
      if (!entry || peer.status !== '已连接' || key !== name + '/' + tool) throw Error('工具已失效');
      const generation = peer.generation;
      grants.set(key, {target:entry.target,schema:entry.schema, description:entry.description, async call(args,signal) {
        if (peer.generation !== generation || peer.status !== '已连接' || !entry.validate(args))
          throw Error('服务已变化或参数无效');
        if (entry.invoke) return entry.invoke(args,signal);
        const reply = await peer.client.callTool({name:tool,arguments:args},undefined,{signal,timeout:90000});
        const content = reply.content.filter(i=>i.type === 'text').map(i=>i.text).join('\n');
        if (reply.isError || (!content && !reply.structuredContent)) throw Error('工具失败或没有可回传的文本');
        return reply.structuredContent ?? content;
      }});
    }
    return grants;
  }
  async stop(name, expected) {
    const peer = this.peers.get(name);
    if (!peer || (expected && peer !== expected)) return;
    this.peers.delete(name);
    peer.status = '已停止';
    clearTimeout(peer.retry);
    peer.secret = '';
    await peer.client.close().catch(()=>{});
    this.notify();
  }
  async close() { await Promise.all([...this.peers.keys()].map(name=>this.stop(name))); }
}
