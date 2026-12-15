import { copyFile, lstat, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import Database from "better-sqlite3";

async function regular(path: string): Promise<boolean> {
  try { return (await lstat(path)).isFile(); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function exists(path: string): Promise<boolean> {
  try { await lstat(path); return true; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export async function prepareDeviceDirectory(destination: string, legacy: string | null,
  acceptLegacy: () => Promise<boolean>): Promise<void> {
  if (await exists(destination)) return;
  const migrate = legacy !== null && resolve(legacy)!==resolve(destination) &&
    await regular(join(legacy,"pic.sqlite")) && await acceptLegacy();
  await mkdir(dirname(destination),{recursive:true});
  const staging = await mkdtemp(join(dirname(destination),".pic-device-data-"));
  try {
    if (migrate && legacy !== null) {
      const source = new Database(join(legacy,"pic.sqlite"),{readonly:true,fileMustExist:true});
      try { await source.backup(join(staging,"pic.sqlite")); }
      finally { source.close(); }
      const vault = join(legacy,"api-keys.enc");
      if (await regular(vault)) await copyFile(vault,join(staging,"api-keys.enc"));
      const siwc = join(legacy,"siwc");
      if (await exists(siwc) && (await lstat(siwc)).isDirectory()) {
        const target = join(staging,"siwc");
        await mkdir(target,{mode:0o700});
        for (const name of ["chatgpt-auth.json","chatgpt-host.json"]) {
          const path = join(siwc,name);
          if (await regular(path)) await copyFile(path,join(target,name));
        }
      }
    }
    await rename(staging,destination);
  } finally { await rm(staging,{recursive:true,force:true}).catch(()=>{}); }
}
