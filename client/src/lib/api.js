const BASE = '/api/v1';
let accessToken = null;
let refreshing = null;
let onSignedOut = () => {};

export const setAccessToken = (token) => { accessToken = token; };
export const whenSignedOut = (fn) => { onSignedOut = fn; };

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message ?? 'Kadam could not reach its server. Check your connection, then try again.');
    this.status = status;
    this.code = body?.code ?? 'NETWORK';
    this.field = body?.field;
    this.retryAfter = body?.retryAfter;
    this.reference = body?.reference;
    this.activityId = body?.activityId;
  }
}

async function send(path, { method = 'GET', body, signal, headers } = {}) {
  const isForm = body instanceof FormData;
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      signal,
      credentials: 'same-origin',
      headers: {
        'x-tz-offset': String(new Date().getTimezoneOffset()),
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
        ...(body && !isForm && { 'content-type': 'application/json' }),
        ...headers,
      },
      body: isForm ? body : body && JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0);
  }
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => null))?.error);
  return res;
}

/** The refresh cookie works once, so simultaneous callers share one request. */
export function refreshSession() {
  refreshing ??= send('/auth/refresh', { method: 'POST' })
    .then((r) => r.json())
    .then((session) => { accessToken = session.accessToken; return session; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function request(path, options) {
  try {
    return await send(path, options);
  } catch (err) {
    if (err.status !== 401 || path.startsWith('/auth/')) throw err;
    try {
      await refreshSession();
    } catch (failed) {
      if (failed.status === 401) onSignedOut();
      throw failed;
    }
    return send(path, options);
  }
}

export async function api(path, options) {
  const res = await request(path, options);
  return res.status === 204 ? null : res.json();
}

/** Sends a companion message and reports each piece of the reply as it arrives. */
export async function streamMessage(message, { onText, signal }) {
  const res = await request('/companion/messages', { method: 'POST', body: { message, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, signal });
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new ApiError(0);
    buffer += value;
    const events = buffer.split('\n\n');
    buffer = events.pop();
    for (const event of events) {
      const name = event.match(/^event: (.*)$/m)?.[1];
      const data = JSON.parse(event.match(/^data: (.*)$/m)[1]);
      if (name === 'text') onText(data.text);
      if (name === 'done') return data;
    }
  }
}
