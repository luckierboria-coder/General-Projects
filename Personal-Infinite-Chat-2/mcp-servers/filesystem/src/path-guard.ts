import { realpath, stat } from "node:fs/promises";
import path from "node:path";

export class WorkspacePathGuard {
  private constructor(readonly root: string) {}

  static async create(rootPath: string): Promise<WorkspacePathGuard> {
    if (!rootPath.trim()) throw new Error("PIC2_WORKSPACE_ROOT must be set to an authorized directory");
    const canonical = await realpath(path.resolve(rootPath));
    const info = await stat(canonical);
    if (!info.isDirectory()) throw new Error("Authorized workspace root must be a directory");
    return new WorkspacePathGuard(canonical);
  }

  private contains(candidate: string): boolean {
    const relative = path.relative(this.root, candidate);
    return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
  }

  async existing(userPath: string): Promise<string> {
    const lexical = path.resolve(this.root, userPath || ".");
    if (!this.contains(lexical)) throw new Error("Path is outside the authorized workspace");
    const canonical = await realpath(lexical);
    if (!this.contains(canonical)) throw new Error("Resolved path escapes the authorized workspace");
    return canonical;
  }

  async targetForWrite(userPath: string): Promise<string> {
    if (!userPath.trim()) throw new Error("A relative file path is required");
    const lexical = path.resolve(this.root, userPath);
    if (!this.contains(lexical) || lexical === this.root) {
      throw new Error("Write path is outside the authorized workspace or names the workspace root");
    }
    const parent = await realpath(path.dirname(lexical));
    if (!this.contains(parent)) throw new Error("Write parent escapes the authorized workspace");
    return path.join(parent, path.basename(lexical));
  }
}
