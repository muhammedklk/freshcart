import { API_CONFIG } from '../config/api.js';
import { apiRequest, getAccessToken } from './apiClient.js';
import { readStorage, writeStorage } from './storage.js';

const PROFILE_KEY = 'freshcart-profile';
const ADDRESSES_KEY = 'freshcart-addresses';

export const userService = {
  getProfile() {
    return readStorage(PROFILE_KEY, { name: 'FreshCart neighbour', phone: '', email: '' });
  },
  async fetchProfile() {
    if (API_CONFIG.useMock || !getAccessToken()) return this.getProfile();
    const user = await apiRequest(API_CONFIG.endpoints.users);
    if (user) {
      const next = { name: user.name, phone: user.phone || '', email: user.email };
      writeStorage(PROFILE_KEY, next);
      return next;
    }
    return this.getProfile();
  },
  async updateProfile(profile) {
    writeStorage(PROFILE_KEY, profile);
    if (!API_CONFIG.useMock && getAccessToken()) {
      return apiRequest(API_CONFIG.endpoints.users, { method: 'PUT', body: JSON.stringify(profile) });
    }
    return profile;
  },
};

export const addressService = {
  listAddresses() {
    return readStorage(ADDRESSES_KEY, []);
  },
  async fetchAddresses() {
    if (API_CONFIG.useMock || !getAccessToken()) return this.listAddresses();
    const list = await apiRequest(API_CONFIG.endpoints.addresses);
    if (Array.isArray(list)) {
      writeStorage(ADDRESSES_KEY, list);
      return list;
    }
    return this.listAddresses();
  },
  async saveAddress(address) {
    const current = this.listAddresses();
    const id = address.id || `addr-${Date.now().toString(36)}`;
    const nextAddress = { ...address, id };
    if (!API_CONFIG.useMock && getAccessToken()) {
      const serverList = await apiRequest(API_CONFIG.endpoints.addresses, {
        method: 'POST',
        body: JSON.stringify(nextAddress),
      });
      if (Array.isArray(serverList)) {
        writeStorage(ADDRESSES_KEY, serverList);
        return serverList;
      }
    }

    const exists = current.some((a) => a.id === id);
    let next = exists ? current.map((a) => (a.id === id ? nextAddress : a)) : [nextAddress, ...current];
    if (nextAddress.isDefault || next.length === 1) {
      next = next.map((a) => ({ ...a, isDefault: a.id === id }));
    }
    writeStorage(ADDRESSES_KEY, next);
    return next;
  },
  async deleteAddress(id) {
    if (!API_CONFIG.useMock && getAccessToken()) {
      const serverList = await apiRequest(`${API_CONFIG.endpoints.addresses}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (Array.isArray(serverList)) {
        writeStorage(ADDRESSES_KEY, serverList);
        return serverList;
      }
    }
    let next = this.listAddresses().filter((a) => a.id !== id);
    if (next.length && !next.some((a) => a.isDefault)) {
      next[0] = { ...next[0], isDefault: true };
    }
    writeStorage(ADDRESSES_KEY, next);
    return next;
  },
  async setDefaultAddress(id) {
    if (!API_CONFIG.useMock && getAccessToken()) {
      const serverList = await apiRequest(`${API_CONFIG.endpoints.addresses}/${encodeURIComponent(id)}/default`, {
        method: 'PATCH',
      });
      if (Array.isArray(serverList)) {
        writeStorage(ADDRESSES_KEY, serverList);
        return serverList;
      }
    }
    const next = this.listAddresses().map((a) => ({ ...a, isDefault: a.id === id }));
    writeStorage(ADDRESSES_KEY, next);
    return next;
  },
};
