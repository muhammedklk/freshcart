export function sendSuccess(res, { statusCode = 200, message = 'Success', data = null, pagination = undefined } = {}) {
  const payload = {
    success: true,
    message,
    data,
  };
  if (pagination) {
    payload.pagination = pagination;
  }
  return res.status(statusCode).json(payload);
}

export function sendError(res, { statusCode = 500, message = 'Internal server error', errors = undefined } = {}) {
  const payload = {
    success: false,
    message,
  };
  if (errors) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}

