export class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}
export const notFound = (what = 'That item') => new ApiError(404, 'NOT_FOUND', `${what} does not exist or is private.`);

/** Parse with a Zod schema, or answer 400 naming the first field that is wrong. */
export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new ApiError(400, 'INVALID_INPUT', issue.message, { field: issue.path.join('.') });
}
