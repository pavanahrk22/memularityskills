import { prisma } from "./prisma";

export type AnalyticsEventType =
  | "SEARCH_QUERY"
  | "DETAIL_VIEW"
  | "OUTBOUND_CLICK"
  | "API_SKILL_FETCH";

export async function recordAnalyticsEvent(input: {
  eventType: AnalyticsEventType;
  skillId?: string;
  query?: string;
  resultCount?: number;
}) {
  try {
    await prisma.analyticsEvent.create({
      data: {
        eventType: input.eventType,
        skillId: input.skillId ?? null,
        query: input.query ? input.query.slice(0, 200) : null,
        resultCount: input.resultCount ?? null,
      },
    });
  } catch {
    // Analytics must never break primary request paths
  }
}
