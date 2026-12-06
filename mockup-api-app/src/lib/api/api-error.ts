/** Base of the problem type URIs sent by the server (RFC 9457), e.g. `.../problems/validation-error`. */
const PROBLEM_TYPE_BASE = "https://mockupapi.darvybm.com/problems/";

/** Problem type used when the request never reached the server or its answer was unreadable. */
export const NETWORK_ERROR = "network-error";

export interface FieldError {
  /** Path of the invalid field, such as `username` or `settings.defaultDelayMs`. */
  field: string;
  message: string;
}

interface ProblemBody {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errors?: FieldError[];
}

/** A failed API call, built from the server's problem details. */
export class ApiError extends Error {
  override readonly name = "ApiError";

  readonly status: number;
  /** Short problem type, e.g. `invalid-credentials`, `validation-error` or `not-found`. */
  readonly type: string;
  readonly title: string;
  readonly detail: string | undefined;
  readonly fieldErrors: readonly FieldError[];

  constructor(status: number, problem: ProblemBody = {}) {
    const title = problem.title ?? "Request failed";
    super(problem.detail ?? title);
    this.status = status;
    this.type = shortType(problem.type, status);
    this.title = title;
    this.detail = problem.detail;
    this.fieldErrors = Array.isArray(problem.errors) ? problem.errors : [];
  }

  static fromResponse(response: Response, body: unknown): ApiError {
    return new ApiError(response.status, isProblemBody(body) ? body : {});
  }

  static network(cause: unknown): ApiError {
    const error = new ApiError(0, {
      type: NETWORK_ERROR,
      title: "Network error",
      detail: "The server could not be reached.",
    });
    error.cause = cause;
    return error;
  }

  is(type: string): boolean {
    return this.type === type;
  }
}

function shortType(type: string | undefined, status: number): string {
  if (!type || type === "about:blank") {
    return `http-${status}`;
  }
  return type.startsWith(PROBLEM_TYPE_BASE) ? type.slice(PROBLEM_TYPE_BASE.length) : type;
}

function isProblemBody(body: unknown): body is ProblemBody {
  return typeof body === "object" && body !== null;
}
