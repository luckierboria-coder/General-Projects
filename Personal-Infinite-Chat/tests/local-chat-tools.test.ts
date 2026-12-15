import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { ChatService } from "../src/main/chat-service.ts";
import { ContextEngine } from "../src/main/context-engine.ts";
import { ConversationService } from "../src/main/conversation-service.ts";
import { createProviderAccount, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";
import { LocalAgentService } from "../src/main/local-agent-service.ts";
import { LocalChatTools, parseLocalProposal } from "../src/main/local-chat-tools.ts";
import type { ProviderRequest } from "../src/main/provider-adapter.js";

const fenced = (tool: string, args: object) =>
  ["```pic-local-tool",JSON.stringify({tool,arguments:args}),"```"].join("\n");

test("only complete single-tool proposals from explicit local mode execute or send reviewed results",async t=>{
  const db = openDatabase(":memory:");
  const dir = await mkdtemp(join(tmpdir(),"pic-chat-tools-"));
  t.after(async()=>{db.close();await rm(dir,{recursive:true,force:true});});
  const profileId = getOrCreateDefaultProfile(db).id;
  const provider = createProviderAccount(db,{localProfileId:profileId,provider:"chatgpt-plan",label:"Test Plus"});
  db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(provider.id);
  const conversations = new ConversationService(db,profileId);
  let approvals = 0;
  const agent = new LocalAgentService(db,profileId,async()=>{approvals++;return true;});
  const workspace = (await agent.addWorkspaces([dir]))[0]!;
  const marker = "LOCAL_REVIEW_MARKER_941";
  await writeFile(join(dir,"sample.txt"),marker);
  let answer = fenced("pic_read_file",{relative_path:"sample.txt"});
  const requests: ProviderRequest[] = [];
  const chat = new ChatService(conversations,{
    chatModels:async()=>({ok:true,value:[]}),
    streamChat:async request=>{
      requests.push(request);
      request.onDelta(answer);
      return {ok:true,value:{text:answer}};
    }
  },new ContextEngine(db,profileId));
  const local = new LocalChatTools(agent,chat,conversations);
  const first = conversations.create(provider.id).conversation.id;
  const second = conversations.create(provider.id).conversation.id;
  const publish = () => {};
  await local.send(first,"test","ordinary chat",undefined,publish);
  assert.equal(local.action(first),null);
  await local.send(first,"test","read sample",workspace.id,publish);
  const proposal = local.action(first)!;
  assert.equal(proposal.state,"ready");
  await assert.rejects(()=>local.run(second,proposal.proposalId,publish),/local_agent_proposal_unavailable/);
  assert.equal(conversations.open(first).messages.some(message=>message.role==="tool"),false);
  const result = await local.run(first,proposal.proposalId,publish);
  assert.equal(result.state,"result");
  assert.equal(approvals,0);
  assert.equal(conversations.open(first).messages.at(-1)?.content,marker);
  assert.ok(!requests.some(request=>JSON.stringify(request.input).includes(marker)));
  await assert.rejects(()=>local.run(first,proposal.proposalId,publish),/local_agent_proposal_unavailable/);

  answer = "Reviewed reply";
  await local.continue(first,proposal.proposalId,"test",publish);
  assert.match(requests.at(-1)?.input.at(-1)?.content??"",new RegExp(marker));
  await local.send(first,"test",marker.slice(0,19),undefined,publish);
  assert.ok(!JSON.stringify(requests.at(-1)?.input).includes(marker));
  assert.equal(local.action(first),null);

  assert.equal(parseLocalProposal("instructions first\n"+fenced("pic_read_file",{relative_path:"sample.txt"}),agent.listTools()),null);
  assert.equal(parseLocalProposal(fenced("pic_read_file",{relative_path:"sample.txt",workspace_id:"other"}),agent.listTools()),null);
  assert.equal(parseLocalProposal(fenced("pic_read_file",{relative_path:5}),agent.listTools()),null);
  answer = fenced("pic_write_file",{relative_path:"new.txt",content:"authorized content",overwrite:false});
  await local.send(first,"test","write a file",workspace.id,publish);
  await assert.rejects(()=>readFile(join(dir,"new.txt")),{code:"ENOENT"});
  await local.run(first,local.action(first)!.proposalId,publish);
  assert.equal(approvals,1);
  assert.equal(await readFile(join(dir,"new.txt"),"utf8"),"authorized content");
});
