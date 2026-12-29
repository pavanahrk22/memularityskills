export class CsrfError extends Error {
  constructor(message = "Cross-origin state-changing request rejected.") {
    super(message);
    this.name = "CsrfError";
  }
}

/**
 * Verifies that state-changing requests originate from the same host.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (!origin) {
    // Allow same-origin non-browser test clients only if no Origin header is sent,
    // while rejecting any mismatched Origin header.
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new CsrfError("Invalid Origin header.");
  }

  if (host && originHost !== host) {
    throw new CsrfError();
  }
}
