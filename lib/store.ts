import { emptyState, type AppState } from "./types";
import { demoSeed } from "./seed";
import { getSupabase, isSupabaseConfigured } from "./supabaseClient";

/**
 * One data interface, two implementations:
 *  - Supabase (real): Auth + Postgres tables, governed by RLS policies.
 *  - Demo (local): localStorage, clearly labelled in the UI.
 * Stage-1 sync is snapshot upsert (create/update only; no hard deletes in UI).
 * TODO Stage 2: granular per-row mutations + realtime subscriptions.
 */
export interface Store {
  mode: "supabase" | "demo";
  load(): Promise<AppState>;
  save(state: AppState): Promise<void>;
  uploadProof(orderId: string, file: File): Promise<string>;
}

const KEY = "sassya-delivery-demo-v1";

const demoStore: Store = {
  mode: "demo",
  async load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return { ...emptyState(), ...JSON.parse(raw) };
    } catch { /* fall through to seed */ }
    const seed = demoSeed();
    localStorage.setItem(KEY, JSON.stringify(seed));
    return seed;
  },
  async save(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  },
  async uploadProof(_orderId, file) {
    // Demo only: keep a small data URL locally. Real mode uses Storage.
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  },
};

async function upsert(table: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const sb = getSupabase()!;
  const { error } = await sb.from(table).upsert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
}

const supabaseStore: Store = {
  mode: "supabase",
  async load() {
    const sb = getSupabase()!;
    const [clients, riders, orders, complaints, settings] = await Promise.all([
      sb.from("clients").select("*").order("created_at"),
      sb.from("riders").select("*").order("created_at"),
      sb.from("orders").select("*").order("created_at", { ascending: false }),
      sb.from("complaints").select("*").order("created_at", { ascending: false }),
      sb.from("settings").select("*").limit(1),
    ]);
    for (const r of [clients, riders, orders, complaints, settings]) {
      if (r.error) throw new Error(r.error.message);
    }
    const base = emptyState();
    return {
      clients: clients.data ?? [], riders: riders.data ?? [],
      orders: orders.data ?? [], complaints: complaints.data ?? [],
      settings: settings.data?.[0] ?? base.settings,
    } as AppState;
  },
  async save(state) {
    await upsert("settings", [{ ...state.settings }]);
    await upsert("clients", state.clients as unknown as Record<string, unknown>[]);
    await upsert("riders", state.riders as unknown as Record<string, unknown>[]);
    await upsert("orders", state.orders as unknown as Record<string, unknown>[]);
    await upsert("complaints", state.complaints as unknown as Record<string, unknown>[]);
  },
  async uploadProof(orderId, file) {
    const sb = getSupabase()!;
    const path = `${orderId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const { error } = await sb.storage.from("proof-photos").upload(path, file);
    if (error) throw new Error(error.message);
    const { data } = sb.storage.from("proof-photos").getPublicUrl(path);
    return data.publicUrl;
  },
};

export const store: Store = isSupabaseConfigured ? supabaseStore : demoStore;
