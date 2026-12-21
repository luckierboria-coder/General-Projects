const test=require('node:test');
const assert=require('node:assert/strict');
const {compareVersions}=require('../src/updater');
test('stable version supersedes RC and numeric RC ordering is correct',()=>{
 assert.equal(compareVersions('0.2.19','0.2.19-rc.1'),1);
 assert.equal(compareVersions('0.2.18-rc.1','0.2.19'),-1);
 assert.equal(compareVersions('0.2.19-rc.10','0.2.19-rc.2'),1);
 assert.equal(compareVersions('v0.2.19','0.2.19'),0);
 assert.equal(compareVersions('0.2.19-rc.1','0.2.19'),-1);
});

test('public stable redirect discovers both installers without REST API calls',async()=>{
 const {checkForUpdate}=require('../src/updater');
 for(const [platform,suffix] of [['linux','linux-amd64.deb'],['win32','win-x64.exe']]){
  const calls=[];
  const r=await checkForUpdate('0.2.18-rc.1',platform,'x64',{
   discover:async()=>'/haseebgb92/ChatGPT-MCp/releases/tag/v0.2.19',
   readChecksum:async url=>{calls.push(url);return Buffer.from('a'.repeat(64)+'  installer');}
  });
  assert.equal(r.available,true);assert.equal(r.latestVersion,'0.2.19');
  assert.equal(r.asset.name,'MCP-Bridge-0.2.19-'+suffix);
  assert.deepEqual(calls,[r.asset.url+'.sha256']);
 }
});
test('reject foreign redirects, malformed stable tags and missing checksum',async()=>{
 const {checkForUpdate}=require('../src/updater');
 for(const location of ['https://example.org/haseebgb92/ChatGPT-MCp/releases/tag/v0.2.19','/haseebgb92/ChatGPT-MCp/releases/tag/v0.2.19-rc.1']){
  await assert.rejects(checkForUpdate('0.2.18','linux','x64',{discover:async()=>location}));
 }
 await assert.rejects(checkForUpdate('0.2.18','linux','x64',{discover:async()=>'/haseebgb92/ChatGPT-MCp/releases/tag/v0.2.19',readChecksum:async()=>Buffer.from('bad')}),/checksum/);
});
