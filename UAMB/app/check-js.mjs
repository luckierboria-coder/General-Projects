import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { z } from 'zod';
import { relativeTarget } from './discovery.mjs';

const maxBytes = 512000;

function check(source, mode, cwd, signal) {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, ['--check', '--input-type=' + mode], {
      cwd, signal, timeout: 5000, windowsHide: true, env: {}, shell: false, maxBuffer: 65536
    }, (error, _, stderr) => {
      if (!error) return resolve({ valid: true, mode });
      // Never relay raw parser errors: they can include source lines and paths.
      if (error.code !== 1 || !stderr.includes('SyntaxError:')) return reject(error);
      const line = /^\[stdin\]:(\d+)/m.exec(stderr)?.[1];
      resolve({ valid: false, mode, ...(line && { line: Number(line) }) });
    });
    child.stdin.on('error', reject);
    child.stdin.end(source);
  });
}

export function registerCheck(server, root, temp, denied) {
  server.registerTool('local_check_js', {
    namespace: 'local',
    description: '仅检查 JS 语法 / Parse JS without running it. .js defaults to module, .cjs to commonjs.',
    inputSchema: z.strictObject({
      path: z.string().min(1).max(4096),
      mode: z.enum(['module', 'commonjs']).optional()
    })
  }, async ({ path: name, mode }, { signal }) => {
    try {
      const relative = await relativeTarget(root, name);
      const ext = path.extname(relative).toLowerCase();
      if (!['.js', '.mjs', '.cjs'].includes(ext)) return denied();
      const file = path.join(root, relative);
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > maxBytes) return denied();
      const source = await fs.readFile(file, { signal });
      if (source.length > maxBytes || source.includes(0)) return denied();
      const result = await check(source, mode ?? (ext === '.cjs' ? 'commonjs' : 'module'), temp, signal);
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch { return denied(); }
  });
}
