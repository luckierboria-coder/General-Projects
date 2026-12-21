import path from 'node:path';
import fs from 'node:fs/promises';
import { z } from 'zod';
import { resolveInside } from './bundled/local-mcp/security.js';

const page = {
  path: z.string().min(1).max(4096).default('.'),
  limit: z.number().int().min(1).max(100).default(50)
};
const tools = {
  list_files: {
    description: '列出目录 / List immediate entries (first 1500). Pass next_offset as offset.',
    inputSchema: z.strictObject({ ...page, offset: z.number().int().min(0).max(1499).default(0) })
  },
  search_files: {
    description: '递归搜索文件名与内容 / Search names and text (first 200 matches). Pass next_offset as offset.',
    inputSchema: z.strictObject({
      ...page, query: z.string().trim().min(1).max(256),
      offset: z.number().int().min(0).max(199).default(0)
    })
  }
};

export async function relativeTarget(base, name) {
  if (path.isAbsolute(name) || /[:\0]/.test(name) || name.split(/[\\/]/).includes('..')) {
    throw Error('Invalid relative path');
  }
  const { root, target } = await resolveInside(base, name);
  if (root !== base) throw Error('Mount changed');
  return path.relative(base, target) || '.';
}

export function registerDiscovery(server, namespace, base, backend, denied) {
  server.registerTool(namespace + '_file_info', {
    namespace,
    description: '查看文件或目录详情 / Return type, relative path, size and modification time',
    inputSchema: z.strictObject({ path: z.string().min(1).max(4096) })
  }, async ({ path: name }, { signal, onprogress }) => {
    try {
      const relative = await relativeTarget(base, name);
      const result = await backend.call('file_info', { path: relative }, signal, onprogress);
      if (result.isError) return denied();
      const { path: file, type, size, modified } = JSON.parse(result.content[0].text);
      return { content: [{ type: 'text', text: JSON.stringify({ path: file, type, size, modified }) }] };
    } catch { return denied(); }
  });
  for (const [name, spec] of Object.entries(tools)) {
    server.registerTool(namespace + '_' + name, {
      ...spec, namespace, annotations: { readOnlyHint: true, openWorldHint: false }
    }, async ({ path: folder, offset, limit, query }, { signal, onprogress }) => {
      try {
        const relative = await relativeTarget(base, folder);
        if (!(await fs.stat(path.join(base, relative))).isDirectory()) return denied();
        const search = name === 'search_files';
        const args = { path: relative };
        if (search) {
          args.query = query;
          args.max_results = Math.min(200, offset + limit + 1);
        }
        const result = await backend.call(name, args, signal, onprogress);
        if (result.isError) return denied();
        const data = JSON.parse(result.content[0].text);
        const rows = search ? data.results : data;
        const end = Math.min(offset + limit, search ? 200 : 1500);
        const response = {
          results: rows.slice(offset, end),
          next_offset: rows.length > end ? end : null,
          possibly_truncated: search
            ? rows.length === 200 || data.files_scanned >= data.scan_limit
            : rows.length === 1500
        };
        if (search) {
          response.files_scanned = data.files_scanned;
          response.scan_limit = data.scan_limit;
        }
        return { content: [{ type: 'text', text: JSON.stringify(response) }] };
      } catch { return denied(); }
    });
  }
}
