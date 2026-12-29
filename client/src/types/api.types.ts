// ─── Shared TypeScript types for API data ───
import type { UserRole } from "./roles";

export interface User {
  _id?: string;
  id?: string;
  username: string;
  name: string;
  email: string;
  phone?: string;
  builtInRole?: UserRole;
  customRole?: string;
  role?: string;
  permissions: string[];
  isSuperAdmin: boolean;
  assignedShops_id?: string[];
  market_id?: string;
  profile_image?: string;
  address?: string;
  isActive?: boolean;
  status: "invited" | "active" | "disabled";
}

export interface Market {
  id?: string;
  _id?: string;
  name?: string;
  market_name?: string;
  email?: string;
  market_email?: string;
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

export interface Shop {
  _id: string;
  name: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  contact_number?: string;
  contact_email?: string;
  market_id: string;
  isActive?: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}
