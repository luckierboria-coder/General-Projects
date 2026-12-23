import { homedir } from 'node:os';
import { join } from 'node:path';
export const directory = () => join(homedir(), '.uamb-local');
export const ticket = () => join(directory(), 'active');
export function address(id) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Invalid task');
  return process.platform === 'win32' ? '\\\\.\\pipe\\uamb-' + id : join(directory(),id);
}
