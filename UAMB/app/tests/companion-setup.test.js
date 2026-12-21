const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {prepareExtension}=require('../src/companion-setup');
const source=path.resolve(__dirname,'../bundled/browser-companion/extension');
test('prepares a valid stable user folder and preserves paired identity',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ap-setup-test-'));
 try{
  const dest=prepareExtension(source,tmp);
  assert.equal(dest.extensionId,'aolpiadcnagojeonblpmlfkkhbgkpnbk');
  assert.equal(dest.extension,path.join(tmp,'chrome-extension'));
  assert.equal(dest.minimumVersion,'120');
  assert.deepEqual(fs.readFileSync(path.join(dest.extension,'manifest.json')),fs.readFileSync(path.join(source,'manifest.json')));
  fs.writeFileSync(path.join(dest.extension,'unrelated.txt'),'keep');
  assert.equal(prepareExtension(source,tmp).extension,dest.extension);
  assert.equal(fs.readFileSync(path.join(dest.extension,'unrelated.txt'),'utf8'),'keep');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('wrong parent directory or missing manifest reports actionable error before copying',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ap-setup-test-'));
 try{assert.throws(()=>prepareExtension(path.dirname(source),tmp),/manifest.json/);assert.ok(!fs.existsSync(path.join(tmp,'chrome-extension')));}finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('malformed or altered manifest is rejected before preparation',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ap-setup-test-'));
 try{
  const fixture=path.join(tmp,'fixture');fs.cpSync(source,fixture,{recursive:true});
  fs.writeFileSync(path.join(fixture,'manifest.json'),'{');
  assert.throws(()=>prepareExtension(fixture,tmp),/invalid JSON/);
  const m=JSON.parse(fs.readFileSync(path.join(source,'manifest.json'),'utf8'));m.key='aW52YWxpZA==';
  fs.writeFileSync(path.join(fixture,'manifest.json'),JSON.stringify(m));
  assert.throws(()=>prepareExtension(fixture,tmp),/identity/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
