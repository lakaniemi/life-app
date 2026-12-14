// `field` is the JSON field name.
export type FieldError = { field: string; rule: string };

// `message` is for developers and is never shown; copy is picked by `code`.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: FieldError[];

  constructor(
    status: number,
    code: string,
    message: string,
    fields: FieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

// No response at all, including a timeout.
export class NetworkError extends Error {
  readonly timedOut: boolean;

  constructor(message: string, { timedOut = false } = {}) {
    super(message);
    this.name = "NetworkError";
    this.timedOut = timedOut;
  }
}
