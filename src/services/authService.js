import { API_CONFIG } from '../config/api.js';
import { apiRequest, getAccessToken, setAccessToken } from './apiClient.js';
import { readStorage, writeStorage } from './storage.js';

const USERS_KEY = 'freshcart-demo-users';
const SESSION_KEY = 'freshcart-demo-session';
const SESSION_HINT_KEY = 'freshcart-has-session';

function markSessionHint(active) {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Auth service: uses real JWT + HTTP-only refresh cookie endpoints when VITE_API_BASE_URL is configured,
 * and preserves offline demo behavior when VITE_USE_MOCK_API is true.
 */
export const authService = {
  hasSessionHint() {
    try {
      return localStorage.getItem(SESSION_HINT_KEY) === '1';
    } catch {
      return false;
    }
  },

  getSession() {
    if (!API_CONFIG.useMock && !getAccessToken()) return null;
    return readStorage(SESSION_KEY, null);
  },

  async fetchMe() {
    if (API_CONFIG.useMock) return this.getSession();
    try {
      const user = await apiRequest(API_CONFIG.endpoints.auth.me);
      if (user) {
        writeStorage(SESSION_KEY, user);
        markSessionHint(true);
      } else {
        markSessionHint(false);
      }
      return user;
    } catch {
      markSessionHint(false);
      return null;
    }
  },

  async login({ email, password }) {
    if (!API_CONFIG.useMock) {
      const data = await apiRequest(API_CONFIG.endpoints.auth.login, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (data?.accessToken) setAccessToken(data.accessToken);
      if (data?.user) {
        writeStorage(SESSION_KEY, data.user);
        markSessionHint(true);
      }
      return data?.user || data;
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) throw new Error('Email and password are required.');

    const users = readStorage(USERS_KEY, []);
    const existing = users.find((u) => u.email === cleanEmail);
    if (existing && existing.password !== password) {
      throw new Error('Incorrect password for this demo account.');
    }
    const user = existing
      ? { id: existing.id, name: existing.name, email: existing.email, phone: existing.phone || '', role: 'customer' }
      : { id: `usr-${Date.now().toString(36)}`, name: cleanEmail.split('@')[0], email: cleanEmail, phone: '', role: 'customer' };

    if (!existing) {
      writeStorage(USERS_KEY, [...users, { ...user, password }]);
    }
    writeStorage(SESSION_KEY, user);
    return user;
  },

  async register({ name, email, phone = '', password }) {
    if (!API_CONFIG.useMock) {
      const data = await apiRequest(API_CONFIG.endpoints.auth.register, {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, password }),
      });
      if (data?.accessToken) setAccessToken(data.accessToken);
      if (data?.user) {
        writeStorage(SESSION_KEY, data.user);
        markSessionHint(true);
      }
      return data?.user || data;
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!name?.trim() || !cleanEmail || !password || password.length < 6) {
      throw new Error('Please fill in your name, email, and a password (6+ characters).');
    }
    const users = readStorage(USERS_KEY, []);
    if (users.some((u) => u.email === cleanEmail)) {
      throw new Error('A demo account with this email already exists.');
    }
    const user = { id: `usr-${Date.now().toString(36)}`, name: name.trim(), email: cleanEmail, phone: phone.trim(), role: 'customer' };
    writeStorage(USERS_KEY, [...users, { ...user, password }]);
    writeStorage(SESSION_KEY, user);
    return user;
  },

  async forgotPassword({ email }) {
    if (!API_CONFIG.useMock) {
      return apiRequest(API_CONFIG.endpoints.auth.forgotPassword, {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    }
    if (!/^\S+@\S+\.\S+$/.test(String(email || '').trim())) {
      throw new Error('Please enter a valid email address.');
    }
    return { ok: true, message: 'Demo password reset instructions prepared (no email is sent in offline demo mode).' };
  },

  async logout() {
    if (!API_CONFIG.useMock) {
      try {
        await apiRequest(API_CONFIG.endpoints.auth.logout, { method: 'POST' });
      } catch {
        // Ignore network failure on logout
      }
      setAccessToken('');
    }
    try {
      localStorage.removeItem(SESSION_KEY);
      markSessionHint(false);
    } catch {
      // Ignore storage errors
    }
  },
};
