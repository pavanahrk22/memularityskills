# NVIDIA SkillSpector Setup & Isolation Guide

## 1. Installation

Official references:
- https://github.com/NVIDIA/skillspector
- https://docs.nvidia.com/skills/scanning-agent-skills

Requires Python 3.12+.

### Option A: Using `uv` (Recommended)
```bash
uv tool install git+https://github.com/NVIDIA/skillspector.git
```

### Option B: Using `pip` in a virtual environment
```bash
python -m pip install skillspector
# or from GitHub source:
python -m pip install git+https://github.com/NVIDIA/skillspector.git
```

Verify installation:
```bash
skillspector --help
```

## 2. Configuration

Environment variables (`.env`):
- `SKILLSPECTOR_BIN="skillspector"` — Path or binary name.
- `SKILLSPECTOR_ENABLE_LLM="false"` — Static scanning (`--no-llm`) is enforced by default. Do not enable LLM scanning without documenting provider, data-sharing, and cost controls.
- `SKILLSPECTOR_TIMEOUT_MS="60000"` — Hard execution timeout in milliseconds.
- `SKILLSPECTOR_SANDBOX_MODE="local"` — Set to `"docker"` in production.
- `SKILLSPECTOR_DOCKER_IMAGE="memularity/skillspector:latest"` — Hardened container image for production scanning.

### Windows Note
On Windows, SkillSpector's `--output` flag may fail closed due to POSIX `os.O_NOFOLLOW` file-hardening checks. The worker captures structured JSON directly from **stdout** (`skillspector scan <dir> --format json --no-llm`) and writes immutable report artifacts safely outside `public/`.

## 3. Exit-Code & Output Interpretation

The worker interprets exit codes alongside JSON schema validation and execution state:
- **Exit `0` + valid JSON + `0` findings:** `COMPLETE` → `SECURITY_APPROVED`
- **Exit `1` (or `0`) + valid JSON + `>= 1` findings:** `COMPLETE` → `FLAGGED_NEEDS_REVIEW` (every finding requires individual human review)
- **Timeout or invalid/malformed JSON:** `INCOMPLETE` → `SCAN_INCOMPLETE` (fail-closed; blocked from approval)
- **Exit `2`, other non-zero exit without valid JSON, or spawn error:** `FAILED` → `SCAN_FAILED` (fail-closed; blocked from approval)

## 4. Local Development vs. Production Isolation

- **Local Development:** Runs via `SKILLSPECTOR_SANDBOX_MODE="local"` as a least-privilege child process with a stripped environment (no `DATABASE_URL` or `AUTH_SECRET`). Automated tests use an injected `SkillSpectorRunner` test double; passing a test double is explicitly forbidden when `NODE_ENV === "production"`.
- **Production Sandbox (`SKILLSPECTOR_SANDBOX_MODE="docker"`):** Spawns SkillSpector inside an ephemeral container with:
  - `--network=none` (no network egress)
  - `--read-only` root filesystem + `-v <quarantine>:/scan:ro` (read-only snapshot mount)
  - `--cap-drop=ALL` and `--security-opt=no-new-privileges`
  - `--cpus=1 --memory=512m --pids-limit=64`
  - Zero production secrets, zero database credentials, and no ability to modify published skill versions.
