import { configureStore, createSlice } from '@reduxjs/toolkit';

const readTheme = () => {
  try {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
  } catch { /* storage blocked */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

// The access token lives only in memory; the refresh token is an httpOnly cookie.
const auth = createSlice({
  name: 'auth',
  initialState: { status: 'loading', token: null, user: null },
  reducers: {
    signedIn: (_s, { payload }) => ({ status: 'ready', token: payload.accessToken, user: payload.user }),
    signedOut: () => ({ status: 'ready', token: null, user: null }),
  },
});

let nextToast = 1;
const ui = createSlice({
  name: 'ui',
  initialState: { theme: readTheme(), toasts: [] },
  reducers: {
    toggleTheme: (s) => { s.theme = s.theme === 'dark' ? 'light' : 'dark'; },
    toastAdded: {
      reducer: (s, { payload }) => { s.toasts.push(payload); },
      prepare: (message, type = 'success') => ({ payload: { id: nextToast++, message, type } }),
    },
    toastRemoved: (s, { payload }) => { s.toasts = s.toasts.filter((t) => t.id !== payload); },
  },
});

export const { signedIn, signedOut } = auth.actions;
export const { toggleTheme, toastAdded, toastRemoved } = ui.actions;
export const store = configureStore({ reducer: { auth: auth.reducer, ui: ui.reducer } });
