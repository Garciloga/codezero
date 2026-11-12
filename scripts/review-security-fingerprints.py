"""Review exact manifest findings only when their value hashes proven source.

Does not change detectors or scan scope. Only Hex High Entropy String findings
in two known source inventories are eligible. Historical evidence is optional
and must prove commits/trees pinned in those inventories. No credentials print.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import re

SOURCE_MANIFEST = "reports/talent-integration-12/source-sha256.json"
BLOB_MANIFEST = "docs/orbit-x/inventory.json"
ALLOWLIST = "scripts/localization-secret-allowlist.json"
DETECTOR = "Hex High Entropy String"


def verified_values(root):
    root = Path(root).resolve()
    values = {SOURCE_MANIFEST: {}, BLOB_MANIFEST: {}}

    def source(path):
        candidate = root / path
        if candidate.is_symlink() or Path(path).is_absolute() or ".." in Path(path).parts:
            return None
        if Path(path).name.startswith(".env") or not candidate.is_file():
            return None
        if not candidate.resolve().is_relative_to(root):
            return None
        return candidate.read_bytes()

    manifest = json.loads((root / SOURCE_MANIFEST).read_text())
    for path, digest in manifest["sha256"].items():
        if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
            continue
        data = source(path)
        if data is not None and hashlib.sha256(data).hexdigest() == digest:
            values[SOURCE_MANIFEST][hashlib.sha1(digest.encode()).hexdigest()] = path

    manifest = json.loads((root / BLOB_MANIFEST).read_text())
    for group in ["routes", "components", "styles", "android"]:
        for row in manifest[group]:
            digest = row.get("sha")
            if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{40}", digest):
                continue
            data = source(row["path"])
            if data is None:
                continue
            blob = b"blob " + str(len(data)).encode() + b"\0" + data
            if hashlib.sha1(blob).hexdigest() == digest:
                values[BLOB_MANIFEST][hashlib.sha1(digest.encode()).hexdigest()] = row["path"]
    return values


def review(root, results, apply=False, history_proof=None):
    root = Path(root)
    verified = verified_values(root)
    if history_proof is not None:
        spec = importlib.util.spec_from_file_location("historical_fingerprint_audit", Path(__file__).with_name("audit-historical-fingerprints.py"))
        historical = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(historical)
        evidence = historical.audit(root, history_proof)
        for manifest, proofs in evidence["verified"].items():
            verified[manifest].update(proofs)
    allowlist = json.loads((root / ALLOWLIST).read_text())
    added = {}
    for manifest, proofs in verified.items():
        entries = allowlist.get(manifest, [])
        additions = []
        for finding in results.get(manifest, []):
            entry = {"type": finding["type"], "hashed_secret": finding["hashed_secret"]}
            if entry["type"] != DETECTOR or entry["hashed_secret"] not in proofs:
                continue
            if entry not in entries and entry not in additions:
                additions.append(entry)
        if additions:
            allowlist[manifest] = entries + sorted(additions, key=lambda entry: entry["hashed_secret"])
        added[manifest] = len(additions)
    if apply:
        (root / ALLOWLIST).write_text(json.dumps(allowlist, indent=2) + "\n")
    return {"verified_unique_values": {name: len(rows) for name, rows in verified.items()},
            "new_exact_exceptions": added, "applied": apply}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scan", type=Path, required=True, help="Existing no-verify detector report, outside the scan root")
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--history-proof", type=Path, help="Optional hash-verified Git evidence for revisions pinned in the inventories")
    args = parser.parse_args()
    findings = json.loads(args.scan.read_text())["results"]
    history = json.loads(args.history_proof.read_text()) if args.history_proof else None
    print(json.dumps(review(args.root, findings, args.apply, history), indent=2))
