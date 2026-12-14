import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEVKIT_URL = "https://github.com/openai/sign-in-with-chatgpt-devkit.git";
const DEVKIT_COMMIT = "0a36fefeb913055c8c7a1a29b63d82b96b2e841a";
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const target = resolve(projectRoot, "vendor", "sign-in-with-chatgpt-devkit");

function runGit(args) {
  const result = spawnSync("git", args, { cwd: projectRoot, encoding: "utf8", stdio: "inherit" });
  if (result.status !== 0) throw new Error("Git command failed: git " + args.join(" "));
}

function gitOutput(args) {
  return execFileSync("git", args, { cwd: target, encoding: "utf8" }).trim();
}

if (!existsSync(target)) {
  mkdirSync(dirname(target), { recursive: true });
  runGit(["clone", "--filter=blob:none", "--no-checkout", DEVKIT_URL, target]);
}

let current = gitOutput(["rev-parse", "HEAD"]);
if (current !== DEVKIT_COMMIT) {
  runGit(["fetch", "--depth=1", "origin", DEVKIT_COMMIT]);
  current = gitOutput(["rev-parse", "FETCH_HEAD"]);
}
if (current !== DEVKIT_COMMIT) throw new Error("SIWC DevKit revision mismatch: " + current);
runGit(["checkout", "--detach", DEVKIT_COMMIT]);

for (const required of ["LICENSE", "THIRD_PARTY_NOTICES.md", "packages/local/package.json", "packages/react/package.json"]) {
  if (!existsSync(resolve(target, required))) throw new Error("Pinned SIWC DevKit is incomplete: " + required);
}
console.log("SIWC DevKit ready at " + DEVKIT_COMMIT);
