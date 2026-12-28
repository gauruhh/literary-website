/**
 * A visitor who has already answered the cookie question with "Essential only": what everyone is
 * after their first page. The banner lies over the lower edge of a page until then, which these
 * journeys are not about; e2e/consent.spec.ts tests it, analytics.spec.ts tests an agreement, and
 * both begin without an answer.
 */
export const ANSWERED = {
  cookies: [
    {
      name: "cookie-choice",
      value: "essential",
      domain: "127.0.0.1",
      path: "/",
      expires: Math.floor(Date.now() / 1000) + 86_400,
      httpOnly: false,
      secure: false,
      sameSite: "Lax" as const,
    },
  ],
  origins: [],
};
