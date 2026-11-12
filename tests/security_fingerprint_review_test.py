"""Exercise the unchanged secret scanner with narrow reviewed exceptions."""
import ast
import base64
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("fingerprint_review", REPO / "scripts/review-security-fingerprints.py")
reviewer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reviewer)


class ExactFingerprintExceptions(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name) / "workspace"
        (self.root / "scripts").mkdir(parents=True)
        self.scanner = self.root / "scripts/security-secrets.py"
        shutil.copyfile(REPO / "scripts/security-secrets.py", self.scanner)
        (self.root / reviewer.ALLOWLIST).write_text("{}\n")
        data = b"export const fixture = 1;\n"
        (self.root / "safe.ts").write_bytes(data)
        self.digest = hashlib.sha256(data).hexdigest()
        blob_digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
        for name, content in [
            (reviewer.SOURCE_MANIFEST, {"sha256": {"safe.ts": self.digest}}),
            (reviewer.BLOB_MANIFEST, {"routes": [{"path": "safe.ts", "sha": blob_digest}],
                                      "components": [], "styles": [], "android": []}),
        ]:
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(json.dumps(content))
        detector = shutil.which("detect-secrets") or str(Path(sys.executable).with_name("detect-secrets"))
        if not Path(detector).is_file():
            raise RuntimeError("Install the pinned tools from .security/requirements.txt before this check")
        self.env = dict(os.environ, PATH=str(Path(detector).parent) + os.pathsep + os.environ.get("PATH", ""))
        tree = ast.parse(self.scanner.read_text())
        self.command = next(ast.literal_eval(node.value) for node in tree.body if isinstance(node, ast.Assign)
                            and any(isinstance(target, ast.Name) and target.id == "command" for target in node.targets))
        result = reviewer.review(self.root, self.scan(), apply=True)
        self.assertEqual(sum(result["new_exact_exceptions"].values()), 2)

    def scan(self):
        result = subprocess.run(self.command, cwd=self.root, env=self.env, text=True, capture_output=True, check=True)
        return json.loads(result.stdout)["results"]

    def original_check(self):
        return subprocess.run([sys.executable, str(self.scanner)], cwd=self.root, env=self.env, text=True, capture_output=True)

    def test_verified_code_fingerprints_pass_without_changing_the_scanner(self):
        self.assertEqual(self.scanner.read_bytes(), (REPO / "scripts/security-secrets.py").read_bytes())
        result = self.original_check()
        self.assertEqual(result.returncode, 0, result.stdout)

    def test_new_opaque_credential_still_blocks_and_values_are_not_printed(self):
        # Disposable detector probe, generated locally; never a provider key.
        value = hashlib.sha256(b"synthetic unknown credential probe").hexdigest()
        (self.root / "unknown-credential.txt").write_text("SIGNING_KEY=" + value + "\n")
        result = self.original_check()
        self.assertEqual(result.returncode, 1)
        self.assertIn("unknown-credential.txt", result.stdout)
        self.assertNotIn(value, result.stdout + result.stderr)

    def test_same_digest_in_another_file_is_not_a_global_exception(self):
        (self.root / "unreviewed.json").write_text(json.dumps({"checksum": self.digest}))
        result = self.original_check()
        self.assertEqual(result.returncode, 1)
        self.assertIn("unreviewed.json", result.stdout)

    def test_changed_or_unverifiable_manifest_value_still_blocks(self):
        target = self.root / reviewer.SOURCE_MANIFEST
        target.write_text(json.dumps({"sha256": {"safe.ts": hashlib.sha256(b"different source").hexdigest()}}))
        report = self.scan()
        proposed = reviewer.review(self.root, report)
        self.assertEqual(sum(proposed["new_exact_exceptions"].values()), 0)
        self.assertEqual(self.original_check().returncode, 1)

    def test_proven_historical_blob_is_exact_and_unpinned_proof_is_rejected(self):
        # The historical bytes need not exist in the current worktree. The pinned
        # commit and complete tree prove this digest is a source object ID.
        digest = hashlib.sha1(b"blob 17\0historical source").hexdigest()
        raw_tree = b"100644 safe.ts\0" + bytes.fromhex(digest)
        tree_sha = hashlib.sha1(b"tree " + str(len(raw_tree)).encode() + b"\0" + raw_tree).hexdigest()
        raw_commit = ("tree " + tree_sha + "\n\nsynthetic pinned history\n").encode()
        commit_sha = hashlib.sha1(b"commit " + str(len(raw_commit)).encode() + b"\0" + raw_commit).hexdigest()
        proof = {commit_sha: {"commit": base64.b64encode(raw_commit).decode(), "tree": {
            "sha": tree_sha, "truncated": False,
            "tree": [{"path": "safe.ts", "mode": "100644", "type": "blob", "sha": digest}]}}}
        source_path = self.root / reviewer.SOURCE_MANIFEST
        source = json.loads(source_path.read_text())
        source.update({key: commit_sha for key in ("codeAndHarnessSha", "optimizedApplicationSha", "coreIntegrationSha")})
        source_path.write_text(json.dumps(source))
        orbit_path = self.root / reviewer.BLOB_MANIFEST
        orbit = json.loads(orbit_path.read_text())
        orbit.update({"base": commit_sha, "pr262": {"mergeCommit": commit_sha}})
        orbit["routes"][0]["sha"] = digest
        orbit_path.write_text(json.dumps(orbit))
        proposed = reviewer.review(self.root, self.scan(), history_proof=proof)
        self.assertEqual(proposed["new_exact_exceptions"][reviewer.BLOB_MANIFEST], 1)
        with self.assertRaisesRegex(ValueError, "not pinned"):
            reviewer.review(self.root, self.scan(), history_proof={"0" * 40: proof[commit_sha]})
        # Read-only proposals do not change the original checker outcome.
        self.assertEqual(self.original_check().returncode, 1)


if __name__ == "__main__":
    unittest.main()
