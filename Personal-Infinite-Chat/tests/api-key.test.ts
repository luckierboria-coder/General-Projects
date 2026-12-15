import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ApiKeyVault } from "../src/main/api-key-vault.ts";
import { ApiKeyService } from "../src/main/api-key-service.ts";
import { openDatabase, getOrCreateDefaultProfile } from "../src/main/database.ts";
import type { CredentialEncryption } from "@siwc/local";

function fakeEncryption(): CredentialEncryption {
  return {
    id:"test.xor.v1",isAvailable:()=>true,
    encrypt:(value:string)=>Buffer.from([...Buffer.from(value)].map(x=>x^0x5a)),
    decrypt:(value:Uint8Array)=>Buffer.from([...value].map(x=>x^0x5a)).toString("utf8")
  };
}
const keyA="sk-proj-"+ "A".repeat(40);
const keyB="sk-proj-"+ "B".repeat(40);

test("vault encrypts at rest, returns metadata only, and removes keys",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"pic-vault-test-"));
  try {
    const filename=join(folder,"keys.enc");
    const vault=new ApiKeyVault(filename,fakeEncryption());
    const item=await vault.add("Work",keyA);
    const raw=await readFile(filename,"utf8");
    assert.equal(raw.includes(keyA),false);
    assert.deepEqual(await vault.list(),[item]);
    assert.equal(await vault.get(item.id),keyA);
    await vault.remove(item.id);
    assert.deepEqual(await vault.list(),[]);
    assert.equal(JSON.stringify(item).includes(keyA),false);
  } finally { await rm(folder,{recursive:true,force:true}); }
});

test("vault rejects malformed keys, duplicate keys and damaged ciphertext",async()=>{
  const folder=await mkdtemp(join(tmpdir(),"pic-vault-test-"));
  try {
    const filename=join(folder,"keys.enc");
    const vault=new ApiKeyVault(filename,fakeEncryption());
    await assert.rejects(()=>vault.add(" ","bad"),/invalid_api_key_label/);
    await assert.rejects(()=>vault.add("Work","short"),/invalid_api_key_format/);
    const item=await vault.add("Work",keyA);
    await assert.rejects(()=>vault.add("Duplicate",keyA),/api_key_duplicate/);
    await writeFile(filename,JSON.stringify({version:1,provider:"test.xor.v1",ciphertext:"!!!!"}));
    await assert.rejects(()=>vault.list(),/api_key_vault_unreadable/);
    assert.ok(item.id);
  } finally { await rm(folder,{recursive:true,force:true}); }
});

function serviceFixture() {
  const db=openDatabase(":memory:");
  const profile=getOrCreateDefaultProfile(db);
  const folderPromise=mkdtemp(join(tmpdir(),"pic-api-service-"));
  let requests=0;
  const makeClient=(key:string)=>({
    models:{list:async({signal}:{signal?:AbortSignal}={})=>{
      if(signal?.aborted)throw Object.assign(new Error("cancelled"),{name:"AbortError"});
      if(key.startsWith("sk-invalid-"))throw Object.assign(new Error("unauthorized"),{status:401});
      return {data:[{id:"gpt-test"},{id:"text-embedding-test"}]};
    }},
    responses:{create:async(_body:unknown,{signal}:{signal?:AbortSignal}={})=>{
      requests++;
      return (async function*(){
        yield {type:"response.output_text.delta",delta:"PIC "};
        if(signal?.aborted)throw Object.assign(new Error("cancelled"),{name:"AbortError"});
        yield {type:"response.output_text.delta",delta:"OK"};
        yield {type:"response.completed"};
      })();
    }}
  });
  return {db,profile,folderPromise,makeClient,requests:()=>requests};
}

test("API key service verifies before saving and writes metadata without the secret",async()=>{
  const f=serviceFixture();
  const folder=await f.folderPromise;
  try {
    const vault=new ApiKeyVault(join(folder,"keys.enc"),fakeEncryption());
    const service=new ApiKeyService(vault,f.db,f.profile.id,f.makeClient as never);
    const added=await service.add("Primary",keyA);
    assert.equal(added.ok,true,JSON.stringify(added));
    if(!added.ok)return;
    const id=added.value.activeId!;
    assert.equal(added.value.accounts[0].lastFour,keyA.slice(-4));
    const row=f.db.prepare("SELECT provider,label,metadata_json FROM provider_accounts WHERE id=?").get(id) as {provider:string;label:string;metadata_json:string};
    assert.equal(row.provider,"openai-api");
    assert.equal(JSON.stringify(row).includes(keyA),false);
    assert.equal(await vault.get(id),keyA);
    const models=await service.models();
    assert.equal(models.ok,true);
    const response=await service.testResponse(id,"gpt-test",()=>{});
    assert.deepEqual(response,{ok:true,value:{text:"PIC OK"}});
    assert.equal(f.requests(),1);
    await service.remove(id);
    assert.equal((await service.list()).ok,true);
    assert.deepEqual(f.db.prepare("SELECT status FROM provider_accounts WHERE id=?").get(id),{status:"disconnected"});
  } finally { f.db.close(); await rm(folder,{recursive:true,force:true}); }
});

test("invalid API key is not persisted and switching invalidates model catalog",async()=>{
  const f=serviceFixture();
  const folder=await f.folderPromise;
  try {
    const vault=new ApiKeyVault(join(folder,"keys.enc"),fakeEncryption());
    const invalidService=new ApiKeyService(vault,f.db,f.profile.id,(()=>({models:{list:async()=>{throw Object.assign(new Error("unauthorized"),{status:401});}},responses:{create:async()=>{throw new Error("must not run");}}})) as never);
    assert.deepEqual(await invalidService.add("Bad","sk-invalid-"+"Z".repeat(40)),{ok:false,code:"invalid_api_key"});
    assert.deepEqual(await vault.list(),[]);
    const service=new ApiKeyService(vault,f.db,f.profile.id,f.makeClient as never);
    const a=await service.add("A",keyA);const b=await service.add("B",keyB);
    assert.equal(a.ok,true);assert.equal(b.ok,true);
    if(!a.ok||!b.ok)return;
    const idA=a.value.activeId!;const idB=b.value.activeId!;
    await service.models();
    await service.select(idA);
    assert.deepEqual(await service.testResponse(idA,"gpt-test",()=>{}),{ok:false,code:"api_model_not_available"});
    await service.select(idB);
    assert.deepEqual(await service.testResponse(idA,"gpt-test",()=>{}),{ok:false,code:"api_key_not_found"});
  } finally { f.db.close(); await rm(folder,{recursive:true,force:true}); }
});
