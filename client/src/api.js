import axios from 'axios';
import { signedIn, signedOut, store } from './store.js';

const AJAX = { 'X-Requested-With': 'schoolos' };
export const api = axios.create({ baseURL: '/api', headers: AJAX });

api.interceptors.request.use((config) => {
  const { token } = store.getState().auth;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// One refresh at a time, shared by every request that hit an expired token.
let refreshing = null;
export function refreshSession() {
  refreshing ??= (async () => {
    const call = () => axios.post('/api/auth/refresh', null, { headers: AJAX });
    try {
      const { data } = await call().catch(async (error) => {
        if (error.response?.data?.error?.code !== 'REFRESH_RACE') throw error;
        await new Promise((r) => setTimeout(r, 500));
        return call();
      });
      store.dispatch(signedIn(data));
      return data;
    } catch (error) {
      store.dispatch(signedOut());
      throw error;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  const code = response?.data?.error?.code;
  if (code === 'TOKEN_EXPIRED' && !config.retried) {
    config.retried = true;
    await refreshSession();
    return api(config);
  }
  if (code === 'UNAUTHENTICATED' || code === 'SCHOOL_BLOCKED') store.dispatch(signedOut());
  throw error;
});

export function errorText(error) {
  const body = error.response?.data?.error;
  if (!body) return error.response?.data?.message || 'Cannot reach the server';
  if (body.details?.length) return body.details.map((d) => `${d.field.split('.').pop()}: ${d.message}`).join('. ');
  return body.message;
}
