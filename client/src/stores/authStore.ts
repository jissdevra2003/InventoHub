import { create } from "zustand";
import api from "@/lib/api";
import type { Market, User } from "@/types/api.types";

interface UpdateProfileData {
  username?: string;
  name?: string;
  phone?: string;
  address?: string;
  profile_image?: string;
}

interface UpdateMarketData {
  market_name?: string;
  market_phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  gstNumber?: string;
  industryType?: string;
  currency?: string;
  timezone?: string;
}

interface AuthState {
  user: User | null;
  market: Market | null;
  isLoading: boolean;

  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchUser: () => Promise<void>;
  updateProfile: (data: UpdateProfileData) => Promise<void>;
  updateMarket: (data: UpdateMarketData) => Promise<void>;
}

const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  market: null,
  isLoading: true,

  login: async (email, password) => {
    const res = await api.post("/api/users/login", { email, password });
    const { token, user, market } = res.data.data;
    if (token) {
      localStorage.setItem("token", token);
    }
    set({ user, market: market ?? null });
  },

  logout: async () => {
    try {
      await api.post("/api/users/logout");
    } finally {
      localStorage.removeItem("token");
      set({ user: null, market: null });
    }
  },

  fetchUser: async () => {
    try {
      const res = await api.get("/api/users/me");
      set({
        user: res.data.data.user,
        market: res.data.data.market ?? null,
        isLoading: false,
      });
    } catch {
      localStorage.removeItem("token");
      set({ user: null, market: null, isLoading: false });
    }
  },

  updateProfile: async (data: UpdateProfileData) => {
    const res = await api.patch("/api/users/update-me", data);
    const updatedFields = res.data.data.user;
    const currentUser = get().user;
    if (currentUser) {
      set({ user: { ...currentUser, ...updatedFields } });
    }
  },

  updateMarket: async (data: UpdateMarketData) => {
    const res = await api.patch("/api/market/profile", data);
    const updated = res.data.data;
    set({
      market: {
        ...(get().market || {}),
        ...updated,
        id: updated._id,
        name: updated.market_name,
        email: updated.market_email,
      },
    });
  },
}));

export default useAuthStore;
