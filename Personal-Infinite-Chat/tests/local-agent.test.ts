import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createLocalProfile, getOrCreateDefaultProfile, openDatabase } from "../src/main/database.ts";
import { LocalAgentService } from "../src/main/local-agent-service.ts";

async function fixture(approve: (request: { kind: string }) => Promise<boolean> = async () => false) {
  const db = openDatabase(":memory:");
  getOrCreateDefaultProfile(db);
  const root = await mkdtemp(join(tmpdir(), "pic-local-agent-"));
  const service = new LocalAgentService(db, "local-default", approve);
  const workspaces = await service.addWorkspaces([root]);
  return {
    db, root, service, workspace: workspaces[0]!,
    close: async () => { service.close(); db.close(); await rm(root, { recursive: true, force: true }); }
  };
}

test("workspace selection persists in profile-scoped settings", async () => {
  const f = await fixture();
  try {
    const secondProfile = createLocalProfile(f.db, "Second profile", "second-profile");
    const other = new LocalAgentService(f.db, secondProfile.id, async () => false);
    assert.equal((await other.listWorkspaces()).length, 0);
    const reloaded = await f.service.listWorkspaces();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0]?.id, f.workspace.id);
    assert.equal(reloaded[0]?.available, true);
  } finally { await f.close(); }
});

test("directory listing and UTF-8 reads stay inside the selected workspace", async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.root, "hello.txt"), "PIC local agent OK", "utf8");
    const listed = await f.service.invoke("list-1", "pic_list_directory", {
      workspace_id: f.workspace.id, relative_path: "."
    });
    assert.match(listed.output, /hello\.txt/);
    const read = await f.service.invoke("read-1", "pic_read_file", {
      workspace_id: f.workspace.id, relative_path: "hello.txt"
    });
    assert.equal(read.output, "PIC local agent OK");
    await assert.rejects(
      f.service.invoke("escape-1", "pic_read_file", {
        workspace_id: f.workspace.id, relative_path: ".."
      }),
      error => (error as { code?: string }).code === "local_agent_path_outside_workspace"
    );
  } finally { await f.close(); }
});

test("credential-like files are blocked from model reads", async () => {
  const f = await fixture();
  try {
    await writeFile(join(f.root, ".env"), "SECRET=not-for-model");
    await assert.rejects(
      f.service.invoke("secret-1", "pic_read_file", {
        workspace_id: f.workspace.id, relative_path: ".env"
      }),
      error => (error as { code?: string }).code === "local_agent_sensitive_path_blocked"
    );
  } finally { await f.close(); }
});

test("writes require per-call approval and overwrite is explicit", async () => {
  let approved = false;
  let approvalCount = 0;
  const f = await fixture(async request => { approvalCount++; return approved && request.kind === "write_file"; });
  try {
    const input = { workspace_id: f.workspace.id, relative_path: "created.txt", content: "first", overwrite: false };
    await assert.rejects(
      f.service.invoke("write-denied", "pic_write_file", input),
      error => (error as { code?: string }).code === "local_agent_approval_denied"
    );
    approved = true;
    await f.service.invoke("write-create", "pic_write_file", input);
    await assert.rejects(
      f.service.invoke("write-no-overwrite", "pic_write_file", { ...input, content: "second" }),
      error => (error as { code?: string }).code === "local_agent_file_exists"
    );
    await f.service.invoke("write-overwrite", "pic_write_file", { ...input, content: "second", overwrite: true });
    assert.equal(await readFile(join(f.root, "created.txt"), "utf8"), "second");
    assert.equal(approvalCount, 3);
  } finally { await f.close(); }
});

test("process execution uses argv without a shell and returns bounded output", async () => {
  const f = await fixture(async request => request.kind === "execute_process");
  try {
    const result = await f.service.invoke("process-1", "pic_execute_process", {
      workspace_id: f.workspace.id,
      executable: process.execPath,
      args: ["-e", "process.stdout.write('PIC_LOCAL_AGENT_OK')"],
      working_directory: ".",
      timeout_ms: 5000
    });
    const output = JSON.parse(result.output) as { exit_code: number; stdout: string; timed_out: boolean };
    assert.equal(output.exit_code, 0);
    assert.equal(output.stdout, "PIC_LOCAL_AGENT_OK");
    assert.equal(output.timed_out, false);
  } finally { await f.close(); }
});

test("running process can be cancelled", async () => {
  const f = await fixture(async request => request.kind === "execute_process");
  try {
    const pending = f.service.invoke("cancel-process", "pic_execute_process", {
      workspace_id: f.workspace.id,
      executable: process.execPath,
      args: ["-e", "setTimeout(() => {}, 30000)"],
      working_directory: ".",
      timeout_ms: 60000
    });
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.equal(f.service.cancel("cancel-process"), true);
    await assert.rejects(
      pending,
      error => (error as { code?: string }).code === "cancelled"
    );
  } finally { await f.close(); }
});

test("tool schemas expose only the supported local operations", async () => {
  const f = await fixture();
  try {
    const tools = f.service.listTools();
    assert.deepEqual(tools.map(tool => tool.name), [
      "pic_list_directory", "pic_read_file", "pic_write_file",
      "pic_execute_process", "pic_execute_powershell"
    ]);
    assert.equal(tools.find(tool => tool.name === "pic_execute_process")?.approval, "per-call");
  } finally { await f.close(); }
});

test("replaced targets are rejected after approval and directory links cannot escape", async () => {
  let change: (()=>Promise<void>)|undefined;
  const f = await fixture(async ()=>{await change?.();return true;});
  const outside = await mkdtemp(join(tmpdir(),"pic-outside-workspace-"));
  try {
    await writeFile(join(outside,"private.txt"),"not in workspace");
    await symlink(outside,join(f.root,"outside"),process.platform==="win32" ? "junction" : "dir");
    await assert.rejects(f.service.invoke("link","pic_read_file",{workspace_id:f.workspace.id,relative_path:"outside/private.txt"}),
      /local_agent_path_outside_workspace/);
    const target = join(f.root,"race.txt");
    await writeFile(target,"original");
    change = ()=>writeFile(target,"changed during confirmation");
    await assert.rejects(f.service.invoke("changed","pic_write_file",{workspace_id:f.workspace.id,
      relative_path:"race.txt",content:"approved write",overwrite:true}),/local_agent_file_changed/);
    assert.equal(await readFile(target,"utf8"),"changed during confirmation");
    await assert.rejects(f.service.invoke("bin-escape","pic_execute_process",{workspace_id:f.workspace.id,
      executable:"../outside",working_directory:".",args:[],timeout_ms:1000}),/local_agent_path_outside_workspace/);
  } finally { await f.close();await rm(outside,{force:true,recursive:true}); }
});

test("Windows PowerShell calls require approval and return the output", {skip:process.platform!=="win32"},async ()=>{
  let allow = false;
  let approvals = 0;
  const f = await fixture(async approval=>{approvals++;return allow && approval.kind==="execute_powershell";});
  const args = {workspace_id:f.workspace.id,working_directory:".",timeout_ms:45000,script:'Write-Output "PIC_POWERSHELL_OK"'};
  try {
    await assert.rejects(f.service.invoke("ps-denied","pic_execute_powershell",args),/local_agent_approval_denied/);
    allow = true;
    const result = await f.service.invoke("ps-approved","pic_execute_powershell",args);
    assert.equal(JSON.parse(result.output).exit_code,0,result.output);
    assert.match(JSON.parse(result.output).stdout,/PIC_POWERSHELL_OK/);
    assert.equal(approvals,2);
  } finally { await f.close(); }
});
