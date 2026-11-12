"""Cryptographic tampering checks for the read-only historical audit."""
import base64
import copy
import importlib.util
from pathlib import Path
import unittest

REPO = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("historical_audit", REPO / "scripts/audit-historical-fingerprints.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class HistoricalObjectProofs(unittest.TestCase):
    def setUp(self):
        self.blob = audit.object_id("blob", b"synthetic source\n")
        leaf = b"100644 source.ts\0" + bytes.fromhex(self.blob)
        self.subtree = audit.object_id("tree", leaf)
        root = audit.object_id("tree", b"40000 lib\0" + bytes.fromhex(self.subtree))
        commit = ("tree " + root + "\n\nSynthetic pinned revision\n").encode()
        self.sha = audit.object_id("commit", commit)
        self.proof = {"commit": base64.b64encode(commit).decode(), "tree": {
            "sha": root, "truncated": False, "tree": [
                {"path": "lib", "mode": "040000", "type": "tree", "sha": self.subtree},
                {"path": "lib/source.ts", "mode": "100644", "type": "blob", "sha": self.blob},
            ]}}

    def test_complete_nested_tree_matches_the_pinned_commit(self):
        result = audit.verified_tree(self.sha, self.proof)
        self.assertEqual(result["lib/source.ts"]["sha"], self.blob)

    def test_changed_commit_is_rejected(self):
        self.proof["commit"] = base64.b64encode(b"tree " + b"0" * 40 + b"\n\nchanged").decode()
        with self.assertRaisesRegex(ValueError, "Commit proof"):
            audit.verified_tree(self.sha, self.proof)

    def test_forged_path_digest_mode_or_missing_entry_is_rejected(self):
        changes = [("path", "lib/other.ts"), ("sha", "0" * 40), ("mode", "100755"),
                   ("path", "../source.ts"), ("type", "tree")]
        for key, value in changes:
            with self.subTest(key=key, value=value):
                proof = copy.deepcopy(self.proof)
                proof["tree"]["tree"][1][key] = value
                with self.assertRaises(ValueError):
                    audit.verified_tree(self.sha, proof)
        self.proof["tree"]["tree"].pop()
        with self.assertRaises(ValueError):
            audit.verified_tree(self.sha, self.proof)

    def test_truncated_duplicate_or_unproven_parent_is_rejected(self):
        proof = copy.deepcopy(self.proof)
        proof["tree"]["truncated"] = True
        with self.assertRaises(ValueError):
            audit.verified_tree(self.sha, proof)
        proof = copy.deepcopy(self.proof)
        proof["tree"]["tree"].append(proof["tree"]["tree"][1])
        with self.assertRaises(ValueError):
            audit.verified_tree(self.sha, proof)
        self.proof["tree"]["tree"].pop(0)
        with self.assertRaises(ValueError):
            audit.verified_tree(self.sha, self.proof)


if __name__ == "__main__":
    unittest.main()
