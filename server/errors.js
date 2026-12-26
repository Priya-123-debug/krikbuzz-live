// An error that is safe to show to the user, with its HTTP status.
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
