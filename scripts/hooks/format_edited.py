"""Hook PostToolUse de Claude Code: formatea el archivo recién editado."""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"

path = Path(json.load(sys.stdin).get("tool_input", {}).get("file_path", ""))
if path.suffix == ".py":
    subprocess.run(["uv", "run", "ruff", "format", "-q", str(path)], cwd=ROOT, check=False)
    subprocess.run(["uv", "run", "ruff", "check", "--fix", "-q", str(path)], cwd=ROOT, check=False)
elif path.suffix in {".ts", ".tsx", ".css", ".json"} and WEB in path.parents:
    subprocess.run(["pnpm", "exec", "biome", "check", "--write", str(path)], cwd=WEB, check=False)
