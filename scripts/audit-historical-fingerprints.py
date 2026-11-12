"""Read-only audit of inventory digests against pinned, hash-verified Git objects.

Proof bundles stay outside the repository. This never edits scanner exceptions,
contacts credential providers, imports Git objects or prints source contents.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

SOURCE = "reports/talent-integration-12/source-sha256.json"
ORBIT = "docs/orbit-x/inventory.json"


def object_id(kind, data):
    return hashlib.sha1(kind.encode() + b" " + str(len(data)).encode() + b"\0" + data).hexdigest()


def verified_tree(commit_sha, proof):
    raw = base64.b64decode(proof["commit"], validate=True)
    if object_id("commit", raw) != commit_sha:
        raise ValueError("Commit proof does not match its pinned revision")
    root = raw.split(b"\n", 1)[0].decode()
    if not re.fullmatch(r"tree [0-9a-f]{40}", root):
        raise ValueError("Invalid commit tree header")
    tree = proof["tree"]
    if tree.get("truncated") is not False or tree["sha"] != root[5:]:
        raise ValueError("Missing complete pinned tree")
    entries = {}
    directories = {"": []}
    for row in tree["tree"]:
        path = row["path"]
        parts = PurePosixPath(path).parts
        if not parts or path.startswith("/") or any(p in (".", "..") for p in path.split("/")) or path in entries:
            raise ValueError("Invalid or duplicate tree path")
        if row["mode"] not in ("040000", "100644", "100755", "120000", "160000") or not re.fullmatch(r"[0-9a-f]{40}", row["sha"]):
            raise ValueError("Invalid tree entry")
        expected_type = {"040000": "tree", "160000": "commit"}.get(row["mode"], "blob")
        if row["type"] != expected_type:
            raise ValueError("Invalid tree entry type")
        entries[path] = row
        parent = str(PurePosixPath(path).parent)
        directories.setdefault("" if parent == "." else parent, []).append(row)
        if row["type"] == "tree":
            directories.setdefault(path, [])
    for directory, children in directories.items():
        if directory and (directory not in entries or entries[directory]["type"] != "tree"):
            raise ValueError("Unproven parent directory")
        children.sort(key=lambda r: (PurePosixPath(r["path"]).name + ("/" if r["type"] == "tree" else "")).encode())
        payload = b"".join((r["mode"].lstrip("0") + " " + PurePosixPath(r["path"]).name).encode() + b"\0" + bytes.fromhex(r["sha"]) for r in children)
        expected = entries[directory]["sha"] if directory else tree["sha"]
        if object_id("tree", payload) != expected:
            raise ValueError("Tree contents do not match pinned object")
    return entries


def audit(root, bundle):
    root = Path(root)
    source = json.loads((root / SOURCE).read_text())
    orbit = json.loads((root / ORBIT).read_text())
    pins = {
        SOURCE: [source[key] for key in ("codeAndHarnessSha", "optimizedApplicationSha", "coreIntegrationSha")],
        ORBIT: [orbit["base"], orbit["pr262"]["mergeCommit"]],
    }
    pinned = set(pins[SOURCE] + pins[ORBIT])
    if any(sha not in pinned for sha in bundle):
        raise ValueError("Proof revision is not pinned in the inventories")
    trees = {sha: verified_tree(sha, proof) for sha, proof in bundle.items()}
    verified = {SOURCE: {}, ORBIT: {}}
    unavailable = set()
    for path, digest in source["sha256"].items():
        if not re.fullmatch(r"[0-9a-f]{64}", digest) or PurePosixPath(path).name.startswith(".env"):
            continue
        for sha in pins[SOURCE]:
            row = trees.get(sha, {}).get(path)
            if not row or row["mode"] not in ("100644", "100755"):
                continue
            result = subprocess.run(["git", "cat-file", "blob", row["sha"]], cwd=root, capture_output=True)
            if result.returncode:
                unavailable.add(row["sha"])
                continue
            if object_id("blob", result.stdout) != row["sha"]:
                raise ValueError("Local blob does not match pinned tree")
            if hashlib.sha256(result.stdout).hexdigest() == digest:
                verified[SOURCE][hashlib.sha1(digest.encode()).hexdigest()] = path
                break
    for group in ("routes", "components", "styles", "android"):
        for row in orbit[group]:
            for sha in pins[ORBIT]:
                candidate = trees.get(sha, {}).get(row["path"])
                if candidate and candidate["mode"] in ("100644", "100755") and candidate["sha"] == row["sha"]:
                    verified[ORBIT][hashlib.sha1(row["sha"].encode()).hexdigest()] = row["path"]
                    break
    return {"verified": verified, "verified_revisions": sorted(trees),
            "missing_revisions": sorted(pinned - trees.keys()), "unavailable_blob_count": len(unavailable)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--proof", type=Path, required=True)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    root = args.root.resolve()
    if args.output.resolve().is_relative_to(root):
        parser.error("Audit evidence must be written outside the scan root")
    result = audit(root, json.loads(args.proof.read_text()))
    args.output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"verified_unique_values": {name: len(rows) for name, rows in result["verified"].items()},
                      "verified_revisions": len(result["verified_revisions"]),
                      "missing_revisions": len(result["missing_revisions"]),
                      "unavailable_blob_count": result["unavailable_blob_count"]}))
