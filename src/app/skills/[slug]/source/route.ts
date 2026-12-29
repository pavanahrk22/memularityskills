import { NextResponse } from "next/server";
import { ListingType, PublicationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  PUBLIC_ELIGIBLE_SECURITY_STATUSES,
  isSafeCanonicalExternalUrl,
} from "@/lib/security-gates";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;

  const skill = await prisma.skill.findFirst({
    where: {
      slug,
      listingType: ListingType.EXTERNAL,
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: { in: [...PUBLIC_ELIGIBLE_SECURITY_STATUSES] },
    },
    select: {
      id: true,
      canonicalSourceUrl: true,
    },
  });

  if (!skill || !isSafeCanonicalExternalUrl(skill.canonicalSourceUrl)) {
    return NextResponse.json(
      { error: "Canonical external source not found or unavailable." },
      { status: 404 }
    );
  }

  await prisma.skill.update({
    where: { id: skill.id },
    data: { outboundClicks: { increment: 1 } },
  });

  return NextResponse.redirect(skill.canonicalSourceUrl!, { status: 302 });
}
