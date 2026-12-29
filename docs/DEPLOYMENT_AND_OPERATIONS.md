# Deployment, Operations & Incident Response

## 1. Production Database Migration (SQLite -> PostgreSQL)

SQLite is used for local development only. Before production deployment:
1. Update `prisma/schema.prisma` datasource `provider` from `"sqlite"` to `"postgresql"`.
2. Set `DATABASE_URL="postgresql://user:pass@host:5432/memularity_skills?sslmode=require"`.
3. Enable `mode: "insensitive"` on Prisma string `contains` filters in `src/lib/skills.ts` (or migrate to PostgreSQL full-text search) and run the full Vitest suite against PostgreSQL.
4. Run `prisma migrate deploy` during deployment.

## 2. Scanner Worker Isolation (Docker / Container)

In production, set:
```env
SKILLSPECTOR_SANDBOX_MODE="docker"
SKILLSPECTOR_DOCKER_IMAGE="memularity/skillspector:latest"
SKILLSPECTOR_ENABLE_LLM="false"
SKILLSPECTOR_TIMEOUT_MS="60000"
```

The worker invokes Docker with:
- `--network=none` (no network egress)
- `--read-only` root filesystem
- `-v <quarantine>:/scan:ro` (read-only snapshot mount)
- `--cap-drop=ALL --security-opt=no-new-privileges`
- `--cpus=1 --memory=512m --pids-limit=64`
- Stripped environment (no `DATABASE_URL`, `AUTH_SECRET`, or credentials).

## 3. Backups & Retention

- **Database:** Daily automated PostgreSQL snapshots with point-in-time recovery (PITR).
- **Storage (`STORAGE_ROOT`):**
  - `reports/` (immutable SkillSpector JSON + stdout/stderr): Retain permanently for published/reviewed versions; replicate to encrypted object storage.
  - `native/` / `quarantine/`: Retain immutable snapshots for all published versions; purge rejected/deleted draft artefacts after 30 days per retention policy.

## 4. Rollback Procedure

1. Revert application deployment to the previous immutable container tag.
2. Never roll back destructive DB migrations without restoring from the pre-deployment PostgreSQL snapshot.
3. Pause background workers (`pnpm worker`) before schema rollbacks.

## 5. Security Incident Response

If a published skill is reported or found to contain malicious behaviour:
1. **Immediate Suspension:** Suspend the listing via `/admin/reports` (`skillAction: "SUSPEND"`) or trigger a rescan (`POST /api/internal/admin/rescan`). Any new `HIGH`/`CRITICAL` finding on a rescan automatically sets `securityStatus = SUSPENDED`, immediately removing it from public discovery and `/api/v1/*`.
2. **Audit Review:** Inspect `/admin/audit-log` and raw reports in `STORAGE_ROOT/reports/<scanId>/`.
3. **Rescan Integrity:** A suspended skill cannot be restored to `SECURITY_APPROVED` automatically by a subsequent clean rescan; it requires explicit human review.
