export class CustomError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public isOperational = true // Operational errors are expected (e.g., invalid user input)
  ) {
    super(message);
    // Restore prototype chain
    Object.setPrototypeOf(this, CustomError.prototype);
  }
}
