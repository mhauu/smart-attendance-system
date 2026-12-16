import { create } from 'zustand';
import { User } from '../types';
import api from '../api/client';
import { clearSession, isIdle, readStudentSession, saveLogin } from './studentSession';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
}

// Không hiển thị lại trang cá nhân khi mở trình duyệt sau lúc hết hạn.
const cachedUser: User | null = JSON.parse(localStorage.getItem('user') || 'null');
if (cachedUser?.role === 'STUDENT' && (!readStudentSession() || isIdle())) {
  clearSession(isIdle());
}

export const useAuthStore = create<AuthState>((set) => ({
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  token: localStorage.getItem('token'),
  isLoading: false,

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/auth/login', { email, password });
      const { user, accessToken } = res.data.data;
      saveLogin(user, res.data.data);
      set({ user, token: accessToken, isLoading: false });
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    const token = localStorage.getItem('token');
    const startedAt = readStudentSession()?.startedAt;
    try {
      await api.post('/auth/logout', null, { timeout: 5000 });
    } catch {
      // Ignore error on logout
    } finally {
      if (localStorage.getItem('token') === token ||
          (startedAt && readStudentSession()?.startedAt === startedAt)) {
        clearSession();
        set({ user: null, token: null });
      }
    }
  },

  loadUser: async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await api.get('/auth/me');
      if (localStorage.getItem('token') !== token) return;
      const user = res.data.data;
      localStorage.setItem('user', JSON.stringify(user));
      set({ user });
    } catch {
      if (localStorage.getItem('token') !== token) return;
      clearSession();
      set({ user: null, token: null });
    }
  },
}));
