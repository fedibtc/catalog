#!/usr/bin/env python3
"""Zero-secret merge-queue CI entrypoint for fedibtc/catalog.

Runs the same code checks as the GitHub PR workflow (`scripts/check-ui-code.sh` in CI
mode: bun install, lint, format, type check) and the production build (`next build`),
inside the flake's dev shell, so the toolchain is the one `flake.lock` pins.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
from collections.abc import Sequence
from pathlib import Path

SCRIPT_PATH = Path(__file__).resolve()
REPO_ROOT = SCRIPT_PATH.parents[2]
IN_SHELL = "CATALOG_CI_IN_NIX_SHELL"


def run_step(name: str, cmd: Sequence[str], *, env: dict[str, str]) -> int:
    print(f"==> {name}", flush=True)
    start = time.monotonic()
    rc = subprocess.run(list(cmd), cwd=REPO_ROOT, env=env, check=False).returncode
    elapsed = time.monotonic() - start
    if rc == 0:
        print(f"[PASS] {name} ({elapsed:.2f}s)", flush=True)
    else:
        print(f"[FAIL] {name} (exit={rc}, {elapsed:.2f}s)", file=sys.stderr, flush=True)
    return rc


def run_ci() -> int:
    total_start = time.monotonic()
    env = {**os.environ, "CI": "1", "NEXT_TELEMETRY_DISABLED": "1"}
    for name, cmd in [
        ("code checks (install, lint, format, type check)", ["./scripts/check-ui-code.sh"]),
        ("production build", ["bun", "run", "build"]),
    ]:
        rc = run_step(name, cmd, env=env)
        if rc != 0:
            return rc
    print(f"catalog CI passed! ({time.monotonic() - total_start:.2f}s)", flush=True)
    return 0


def main() -> int:
    os.chdir(REPO_ROOT)
    if os.environ.get(IN_SHELL):
        return run_ci()
    if shutil.which("nix") is None:
        print("ERROR: nix not found in PATH", file=sys.stderr, flush=True)
        return 1
    os.environ[IN_SHELL] = "1"
    os.execvp("nix", ["nix", "develop", "--command", sys.executable, str(SCRIPT_PATH), *sys.argv[1:]])


if __name__ == "__main__":
    raise SystemExit(main())
