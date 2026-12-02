import { create } from 'zustand';
import Cookies from 'js-cookie';
import { api } from '@/lib/api';

interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'root' | 'gestor' | 'gestor_operacional' | 'cidadao';
  whatsappNotifications?: boolean;
}

interface AuthState {
  user: User | null;
  login: (user: User) => void;
  updateUser: (partial: Partial<User>) => void;
  logout: () => void;
  init: () => void;
}

const getCookieOptions = (): Cookies.CookieAttributes => ({
  expires: 1,
  sameSite: 'lax',
  secure: typeof window !== 'undefined' && window.location.protocol === 'https:',
});

export const useAuthStore = create<AuthState>((set) => ({
  user: null,

  login: (user) => {
    const opts = getCookieOptions();
    Cookies.set('user', JSON.stringify(user), opts);
    Cookies.set('userRole', user.role, opts);
    set({ user });
  },

  updateUser: (partial) => {
    set((state) => {
      if (!state.user) return state;
      const updated = { ...state.user, ...partial };
      Cookies.set('user', JSON.stringify(updated), getCookieOptions());
      return { user: updated };
    });
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      console.error(e);
    }
    Cookies.remove('user');
    Cookies.remove('userRole');
    set({ user: null });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  },

  init: () => {
    const userStr = Cookies.get('user');
    if (userStr) {
      try {
        set({ user: JSON.parse(userStr) });
      } catch (e) {
        Cookies.remove('user');
        Cookies.remove('userRole');
        return;
      }

      // Valida e sincroniza o perfil real com o servidor (via cookie HttpOnly)
      api
        .get('/auth/me')
        .then((res) => {
          const serverUser = res.data?.user;
          if (serverUser) {
            const normalized: User = {
              ...serverUser,
              role: typeof serverUser.role === 'string' ? serverUser.role.toLowerCase() : serverUser.role,
            };
            const opts = getCookieOptions();
            Cookies.set('user', JSON.stringify(normalized), opts);
            Cookies.set('userRole', normalized.role, opts);
            set({ user: normalized });
          }
        })
        .catch((err) => {
          if (err?.response?.status === 401) {
            Cookies.remove('user');
            Cookies.remove('userRole');
            set({ user: null });
          }
        });
    }
  },
}));

// Listener for 401 Unauthorized
if (typeof window !== 'undefined') {
  window.addEventListener('auth-unauthorized', () => {
    useAuthStore.getState().logout();
  });
}
