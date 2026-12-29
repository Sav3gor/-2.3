import { defineStore } from 'pinia';
import { api, session } from '../services/secureApi.js';
export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, ready: false }),
  getters: { authenticated: (state) => Boolean(state.user) },
  actions: {
    reset() {
      session.clear();
      this.user = null;
    },
    async restore() {
      try {
        if (session.get()) this.user = await api('/auth/me');
      } catch (error) {
        if (error.status === 401) this.reset();
        else throw error;
      } finally {
        this.ready = true;
      }
    },
    async authenticate(mode, email, password) {
      const { token, user } = await api(`/auth/${mode}`, 'POST', {
        email,
        password,
      });
      session.set(token);
      this.user = user;
    },
    async logout() {
      try {
        await api('/auth/logout', 'POST');
      } catch (error) {
        if (error.status !== 401) throw error;
      }
      this.reset();
    },
  },
});
