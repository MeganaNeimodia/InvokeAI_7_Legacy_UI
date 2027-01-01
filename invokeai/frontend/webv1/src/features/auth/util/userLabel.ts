type IdentifiedUser = { user_id: string; username?: string | null; email?: string | null };

/** The name an account is shown under. An account has a username, an email, or both. */
export const getUserLabel = (user: IdentifiedUser): string => user.username || user.email || user.user_id;
