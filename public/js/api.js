// All talking to the server goes through here, so every failure becomes a sentence a person can read.

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

let onSignedOut = () => {};
export const setSignedOutHandler = (fn) => { onSignedOut = fn; };

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  if (res.status === 204) return null;
  let data = null;
  try {
    data = await res.json();
  } catch {
    // A reply that is not JSON falls through to the generic sentence below.
  }
  if (!res.ok) {
    // A signed-out session on any screen but the sign-in form sends the user back to sign in.
    if (res.status === 401 && !path.startsWith('/auth/')) onSignedOut();
    throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', res.status);
  }
  return data;
}

export const messageOf = (error) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
