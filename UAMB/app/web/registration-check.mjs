import fs from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

// Inspect only fixed installation files. Never run a command read from a manifest.
export function matches(file, manifest, wrapper, executable = false) {
  try {
    for (const item of [file, manifest.path]) {
      const stat = fs.lstatSync(item);
      if (!stat.isFile() || stat.size > 65536) return false;
    }
    if (executable) fs.accessSync(manifest.path, fs.constants.X_OK);
    return isDeepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), manifest) &&
      fs.readFileSync(manifest.path, 'utf8') === wrapper;
  } catch { return false; }
}
