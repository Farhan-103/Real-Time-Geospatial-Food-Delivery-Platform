// Use a single HTTP client for all pages and expose only safe API error fields.
import axios from 'axios';
import { settings } from '../config.js';
import { getToken } from '../auth/session.js';
export const api = axios.create({ baseURL: settings.api, timeout: 45000 });
// Attach the current session only to calls to the application API.
function authorize(config) {
  const token = getToken();
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
}
// Strip Axios request internals, including passwords and authorization headers.
export function publicError(error) {
  const body = error.response?.data?.error;
  const message =
    body?.message ??
    (error.response
      ? 'The request failed. Please try again.'
      : 'Cannot reach the server. Check your connection and try again.');
  return Object.assign(new Error(message), {
    status: error.response?.status,
    code: body?.code,
    details: body?.details,
  });
}
// Unwrap ordinary payloads and preserve pagination for list screens.
function unwrap(response) {
  const body = response.data;
  return body?.meta ? body : body?.data;
}
// Ignore late errors from a previous account after a new user logs in.
function reject(error) {
  const safe = publicError(error);
  const token = getToken();
  if (token && error.config?.headers?.Authorization === 'Bearer ' + token) {
    if (safe.status === 401) window.dispatchEvent(new Event('session-expired'));
    if (safe.status === 403 && safe.code === 'PASSWORD_CHANGE_REQUIRED')
      window.dispatchEvent(new Event('change-required'));
  }
  return Promise.reject(safe);
}
api.interceptors.request.use(authorize);
api.interceptors.response.use(unwrap, reject);
