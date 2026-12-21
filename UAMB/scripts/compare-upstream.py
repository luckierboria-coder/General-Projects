"""Compare committed upstream and UAMB app trees by Git mode, type and object ID."""
import argparse
import os
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("upstream", type=Path)
parser.add_argument("--ref", default="origin/main", help="upstream revision")
parser.add_argument("--candidate", default="HEAD", help="General-Projects revision")
args = parser.parse_args()


def tree(repo, ref):
    def git(*params):
        return subprocess.check_output(["git", "-C", repo, *params])

    commit = git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").strip().decode()
    files = {}
    for entry in git("ls-tree", "-rz", commit, ".").split(b"\0"):
        if entry:
            metadata, path = entry.split(b"\t", 1)
            files[os.fsdecode(path)] = metadata
    if not files:
        raise SystemExit(f"No tracked files at {repo} ({commit})")
    print(repo, commit, len(files))
    return files


base = tree(args.upstream, args.ref)
app = tree(Path(__file__).resolve().parents[1] / "app", args.candidate)
common = base.keys() & app.keys()
changed = {path for path in common if base[path] != app[path]}
print("unchanged", len(common - changed))
for label, paths in (("changed", changed), ("removed", base.keys() - app.keys()),
                     ("added", app.keys() - base.keys())):
    print(label, len(paths), *sorted(paths))
