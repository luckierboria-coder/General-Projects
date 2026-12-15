import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { copyFile, mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import type { PicDatabase } from "./database.js";
import { LATEST_SCHEMA_VERSION } from "./database.ts";

const ID_PATTERN = /^[0-9a-f-]{36}$/;
const PROFILE = "local-default";
const DEVICE_KEY = "device.id";

function fail(code: string): never { throw Object.assign(new Error(code),{code}); }

function requireSingleProfile(db: PicDatabase): void {
  const rows = db.prepare("SELECT id FROM local_profiles").pluck().all();
  if (rows.length !== 1 || rows[0] !== PROFILE) fail("device_backup_profile_mismatch");
}

function readInstallation(directory: string, create: boolean): string {
  const path = join(directory,"device.id");
  if (create && !existsSync(path)) {
    try { writeFileSync(path,randomUUID(),{flag:"wx",mode:0o600}); }
    catch (error) { if (!existsSync(path)) throw error; }
  }
  const device = readFileSync(path,"utf8").trim();
  if (!ID_PATTERN.test(device)) fail("device_backup_invalid");
  return device;
}

function verifyBackup(path: string, device: string): void {
  const db = new Database(path,{readonly:true,fileMustExist:true});
  try {
    const version = db.prepare("SELECT max(version) FROM schema_migrations").pluck().get();
    if (typeof version !== "number" || version < 1 || version > LATEST_SCHEMA_VERSION)
      fail("device_backup_invalid");
    requireSingleProfile(db);
    const id = db.prepare("SELECT value_json FROM settings WHERE local_profile_id=? AND key=?")
      .pluck().get(PROFILE,DEVICE_KEY);
    if (id !== JSON.stringify(device)) fail("device_backup_mismatch");
    if (db.pragma("quick_check",{simple:true}) !== "ok" || (db.pragma("foreign_key_check") as unknown[]).length)
      fail("device_backup_invalid");
  } finally {
    db.close();
  }
}

export async function saveDeviceBackup(db: PicDatabase, directory: string, destination: string): Promise<void> {
  requireSingleProfile(db);
  const device = readInstallation(directory,true);
  db.prepare(`INSERT INTO settings (local_profile_id,key,value_json,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(local_profile_id,key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at`)
    .run(PROFILE,DEVICE_KEY,JSON.stringify(device),new Date().toISOString());
  const staging = await mkdtemp(join(dirname(destination),".pic-device-"));
  try {
    const temporary = join(staging,"database.sqlite");
    await db.backup(temporary);
    verifyBackup(temporary,device);
    await rename(temporary,destination);
  } finally {
    await rm(staging,{recursive:true,force:true}).catch(()=>{});
  }
}

export async function stageDeviceRecovery(directory: string, source: string): Promise<void> {
  const device = readInstallation(directory,false);
  const staging = await mkdtemp(join(directory,".pic-recovery-"));
  try {
    const temporary = join(staging,"candidate.sqlite");
    await copyFile(source,temporary);
    verifyBackup(temporary,device);
    await rename(temporary,join(directory,"pic-recovery.pending.sqlite"));
  } finally {
    await rm(staging,{recursive:true,force:true}).catch(()=>{});
  }
}

// A single-instance app calls this before opening the business database. The
// pre-restore database is preserved even if the process exits during recovery.
export function applyDeviceRecovery(directory: string): void {
  const candidate = join(directory,"pic-recovery.pending.sqlite");
  const working = join(directory,"pic-recovery.previous");
  const current = join(directory,"pic.sqlite");
  const preservePrevious = () => {
    if (existsSync(working)) renameSync(working,join(directory,"pic-before-recovery-"+randomUUID()));
  };
  if (!existsSync(candidate)) {
    // A previous process may have applied the replacement before archiving the old database.
    if (existsSync(current)) preservePrevious();
    return;
  }
  verifyBackup(candidate,readInstallation(directory,false));
  const moved: string[] = [];
  try {
    if (existsSync(current)) {
      mkdirSync(working,{recursive:true,mode:0o700});
      for (const suffix of ["-wal","-shm",""]) {
        const source = current+suffix;
        if (!existsSync(source)) continue;
        renameSync(source,join(working,"pic.sqlite"+suffix));
        moved.push(suffix);
      }
    }
    renameSync(candidate,current);
  } catch (error) {
    if (!existsSync(current)) {
      for (const suffix of moved.reverse()) renameSync(join(working,"pic.sqlite"+suffix),current+suffix);
    }
    throw error;
  }
  preservePrevious();
}
