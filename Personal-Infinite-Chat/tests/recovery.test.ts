import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { ConversationService } from "../src/main/conversation-service.ts";
import { createProviderAccount, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";
import { prepareDeviceDirectory } from "../src/main/device-storage.ts";
import { applyDeviceRecovery, saveDeviceBackup, stageDeviceRecovery } from "../src/main/device-recovery.ts";

test("a same-device SQLite snapshot restores versions and preserves credentials and the pre-restore database", async t => {
  const folder = await mkdtemp(join(tmpdir(),"pic-device-recovery-"));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const device = join(folder,"device");
  const other = join(folder,"other");
  await mkdir(device);
  await mkdir(other);
  await writeFile(join(device,"api-keys.enc"),"opaque sample credentials");
  const filename = join(device,"pic.sqlite");
  const snapshot = join(folder,"snapshot.sqlite");
  const db = openDatabase(filename);
  const profileId = getOrCreateDefaultProfile(db).id;
  const account = createProviderAccount(db,{localProfileId:profileId,provider:"chatgpt-plan",label:"Account"});
  db.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(account.id);
  const conversations = new ConversationService(db,profileId);
  const chat = conversations.create(account.id).conversation.id;
  for (let index=0;index<225;index++) conversations.append(chat,"user","saved "+index);
  assert.equal(conversations.page(chat).messages[0]?.sequence,126);
  assert.equal(conversations.page(chat,126).messages[0]?.sequence,26);
  assert.equal(conversations.page(chat,26).hasOlder,false);
  await saveDeviceBackup(db,device,snapshot);
  conversations.append(chat,"user","new after backup");
  db.close();

  const otherDb = openDatabase(join(other,"pic.sqlite"));
  try {
    getOrCreateDefaultProfile(otherDb);
    await saveDeviceBackup(otherDb,other,join(folder,"other.sqlite"));
  } finally { otherDb.close(); }
  await assert.rejects(()=>stageDeviceRecovery(other,snapshot),/device_backup_mismatch/);
  await stageDeviceRecovery(device,snapshot);
  applyDeviceRecovery(device);
  const restored = openDatabase(filename);
  const preservedDir = (await readdir(device)).find(path=>path.startsWith("pic-before-recovery-"));
  assert.ok(preservedDir);
  const preserved = openDatabase(join(device,preservedDir,"pic.sqlite"));
  try {
    assert.equal(new ConversationService(restored,profileId).summary(chat).messageCount,225);
    assert.equal(new ConversationService(preserved,profileId).summary(chat).messageCount,226);
    assert.equal(await readFile(join(device,"api-keys.enc"),"utf8"),"opaque sample credentials");
  } finally { restored.close(); preserved.close(); }
});

test("independent Windows setup leaves legacy data alone unless the local user chooses migration", async t => {
  const folder = await mkdtemp(join(tmpdir(),"pic-storage-migration-"));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const legacy = join(folder,"legacy");
  const separate = join(folder,"local-a","device-data");
  const migrated = join(folder,"local-b","device-data");
  const old = openDatabase(join(legacy,"pic.sqlite"));
  const profile = getOrCreateDefaultProfile(old);
  const account = createProviderAccount(old,{localProfileId:profile.id,provider:"chatgpt-plan",label:"Local account"});
  old.prepare("UPDATE provider_accounts SET status='connected' WHERE id=?").run(account.id);
  const chat = new ConversationService(old,profile.id).create(account.id).conversation.id;
  new ConversationService(old,profile.id).append(chat,"user","Legacy text");
  try {
    await writeFile(join(legacy,"api-keys.enc"),"opaque key vault");
    await prepareDeviceDirectory(separate,legacy,async()=>false);
    await assert.rejects(()=>readFile(join(separate,"pic.sqlite")),{code:"ENOENT"});
    await prepareDeviceDirectory(migrated,legacy,async()=>true);
    const snapshot = openDatabase(join(migrated,"pic.sqlite"));
    try {
      assert.equal(new ConversationService(snapshot,profile.id).open(chat).messages[0]?.content,"Legacy text");
      await assert.rejects(()=>readFile(join(migrated,"api-keys.enc")),{code:"ENOENT"});
      assert.equal(await readFile(join(legacy,"api-keys.enc"),"utf8"),"opaque key vault");
    } finally { snapshot.close(); }
    await prepareDeviceDirectory(separate,legacy,async()=>{assert.fail("Existing client must not prompt again");});
  } finally { old.close(); }
});
