export type OrderStatus =
  | "pending" | "assigned" | "accepted" | "picked_up"
  | "delivered" | "rejected" | "cancelled";

export interface Client {
  id: string; name: string; contact_name: string; phone: string;
  email: string; pickup_address: string; active: boolean; created_at: string;
}
export interface Rider {
  id: string; name: string; phone: string; vehicle: string;
  verified: boolean; active: boolean; created_at: string;
}
export interface Order {
  id: string; code: string; client_id: string | null; rider_id: string | null;
  customer_name: string; customer_phone: string;
  pickup_address: string; drop_address: string; parcel: string;
  distance_km: number; charge: number; rider_pay: number;
  status: OrderStatus; otp: string; proof_url: string | null;
  source: "admin" | "company" | "public";
  created_at: string; delivered_at: string | null;
}
export interface Complaint {
  id: string; order_code: string; client_id: string | null;
  message: string; resolved: boolean; created_at: string;
}
export interface Settings {
  id: string; base_fare: number; per_km: number;
  min_fare: number; rider_share_pct: number;
}
export interface AppState {
  clients: Client[]; riders: Rider[]; orders: Order[];
  complaints: Complaint[]; settings: Settings;
}
export const DEFAULT_SETTINGS: Settings = {
  id: "00000000-0000-0000-0000-000000000001",
  base_fare: 60, per_km: 18, min_fare: 80, rider_share_pct: 70,
};
export const emptyState = (): AppState => ({
  clients: [], riders: [], orders: [], complaints: [],
  settings: { ...DEFAULT_SETTINGS },
});
