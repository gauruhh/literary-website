/** Generous for people, finite for scripts. Kept apart from the schema: the form needs no zod. */
export const LIMITS = { name: 100, email: 254, message: 5000 } as const;
