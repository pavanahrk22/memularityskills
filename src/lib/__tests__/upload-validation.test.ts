import { describe, expect, it } from "vitest";
import {
  computeSkillContentHash,
  MAX_NATIVE_FILE_COUNT,
  MAX_NATIVE_FILE_SIZE_BYTES,
  UploadValidationError,
  validateNativeSkillFiles,
} from "../upload-validation";

describe("validateNativeSkillFiles", () => {
  it("accepts all allowed inert text/script extensions with root SKILL.md", () => {
    const files = validateNativeSkillFiles([
      { relativePath: "SKILL.md", content: "# Skill" },
      { relativePath: "notes.txt", content: "notes" },
      { relativePath: "config.json", content: "{}" },
      { relativePath: "manifest.yaml", content: "name: test" },
      { relativePath: "alt.yml", content: "name: test" },
      { relativePath: "scripts/run.py", content: "print('inert')" },
      { relativePath: "scripts/helper.js", content: "console.log(1)" },
      { relativePath: "scripts/helper.ts", content: "export const x = 1;" },
      { relativePath: "scripts/setup.sh", content: "echo ok" },
      { relativePath: "scripts/setup.bash", content: "echo ok" },
    ]);
    expect(files).toHaveLength(10);
  });

  it("rejects path traversal, absolute paths, dot-files, and disallowed extensions", () => {
    expect(() =>
      validateNativeSkillFiles([
        { relativePath: "SKILL.md", content: "# Skill" },
        { relativePath: "../secret.py", content: "x" },
      ])
    ).toThrow(UploadValidationError);

    expect(() =>
      validateNativeSkillFiles([
        { relativePath: "SKILL.md", content: "# Skill" },
        { relativePath: "/etc/passwd.txt", content: "x" },
      ])
    ).toThrow(UploadValidationError);

    expect(() =>
      validateNativeSkillFiles([
        { relativePath: "SKILL.md", content: "# Skill" },
        { relativePath: ".git/config.txt", content: "x" },
      ])
    ).toThrow(UploadValidationError);

    expect(() =>
      validateNativeSkillFiles([
        { relativePath: "SKILL.md", content: "# Skill" },
        { relativePath: "bin/payload.exe", content: "x" },
      ])
    ).toThrow(UploadValidationError);
  });

  it("rejects null bytes, oversized files, missing SKILL.md, and excess file count", () => {
    expect(() =>
      validateNativeSkillFiles([
        { relativePath: "SKILL.md", content: "# Skill\0binary" },
      ])
    ).toThrow(UploadValidationError);

    expect(() =>
      validateNativeSkillFiles([{ relativePath: "README.md", content: "# Hi" }])
    ).toThrow(UploadValidationError);

    expect(() =>
      validateNativeSkillFiles([
        {
          relativePath: "SKILL.md",
          content: "a".repeat(MAX_NATIVE_FILE_SIZE_BYTES + 1),
        },
      ])
    ).toThrow(UploadValidationError);

    const tooMany = [
      { relativePath: "SKILL.md", content: "# Skill" },
      ...Array.from({ length: MAX_NATIVE_FILE_COUNT }, (_, i) => ({
        relativePath: `f${i}.txt`,
        content: "ok",
      })),
    ];
    expect(() => validateNativeSkillFiles(tooMany)).toThrow(
      UploadValidationError
    );
  });

  it("computes deterministic content hashes independent of input order", () => {
    const h1 = computeSkillContentHash([
      { relativePath: "SKILL.md", content: "# A" },
      { relativePath: "b.py", content: "print(1)" },
    ]);
    const h2 = computeSkillContentHash([
      { relativePath: "b.py", content: "print(1)" },
      { relativePath: "SKILL.md", content: "# A" },
    ]);
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
