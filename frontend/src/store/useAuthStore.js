import { create } from 'zustand';
import api from '../api/axios';

const useAuthStore = create((set) => ({
  user: null,
  token: localStorage.getItem('swiggy_token') || null,
  isLoading: false,
  error: null,

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post('/auth/login', { email, password });
      const { token, user } = res.data; 
      
      localStorage.setItem('swiggy_token', token);
      set({ user, token, isLoading: false });
      return true;
    } catch (err) {
      set({ error: err.response?.data?.message || err.message, isLoading: false });
      return false;
    }
  },

  register: async (name, email, password, role = 'user') => {
    set({ isLoading: true, error: null });
    try {
      await api.post('/auth/register', { name, email, password, role });
      set({ isLoading: false });
      return true;
    } catch (err) {
      set({ error: err.response?.data?.message || err.message, isLoading: false });
      return false;
    }
  },

  logout: () => {
    localStorage.removeItem('swiggy_token');
    set({ user: null, token: null });
  },

  checkAuth: async () => {
    const token = localStorage.getItem('swiggy_token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        set({ user: { id: payload.id, role: payload.role || 'user', name: payload.name }, token });
      } catch (e) {
        localStorage.removeItem('swiggy_token');
        set({ user: null, token: null });
      }
    }
  }
}));

export default useAuthStore;
