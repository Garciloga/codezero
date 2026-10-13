"""Fail on potential secrets without printing secret values or calling providers."""
import json
import subprocess
import sys
from pathlib import Path

command = [
    "detect-secrets", "scan", "--all-files", "--no-verify",
    "--exclude-files", r"(^|/)(node_modules|\.next|\.git|\.venv|venv)(/|$)|(^|/)sandbox-runtime/dist(/|$)|(^|/)package-lock\.json$|\.tsbuildinfo$|^scripts/localization-secret-allowlist\.json$",
    "--exclude-secrets", r"^(sb_(publishable|secret)_ci_placeholder|validation-placeholder)$",
    ".",
]
scan = subprocess.run(command, capture_output=True, text=True)
if scan.returncode:
    print("Secret scanner failed; review the scanner configuration.", file=sys.stderr)
    sys.exit(2)
try:
    results = json.loads(scan.stdout)["results"]
except (ValueError, KeyError):
    print("Invalid secret scanner report.", file=sys.stderr)
    sys.exit(2)
# Reviewed literal password labels, curriculum headings and one synthetic fixture
# credential placeholder only. Exact hashes,
# file and detector type; changed text or any other finding remains a failure.
allowlist = json.loads((Path(__file__).parent / "localization-secret-allowlist.json").read_text())
# Diagnostic mode only reports irreversible fingerprints of four reviewed
# synthetic QA fixtures. This does not alter the default scan or approvals.
if sys.argv[1:] == ["--review-fixture-hashes"]:
    reviewed = {
        "scripts/garciloga-local-env-prepare.mjs": 43,
        "scripts/garciloga-local-qa-preflight.mjs": 84,
        "tests/garciloga-local-env-prepare.test.mjs": 35,
        "tests/garciloga-local-qa-preflight.test.mjs": 11,
    }
    for filename, findings in sorted(results.items()):
        for finding in findings:
            if filename in reviewed and finding["line_number"] == reviewed[filename] and finding["type"] == "Secret Keyword":
                print(json.dumps({"file": filename, "type": finding["type"], "hashed_secret": finding["hashed_secret"]}))
    sys.exit(0)
if len(sys.argv) != 1:
    print("Unsupported scanner argument.", file=sys.stderr)
    sys.exit(2)
count = 0
for filename, findings in sorted(results.items()):
    for finding in findings:
        if {"type": finding["type"], "hashed_secret": finding["hashed_secret"]} in allowlist.get(filename, []):
            continue
        count += 1
        print(f"Potential secret: {filename}:{finding['line_number']} ({finding['type']})")
print(f"Secret scan completed: {count} potential secrets; values are never displayed.")
sys.exit(1 if count else 0)

