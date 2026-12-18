import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WorkspacePathGuard } from "../mcp-servers/filesystem/src/path-guard.js";

describe("filesystem MCP workspace path guard", () => {
  let base = "";
  let root = "";
  let outside = "";

  afterEach(async () => {
    if (base) await rm(base, { recursive: true, force: true });
  });

  it("allows paths inside the canonical workspace", async () => {
    base = await mkdtemp(path.join(os.tmpdir(), "pic2-fs-"));
    root = path.join(base, "workspace");
    await mkdir(root);
    await writeFile(path.join(root, "hello.txt"), "hello");
    const guard = await WorkspacePathGuard.create(root);
    expect(await guard.existing("hello.txt")).toBe(path.join(guard.root, "hello.txt"));
    expect(await guard.targetForWrite("new.txt")).toBe(path.join(guard.root, "new.txt"));
  });

  it("rejects lexical traversal outside the workspace", async () => {
    base = await mkdtemp(path.join(os.tmpdir(), "pic2-fs-"));
    root = path.join(base, "workspace");
    await mkdir(root);
    const guard = await WorkspacePathGuard.create(root);
    await expect(guard.existing("../secret.txt")).rejects.toThrow(/outside/);
    await expect(guard.targetForWrite("../secret.txt")).rejects.toThrow(/outside/);
  });

  it("rejects existing symlinks that resolve outside the workspace", async () => {
    base = await mkdtemp(path.join(os.tmpdir(), "pic2-fs-"));
    root = path.join(base, "workspace");
    outside = path.join(base, "outside");
    await mkdir(root);
    await mkdir(outside);
    await writeFile(path.join(outside, "secret.txt"), "secret");
    await symlink(outside, path.join(root, "escape"), "junction");
    const guard = await WorkspacePathGuard.create(root);
    await expect(guard.existing("escape/secret.txt")).rejects.toThrow(/escapes/);
    await expect(guard.targetForWrite("escape/new.txt")).rejects.toThrow(/escapes/);
  });
});
