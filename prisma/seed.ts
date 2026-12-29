import {
  ListingType,
  PrismaClient,
  PublicationStatus,
  ScanCompleteness,
  SecurityStatus,
  UserRole,
} from "@prisma/client";
import crypto from "node:crypto";

const prisma = new PrismaClient();

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to run local development fixture seed in production."
    );
  }

  console.log("Seeding local development fixtures for Memularity Skills...");

  const fixtureUser = await prisma.user.upsert({
    where: { email: "fixture-creator@example.invalid" },
    update: {},
    create: {
      email: "fixture-creator@example.invalid",
      displayName: "Local Fixture Creator",
      role: UserRole.CREATOR,
    },
  });

  const categoriesData = [
    {
      slug: "code-review",
      name: "Code Review & Quality",
      description:
        "Skills for static analysis, PR reviews, refactoring suggestions, and architectural checks.",
      icon: "code",
      sortOrder: 1,
    },
    {
      slug: "security-auditing",
      name: "Security & Auditing",
      description:
        "Skills that assist with threat modelling, dependency checks, and secure code patterns.",
      icon: "shield",
      sortOrder: 2,
    },
    {
      slug: "testing-qa",
      name: "Testing & QA",
      description:
        "Unit test generation, regression checklists, and integration test helpers.",
      icon: "flask",
      sortOrder: 3,
    },
    {
      slug: "documentation",
      name: "Documentation & Specs",
      description:
        "API reference synthesis, architecture decision records, and changelog drafting.",
      icon: "book",
      sortOrder: 4,
    },
    {
      slug: "devops-automation",
      name: "DevOps & CI/CD",
      description:
        "Pipeline diagnostics, container linting, and release readiness workflows.",
      icon: "terminal",
      sortOrder: 5,
    },
    {
      slug: "data-analysis",
      name: "Data & Research",
      description:
        "Structured data extraction, SQL query review, and reproducible analysis helpers.",
      icon: "database",
      sortOrder: 6,
    },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categoriesData) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
      },
      create: cat,
    });
    categoryMap.set(cat.slug, record.id);
  }

  const fixtureSkills = [
    {
      slug: "pr-diff-auditor",
      name: "PR Diff Auditor",
      summary:
        "Structured pull-request review checklist focusing on regressions, edge cases, and test coverage.",
      description: `## Overview

**PR Diff Auditor** guides coding agents through a deterministic review of staged git diffs before opening or merging a pull request.

### What it checks
- Unhandled error paths and missing input validation
- Breaking public API or schema changes
- Test coverage gaps for newly introduced branches

### Usage notes
This is an external skill hosted in its maintainer's public repository. Inspect the source repository before using it in your agent.`,
      categorySlug: "code-review",
      tags: ["pull-request", "code-review", "diff", "checklist"],
      listingType: ListingType.EXTERNAL,
      maintainerName: "OSS Agent Collective",
      maintainerUrl: "https://github.com/example-org",
      canonicalSourceUrl: "https://github.com/example-org/pr-diff-auditor",
      sourcePlatform: "GitHub",
      repositoryIdentifier: "example-org/pr-diff-auditor",
      licenceIdentifier: "MIT",
      licenceUrl: "https://opensource.org/licenses/MIT",
      licenceStatus: "VERIFIED",
      supportedAgents: ["Claude Code", "Codex CLI", "Gemini CLI"],
      declaredPermissions: ["read:repository"],
      dependencies: [],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.SECURITY_APPROVED,
      featured: true,
      outboundClicks: 142,
      versionLabel: "1.2.0",
      sourceCommitOrRelease: "v1.2.0 (a1b2c3d)",
      scanCompleteness: ScanCompleteness.COMPLETE,
    },
    {
      slug: "adr-architect-writer",
      name: "ADR Architect Writer",
      summary:
        "Drafts concise Architecture Decision Records (ADRs) with context, options considered, and trade-offs.",
      description: `## Overview

**ADR Architect Writer** is a native Memularity Skills listing providing a \`SKILL.md\` template and guidelines for writing consistent Architecture Decision Records.

### Included files
- \`SKILL.md\` — Core instructions and ADR structure
- \`templates/adr-template.md\` — Standard Markdown template

### Boundaries
This skill contains documentation templates only and does not declare external network or shell dependencies.`,
      categorySlug: "documentation",
      tags: ["adr", "architecture", "documentation", "markdown"],
      listingType: ListingType.NATIVE,
      maintainerName: "Local Fixture Creator",
      maintainerUrl: null,
      canonicalSourceUrl: null,
      sourcePlatform: "Memularity Skills",
      repositoryIdentifier: null,
      licenceIdentifier: "Apache-2.0",
      licenceUrl: "https://www.apache.org/licenses/LICENSE-2.0",
      licenceStatus: "VERIFIED",
      supportedAgents: ["Claude Code", "Gemini CLI", "Cursor"],
      declaredPermissions: ["read:workspace", "write:docs"],
      dependencies: [],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.SECURITY_APPROVED,
      featured: true,
      outboundClicks: 98,
      versionLabel: "1.0.0",
      sourceCommitOrRelease: null,
      scanCompleteness: ScanCompleteness.COMPLETE,
    },
    {
      slug: "owasp-input-boundary-check",
      name: "OWASP Input Boundary Check",
      summary:
        "Audits HTTP handlers and RPC endpoints for missing schema validation, SSRF guards, and path traversal.",
      description: `## Overview

Guides an AI coding assistant through verifying untrusted input boundaries across web handlers.

### Focus areas
- URL parsing and SSRF allowlists/denylists
- File path normalization and root-directory confinement
- Strict schema validation at API boundaries`,
      categorySlug: "security-auditing",
      tags: ["owasp", "ssrf", "validation", "security"],
      listingType: ListingType.EXTERNAL,
      maintainerName: "AppSec Guild",
      maintainerUrl: "https://github.com/example-appsec",
      canonicalSourceUrl:
        "https://github.com/example-appsec/owasp-input-boundary-check",
      sourcePlatform: "GitHub",
      repositoryIdentifier: "example-appsec/owasp-input-boundary-check",
      licenceIdentifier: "BSD-3-Clause",
      licenceUrl: "https://opensource.org/licenses/BSD-3-Clause",
      licenceStatus: "VERIFIED",
      supportedAgents: ["Claude Code", "Codex CLI"],
      declaredPermissions: ["read:repository"],
      dependencies: [],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.REVIEWED_FALSE_POSITIVE,
      featured: true,
      outboundClicks: 119,
      versionLabel: "0.9.4",
      sourceCommitOrRelease: "9f8e7d6",
      scanCompleteness: ScanCompleteness.COMPLETE,
    },
    {
      slug: "vitest-regression-helper",
      name: "Vitest Regression Helper",
      summary:
        "Generates focused Vitest unit and integration tests for bug fixes with boundary-case assertions.",
      description: `## Overview

Helps developers turn bug reports into minimal, reproducible Vitest test suites before implementing a fix.`,
      categorySlug: "testing-qa",
      tags: ["vitest", "typescript", "unit-tests", "qa"],
      listingType: ListingType.NATIVE,
      maintainerName: "Local Fixture Creator",
      maintainerUrl: null,
      canonicalSourceUrl: null,
      sourcePlatform: "Memularity Skills",
      repositoryIdentifier: null,
      licenceIdentifier: "MIT",
      licenceUrl: "https://opensource.org/licenses/MIT",
      licenceStatus: "VERIFIED",
      supportedAgents: ["Claude Code", "Gemini CLI", "Codex CLI"],
      declaredPermissions: ["read:workspace", "write:tests"],
      dependencies: ["vitest"],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.SECURITY_APPROVED,
      featured: false,
      outboundClicks: 64,
      versionLabel: "1.1.0",
      sourceCommitOrRelease: null,
      scanCompleteness: ScanCompleteness.COMPLETE,
    },
    {
      slug: "postgres-migration-reviewer",
      name: "Postgres Migration Reviewer",
      summary:
        "Checks SQL and Prisma migrations for table-locking operations, missing indexes, and destructive drops.",
      description: `## Overview

Reviews database migration files for zero-downtime deployment safety on PostgreSQL.`,
      categorySlug: "data-analysis",
      tags: ["postgresql", "prisma", "migrations", "sql"],
      listingType: ListingType.EXTERNAL,
      maintainerName: "DB Ops Notes",
      maintainerUrl: "https://github.com/example-dbops",
      canonicalSourceUrl:
        "https://github.com/example-dbops/postgres-migration-reviewer",
      sourcePlatform: "GitHub",
      repositoryIdentifier: "example-dbops/postgres-migration-reviewer",
      licenceIdentifier: "MIT",
      licenceUrl: "https://opensource.org/licenses/MIT",
      licenceStatus: "VERIFIED",
      supportedAgents: ["Claude Code", "Cursor"],
      declaredPermissions: ["read:migrations"],
      dependencies: [],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.SECURITY_APPROVED,
      featured: false,
      outboundClicks: 51,
      versionLabel: "2.0.1",
      sourceCommitOrRelease: "v2.0.1",
      scanCompleteness: ScanCompleteness.COMPLETE,
    },
    // Non-eligible fixtures (must NEVER appear in public catalogue)
    {
      slug: "fixture-flagged-skill-hidden",
      name: "Flagged Skill (Hidden Fixture)",
      summary:
        "Local fixture verifying that flagged skills under human review are excluded from public discovery.",
      description: "Must not be visible in the public catalogue.",
      categorySlug: "devops-automation",
      tags: ["fixture"],
      listingType: ListingType.NATIVE,
      maintainerName: "Local Fixture Creator",
      maintainerUrl: null,
      canonicalSourceUrl: null,
      sourcePlatform: "Memularity Skills",
      repositoryIdentifier: null,
      licenceIdentifier: "MIT",
      licenceUrl: null,
      licenceStatus: "UNKNOWN",
      supportedAgents: ["Claude Code"],
      declaredPermissions: [],
      dependencies: [],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.FLAGGED_NEEDS_REVIEW,
      featured: false,
      outboundClicks: 0,
      versionLabel: "0.1.0",
      sourceCommitOrRelease: null,
      scanCompleteness: ScanCompleteness.COMPLETE,
    },
    {
      slug: "fixture-incomplete-scan-hidden",
      name: "Incomplete Scan Skill (Hidden Fixture)",
      summary:
        "Local fixture verifying that incomplete scans fail closed and are excluded from public discovery.",
      description: "Must not be visible in the public catalogue.",
      categorySlug: "devops-automation",
      tags: ["fixture"],
      listingType: ListingType.EXTERNAL,
      maintainerName: "Fixture Org",
      maintainerUrl: null,
      canonicalSourceUrl: "https://github.com/example-org/incomplete-scan",
      sourcePlatform: "GitHub",
      repositoryIdentifier: "example-org/incomplete-scan",
      licenceIdentifier: "MIT",
      licenceUrl: null,
      licenceStatus: "UNKNOWN",
      supportedAgents: ["Codex CLI"],
      declaredPermissions: [],
      dependencies: [],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: SecurityStatus.SCAN_INCOMPLETE,
      featured: false,
      outboundClicks: 0,
      versionLabel: "0.1.0",
      sourceCommitOrRelease: "abc1234",
      scanCompleteness: ScanCompleteness.INCOMPLETE,
    },
  ];

  for (const item of fixtureSkills) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing category for slug ${item.categorySlug}`);
    }

    const skill = await prisma.skill.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        summary: item.summary,
        description: item.description,
        categoryId,
        tagsJson: JSON.stringify(item.tags),
        listingType: item.listingType,
        maintainerName: item.maintainerName,
        maintainerUrl: item.maintainerUrl,
        canonicalSourceUrl: item.canonicalSourceUrl,
        sourcePlatform: item.sourcePlatform,
        repositoryIdentifier: item.repositoryIdentifier,
        licenceIdentifier: item.licenceIdentifier,
        licenceUrl: item.licenceUrl,
        licenceStatus: item.licenceStatus,
        supportedAgentsJson: JSON.stringify(item.supportedAgents),
        declaredPermissionsJson: JSON.stringify(item.declaredPermissions),
        dependenciesJson: JSON.stringify(item.dependencies),
        publicationStatus: item.publicationStatus,
        securityStatus: item.securityStatus,
        featured: item.featured,
        outboundClicks: item.outboundClicks,
        isLocalFixture: true,
        publishedAt:
          item.publicationStatus === PublicationStatus.PUBLISHED
            ? new Date()
            : null,
      },
      create: {
        slug: item.slug,
        name: item.name,
        summary: item.summary,
        description: item.description,
        categoryId,
        tagsJson: JSON.stringify(item.tags),
        listingType: item.listingType,
        creatorUserId: fixtureUser.id,
        maintainerName: item.maintainerName,
        maintainerUrl: item.maintainerUrl,
        canonicalSourceUrl: item.canonicalSourceUrl,
        sourcePlatform: item.sourcePlatform,
        repositoryIdentifier: item.repositoryIdentifier,
        licenceIdentifier: item.licenceIdentifier,
        licenceUrl: item.licenceUrl,
        licenceStatus: item.licenceStatus,
        supportedAgentsJson: JSON.stringify(item.supportedAgents),
        declaredPermissionsJson: JSON.stringify(item.declaredPermissions),
        dependenciesJson: JSON.stringify(item.dependencies),
        publicationStatus: item.publicationStatus,
        securityStatus: item.securityStatus,
        featured: item.featured,
        outboundClicks: item.outboundClicks,
        isLocalFixture: true,
        publishedAt:
          item.publicationStatus === PublicationStatus.PUBLISHED
            ? new Date()
            : null,
      },
    });

    const contentHash = sha256(`${item.slug}:${item.versionLabel}`);
    const version = await prisma.skillVersion.upsert({
      where: {
        skillId_versionLabel: {
          skillId: skill.id,
          versionLabel: item.versionLabel,
        },
      },
      update: {},
      create: {
        skillId: skill.id,
        versionLabel: item.versionLabel,
        sourceCommitOrRelease: item.sourceCommitOrRelease,
        contentHash,
        manifestPath: "SKILL.md",
        createdByUserId: fixtureUser.id,
        immutable: true,
      },
    });

    const existingScan = await prisma.securityScan.findFirst({
      where: { skillVersionId: version.id },
    });

    if (!existingScan) {
      await prisma.securityScan.create({
        data: {
          skillVersionId: version.id,
          scannerName: "NVIDIA SkillSpector",
          scannerVersion: "fixture-static",
          scanConfiguration: "--format json --no-llm",
          completedAt:
            item.scanCompleteness === ScanCompleteness.COMPLETE
              ? new Date()
              : null,
          exitCode: item.scanCompleteness === ScanCompleteness.COMPLETE ? 0 : 2,
          scanCompleteness: item.scanCompleteness,
          riskScore:
            item.scanCompleteness === ScanCompleteness.COMPLETE ? 5 : null,
          reportHash: sha256(`report:${contentHash}`),
        },
      });
    }
  }

  console.log("Local development fixtures seeded successfully.");
}

main()
  .catch((err) => {
    console.error("Error seeding fixtures:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
