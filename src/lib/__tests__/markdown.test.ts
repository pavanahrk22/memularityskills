import { describe, expect, it } from "vitest";
import { renderSafeMarkdown } from "../markdown";

describe("renderSafeMarkdown", () => {
  it("strips script tags, event handlers, and javascript: links", () => {
    const malicious = [
      "# Title",
      "<script>alert('xss')</script>",
      '<img src=x onerror="alert(1)" />',
      "[click me](javascript:alert(1))",
    ].join("\n\n");

    const html = renderSafeMarkdown(malicious);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("<h1>Title</h1>");
  });

  it("preserves safe links with noopener noreferrer nofollow", () => {
    const md = "See [docs](https://example.com/docs) for details.";
    const html = renderSafeMarkdown(md);
    expect(html).toContain('href="https://example.com/docs"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });
});
