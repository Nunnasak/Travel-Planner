export interface PasswordResetRepository {
  /** Replaces any earlier reset tokens of the user with this one. */
  replaceForUser(data: { userId: number; tokenHash: string; expiresAt: Date }): Promise<void>;
  findValidUserId(tokenHash: string): Promise<number | null>;
  /**
   * In one transaction: uses up the token, sets the new password and ends every session of the user.
   * Returns false when the token was already used or has expired.
   */
  completeReset(tokenHash: string, passwordHash: string): Promise<boolean>;
  deleteExpired(): Promise<void>;
}
