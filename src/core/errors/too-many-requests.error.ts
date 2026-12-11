export class TooManyRequestsError extends Error {
  constructor(
    public readonly retryAfterSec: number,
    message = "Too many attempts. Wait a moment and try again.",
  ) {
    super(message);
    this.name = "TooManyRequestsError";
  }
}
