import { DEFAULT_SETTINGS, type AppState } from "./types";
import { quote } from "./pricing";

/** Clearly-labelled DEMO data. Only used when Supabase env vars are absent. */
export function demoSeed(): AppState {
  const now = new Date().toISOString();
  const clientId = "11111111-1111-4111-8111-111111111111";
  const riderId = "22222222-2222-4222-8222-222222222222";
  const mk = (
    n: number, customer: string, drop: string, km: number,
    status: AppState["orders"][number]["status"],
  ) => {
    const q = quote(km, DEFAULT_SETTINGS);
    return {
      id: `33333333-3333-4333-8333-33333333333${n}`,
      code: `DEMO-${n}01`, client_id: clientId,
      rider_id: status === "pending" ? null : riderId,
      customer_name: customer, customer_phone: "9000000000",
      pickup_address: "Sassya Harvests, Bengaluru (DEMO)",
      drop_address: drop, parcel: "Fresh produce box (DEMO)",
      distance_km: km, charge: q.charge, rider_pay: q.riderPay,
      status, otp: "1234", proof_url: null, source: "company" as const,
      created_at: now,
      delivered_at: status === "delivered" ? now : null,
    };
  };
  return {
    settings: { ...DEFAULT_SETTINGS },
    clients: [{
      id: clientId, name: "Sassya Harvests (DEMO)", contact_name: "Demo contact",
      phone: "9000000000", email: "demo@example.com",
      pickup_address: "Sassya Harvests, Bengaluru (DEMO)",
      active: true, created_at: now,
    }],
    riders: [{
      id: riderId, name: "Demo Rider", phone: "9000000001",
      vehicle: "Scooter (DEMO)", verified: true, active: true, created_at: now,
    }],
    orders: [
      mk(1, "Demo Customer A", "Koramangala, Bengaluru", 6, "assigned"),
      mk(2, "Demo Customer B", "Indiranagar, Bengaluru", 9, "pending"),
      mk(3, "Demo Customer C", "HSR Layout, Bengaluru", 5, "delivered"),
    ],
    complaints: [],
  };
}
