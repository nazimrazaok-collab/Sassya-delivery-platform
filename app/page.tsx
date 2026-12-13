"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Hero3D from "@/components/Hero3D";
import { store } from "@/lib/store";
import { emptyState, type AppState, type Order, type OrderStatus } from "@/lib/types";
import { inr, mapsDirections, mapsSearch, newCode, newOtp, quote, uid } from "@/lib/pricing";

type Tab = "admin" | "company" | "rider" | "book";
const nowIso = () => new Date().toISOString();

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export default function Home() {
  const [state, setState] = useState<AppState>(emptyState());
  const [tab, setTab] = useState<Tab>("admin");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [riderId, setRiderId] = useState("");
  const [trackCode, setTrackCode] = useState("");
  const [bookKm, setBookKm] = useState(6);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    store.load()
      .then((s) => { setState(s); setLoaded(true); })
      .catch((e) => { setError(`Could not load data: ${e.message}. In real mode, sign in first and check RLS/roles.`); setLoaded(true); });
  }, []);

  const update = (next: AppState, message?: string) => {
    setState(next);
    if (message) setMsg(message);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      store.save(next).catch((e) => setError(`Save failed: ${e.message}`));
    }, 350);
  };
  const patchOrder = (id: string, patch: Partial<Order>, message?: string) =>
    update({ ...state, orders: state.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)) }, message);

  const clientName = (id: string | null) =>
    state.clients.find((c) => c.id === id)?.name ?? "Public booking";
  const riderName = (id: string | null) =>
    state.riders.find((r) => r.id === id)?.name ?? "Unassigned";
  const sassya = state.clients.find((c) => c.name.toLowerCase().includes("sassya")) ?? state.clients[0];
  const activeRider = state.riders.find((r) => r.id === riderId) ?? state.riders[0];

  const stats = useMemo(() => {
    const today = new Date().toDateString();
    const delivered = state.orders.filter((o) => o.status === "delivered");
    return {
      today: state.orders.filter((o) => new Date(o.created_at).toDateString() === today).length,
      live: state.orders.filter((o) => ["pending", "assigned", "accepted", "picked_up"].includes(o.status)).length,
      delivered: delivered.length,
      revenue: delivered.reduce((a, o) => a + o.charge, 0),
      riderPay: delivered.reduce((a, o) => a + o.rider_pay, 0),
    };
  }, [state]);

  function makeOrder(input: {
    clientId: string | null; customer: string; phone: string; pickup: string;
    drop: string; parcel: string; km: number; source: Order["source"];
  }): Order {
    const q = quote(input.km, state.settings);
    return {
      id: uid(), code: newCode(), client_id: input.clientId, rider_id: null,
      customer_name: input.customer, customer_phone: input.phone,
      pickup_address: input.pickup, drop_address: input.drop, parcel: input.parcel,
      distance_km: input.km, charge: q.charge, rider_pay: q.riderPay,
      status: "pending", otp: newOtp(), proof_url: null, source: input.source,
      created_at: nowIso(), delivered_at: null,
    };
  }

  const addSassya = () => {
    if (sassya) return;
    update({
      ...state,
      clients: [...state.clients, {
        id: uid(), name: "Sassya Harvests", contact_name: "", phone: "", email: "",
        pickup_address: "Bengaluru", active: true, created_at: nowIso(),
      }],
    }, "Sassya Harvests added. Edit pickup details in Admin → Clients by adding full details.");
  };

  const onCreateOrder = (source: Order["source"]) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const order = makeOrder({
      clientId: source === "public" ? null : String(f.get("client_id") || sassya?.id || "") || null,
      customer: String(f.get("customer") || ""), phone: String(f.get("phone") || ""),
      pickup: String(f.get("pickup") || ""), drop: String(f.get("drop") || ""),
      parcel: String(f.get("parcel") || "Parcel"), km: Number(f.get("km") || 0), source,
    });
    update({ ...state, orders: [order, ...state.orders] },
      `Order ${order.code} created. Charge ${inr(order.charge)}. Customer OTP: ${order.otp} (share with customer only).`);
    e.currentTarget.reset();
  };

  const orderCard = (o: Order, actions?: React.ReactNode) => (
    <div className="order" key={o.id}>
      <div className="row">
        <strong>{o.code}</strong>
        <span className={`pill ${o.status}`}>{o.status.replace("_", " ")}</span>
        <span className="muted">{clientName(o.client_id)} · Rider: {riderName(o.rider_id)}</span>
      </div>
      <div>{o.customer_name} · {o.parcel} · {o.distance_km} km · <strong>{inr(o.charge)}</strong>
        <span className="muted"> (rider {inr(o.rider_pay)})</span></div>
      <div className="muted">Pickup: {o.pickup_address}<br />Drop: {o.drop_address}</div>
      <div className="row">
        <a className="btn alt" target="_blank" rel="noreferrer" href={mapsDirections(o.pickup_address, o.drop_address)}>Google Maps directions</a>
        <a className="btn alt" target="_blank" rel="noreferrer" href={mapsSearch(o.drop_address)}>Search drop</a>
        {o.customer_phone && <a className="btn alt" href={`tel:${o.customer_phone}`}>Call customer</a>}
      </div>
      {o.proof_url && o.proof_url.startsWith("data:") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="proof" src={o.proof_url} alt="Proof of delivery" />
      )}
      {o.proof_url && !o.proof_url.startsWith("data:") && (
        <div><a href={o.proof_url} target="_blank" rel="noreferrer">View proof of delivery</a></div>
      )}
      {actions}
    </div>
  );

  const orderForm = (source: Order["source"], withClient: boolean) => (
    <form onSubmit={onCreateOrder(source)}>
      {withClient && (
        <><label>Client</label>
          <select name="client_id" required defaultValue={sassya?.id ?? ""}>
            {state.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></>
      )}
      <label>Customer name</label><input name="customer" required />
      <label>Customer phone</label><input name="phone" inputMode="tel" required />
      <label>Pickup address</label>
      <input name="pickup" required defaultValue={source !== "public" ? sassya?.pickup_address ?? "" : ""} placeholder="Pickup, Bengaluru" />
      <label>Drop address</label><input name="drop" required placeholder="Area, Bengaluru" />
      <label>Parcel details</label><input name="parcel" defaultValue="Fresh produce box" />
      <label>Distance (km)</label><input name="km" type="number" min="0" step="0.1" defaultValue="6" required />
      <button className="btn" type="submit">Create order</button>
    </form>
  );

  const reportRows = (days: number) => {
    const since = Date.now() - days * 86400000;
    const rows = state.orders.filter((o) => new Date(o.created_at).getTime() >= since);
    const del = rows.filter((o) => o.status === "delivered");
    return {
      orders: rows.length, delivered: del.length,
      revenue: del.reduce((a, o) => a + o.charge, 0),
      riderPay: del.reduce((a, o) => a + o.rider_pay, 0),
    };
  };

  return (
    <main>
      <header className="hero">
        <span className={`badge ${store.mode === "demo" ? "demo" : "live"}`}>
          {store.mode === "demo" ? "DEMO MODE — local data only, not live Supabase" : "LIVE MODE — Supabase connected"}
        </span>
        <h1>Sassya Delivery Platform 🛵</h1>
        <p>Last-mile delivery for Sassya Harvests and Bengaluru businesses — admin, company, rider and public booking in one app.</p>
        <Hero3D />
      </header>

      <div className="wrap">
        {store.mode === "supabase" && (
          <div className="notice ok">Real mode: data is saved in your Supabase project. <Link href="/auth">Sign in / sign up</Link> with the role your admin gave you.</div>
        )}
        {store.mode === "demo" && (
          <div className="notice">You are testing with labelled demo data saved only in this browser. Add Supabase env vars (see README) to go live — nothing here is a real customer order.</div>
        )}
        {error && <div className="notice" role="alert">{error}</div>}
        {msg && <div className="notice ok" role="status">{msg}</div>}
        {!loaded && <p>Loading…</p>}

        <nav className="tabs" aria-label="Portals">
          {([["admin", "👑 Admin"], ["company", "🏢 Company"], ["rider", "🛵 Rider"], ["book", "📦 Book / Track"]] as [Tab, string][]).map(([t, label]) => (
            <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{label}</button>
          ))}
        </nav>

        {tab === "admin" && (
          <section className="grid" style={{ gap: 14 }}>
            <div className="grid c4">
              {[["Orders today", stats.today], ["Live orders", stats.live], ["Delivered", stats.delivered], ["Profit (delivered)", inr(stats.revenue - stats.riderPay)]].map(([k, v]) => (
                <div className="card" key={String(k)}><div className="muted">{k}</div><div className="stat">{v}</div></div>
              ))}
            </div>

            {!sassya && (
              <div className="card"><h2>Start here</h2>
                <p className="muted">No clients yet in real mode.</p>
                <button className="btn" onClick={addSassya}>Add Sassya Harvests</button>
              </div>
            )}

            <div className="card">
              <h2>🔴 Live status board</h2>
              {(["pending", "assigned", "accepted", "picked_up", "delivered", "rejected", "cancelled"] as OrderStatus[]).map((s) => (
                <span key={s} className={`pill ${s}`} style={{ marginRight: 6 }}>
                  {s.replace("_", " ")}: {state.orders.filter((o) => o.status === s).length}
                </span>
              ))}
              {state.orders.length === 0 && <p className="muted">No orders yet. Create one below.</p>}
              {state.orders.slice(0, 30).map((o) => orderCard(o, (
                <div className="row">
                  <select aria-label={`Assign rider for ${o.code}`} defaultValue={o.rider_id ?? ""}
                    onChange={(e) => patchOrder(o.id, {
                      rider_id: e.target.value || null,
                      status: e.target.value ? "assigned" : "pending",
                    }, `${o.code} assigned.`)}>
                    <option value="">Assign rider…</option>
                    {state.riders.filter((r) => r.active).map((r) => (
                      <option key={r.id} value={r.id}>{r.name}{r.verified ? " ✓" : " (unverified)"}</option>
                    ))}
                  </select>
                  {o.status !== "delivered" && o.status !== "cancelled" && (
                    <button className="btn danger" onClick={() => patchOrder(o.id, { status: "cancelled" }, `${o.code} cancelled.`)}>Cancel</button>
                  )}
                </div>
              )))}
            </div>

            <div className="grid c2">
              <div className="card"><h2>Create order</h2>{orderForm("admin", true)}</div>

              <div className="card">
                <h2>Clients</h2>
                {state.clients.map((c) => (
                  <div className="order" key={c.id}><strong>{c.name}</strong>
                    <div className="muted">{c.contact_name} {c.phone} {c.email}<br />Pickup: {c.pickup_address}</div>
                  </div>
                ))}
                <form onSubmit={(e) => {
                  e.preventDefault(); const f = new FormData(e.currentTarget);
                  update({ ...state, clients: [...state.clients, {
                    id: uid(), name: String(f.get("name")), contact_name: String(f.get("contact") || ""),
                    phone: String(f.get("phone") || ""), email: String(f.get("email") || ""),
                    pickup_address: String(f.get("pickup") || "Bengaluru"), active: true, created_at: nowIso(),
                  }] }, "Client added."); e.currentTarget.reset();
                }}>
                  <label>Business name</label><input name="name" required placeholder="Sassya Harvests" />
                  <label>Contact person</label><input name="contact" />
                  <label>Phone</label><input name="phone" inputMode="tel" />
                  <label>Email</label><input name="email" type="email" />
                  <label>Pickup address</label><input name="pickup" placeholder="Area, Bengaluru" />
                  <button className="btn" type="submit">Add client</button>
                </form>
              </div>

              <div className="card">
                <h2>Riders</h2>
                {state.riders.map((r) => (
                  <div className="order" key={r.id}>
                    <strong>{r.name}</strong> <span className="pill">{r.verified ? "verified ✓" : "not verified"}</span>
                    <div className="muted">{r.phone} · {r.vehicle} · {r.active ? "active" : "inactive"}</div>
                    <div className="row">
                      <button className="btn alt" onClick={() => update({ ...state, riders: state.riders.map((x) => x.id === r.id ? { ...x, verified: !x.verified } : x) })}>
                        {r.verified ? "Unverify" : "Verify rider"}
                      </button>
                      <button className="btn alt" onClick={() => update({ ...state, riders: state.riders.map((x) => x.id === r.id ? { ...x, active: !x.active } : x) })}>
                        {r.active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </div>
                ))}
                <form onSubmit={(e) => {
                  e.preventDefault(); const f = new FormData(e.currentTarget);
                  update({ ...state, riders: [...state.riders, {
                    id: uid(), name: String(f.get("name")), phone: String(f.get("phone") || ""),
                    vehicle: String(f.get("vehicle") || "Scooter"), verified: false, active: true, created_at: nowIso(),
                  }] }, "Rider added. Verify documents before first delivery."); e.currentTarget.reset();
                }}>
                  <label>Rider name</label><input name="name" required />
                  <label>Phone</label><input name="phone" inputMode="tel" required />
                  <label>Vehicle</label><input name="vehicle" placeholder="Scooter / bike + number" />
                  <button className="btn" type="submit">Add rider</button>
                </form>
              </div>

              <div className="card">
                <h2>💰 Payments & profit / loss</h2>
                <table><thead><tr><th>Client</th><th>Delivered</th><th>Bill</th></tr></thead>
                  <tbody>{state.clients.map((c) => {
                    const del = state.orders.filter((o) => o.client_id === c.id && o.status === "delivered");
                    return <tr key={c.id}><td>{c.name}</td><td>{del.length}</td><td>{inr(del.reduce((a, o) => a + o.charge, 0))}</td></tr>;
                  })}</tbody></table>
                <table><thead><tr><th>Rider</th><th>Delivered</th><th>Payable</th></tr></thead>
                  <tbody>{state.riders.map((r) => {
                    const del = state.orders.filter((o) => o.rider_id === r.id && o.status === "delivered");
                    return <tr key={r.id}><td>{r.name}</td><td>{del.length}</td><td>{inr(del.reduce((a, o) => a + o.rider_pay, 0))}</td></tr>;
                  })}</tbody></table>
                <p>Revenue {inr(stats.revenue)} − rider pay {inr(stats.riderPay)} = <strong>profit {inr(stats.revenue - stats.riderPay)}</strong>
                  <span className="muted"> (before fuel/other costs)</span></p>
              </div>

              <div className="card">
                <h2>📊 Reports</h2>
                <table><thead><tr><th>Period</th><th>Orders</th><th>Delivered</th><th>Revenue</th><th>Profit</th></tr></thead>
                  <tbody>{([["Daily", 1], ["Weekly", 7], ["Monthly", 30]] as [string, number][]).map(([label, days]) => {
                    const r = reportRows(days);
                    return <tr key={label}><td>{label}</td><td>{r.orders}</td><td>{r.delivered}</td><td>{inr(r.revenue)}</td><td>{inr(r.revenue - r.riderPay)}</td></tr>;
                  })}</tbody></table>
                <button className="btn alt" onClick={() => downloadCsv("orders-report.csv", [
                  ["code", "client", "rider", "customer", "status", "km", "charge", "rider_pay", "created_at"],
                  ...state.orders.map((o) => [o.code, clientName(o.client_id), riderName(o.rider_id), o.customer_name, o.status, o.distance_km, o.charge, o.rider_pay, o.created_at]),
                ])}>Download orders CSV</button>
              </div>

              <div className="card">
                <h2>Rate card</h2>
                <form onSubmit={(e) => {
                  e.preventDefault(); const f = new FormData(e.currentTarget);
                  update({ ...state, settings: {
                    ...state.settings,
                    base_fare: Number(f.get("base")), per_km: Number(f.get("perkm")),
                    min_fare: Number(f.get("min")), rider_share_pct: Number(f.get("share")),
                  } }, "Rate card saved.");
                }}>
                  <label>Base fare (₹)</label><input name="base" type="number" defaultValue={state.settings.base_fare} />
                  <label>Per km (₹)</label><input name="perkm" type="number" defaultValue={state.settings.per_km} />
                  <label>Minimum fare (₹)</label><input name="min" type="number" defaultValue={state.settings.min_fare} />
                  <label>Rider share (%)</label><input name="share" type="number" min="0" max="100" defaultValue={state.settings.rider_share_pct} />
                  <button className="btn" type="submit">Save rates</button>
                </form>
                <p className="muted">Example 6 km: {inr(quote(6, state.settings).charge)} total, rider {inr(quote(6, state.settings).riderPay)}.</p>
              </div>
            </div>
          </section>
        )}

        {tab === "company" && (
          <section className="grid" style={{ gap: 14 }}>
            <div className="card">
              <h2>🏢 {sassya?.name ?? "Company portal"}</h2>
              {!sassya && <><p className="muted">No company yet.</p><button className="btn" onClick={addSassya}>Add Sassya Harvests</button></>}
              {sassya && <p className="muted">Submit orders, watch progress, download your monthly invoice. In real mode your login only sees your own company (RLS).</p>}
            </div>
            <div className="grid c2">
              <div className="card"><h3>New delivery order</h3>{orderForm("company", true)}</div>
              <div className="card">
                <h3>Bulk orders (CSV)</h3>
                <p className="muted">One order per line:<br /><code>customer,phone,drop address,km,parcel</code></p>
                <form onSubmit={(e) => {
                  e.preventDefault(); const f = new FormData(e.currentTarget);
                  const lines = String(f.get("bulk") || "").split("\n").map((l) => l.trim()).filter(Boolean);
                  const orders = lines.map((line) => {
                    const [customer, phone, drop, km, parcel] = line.split(",").map((x) => x?.trim() ?? "");
                    return makeOrder({
                      clientId: sassya?.id ?? null, customer: customer || "Customer", phone: phone || "",
                      pickup: sassya?.pickup_address ?? "Bengaluru", drop: drop || "Bengaluru",
                      parcel: parcel || "Parcel", km: Number(km) || 5, source: "company",
                    });
                  });
                  update({ ...state, orders: [...orders, ...state.orders] }, `${orders.length} bulk orders created.`);
                  e.currentTarget.reset();
                }}>
                  <label>Bulk CSV lines</label>
                  <textarea name="bulk" rows={5} placeholder={"Priya,98XXXXXXXX,Koramangala Bengaluru,6,Produce box"} />
                  <button className="btn" type="submit">Create bulk orders</button>
                </form>
                <h3 style={{ marginTop: 18 }}>Monthly invoice</h3>
                <button className="btn alt" onClick={() => {
                  const del = state.orders.filter((o) => o.client_id === sassya?.id && o.status === "delivered");
                  downloadCsv(`invoice-${sassya?.name ?? "company"}.csv`, [
                    ["code", "customer", "drop", "km", "charge_inr", "delivered_at"],
                    ...del.map((o) => [o.code, o.customer_name, o.drop_address, o.distance_km, o.charge, o.delivered_at ?? ""]),
                    ["TOTAL", "", "", "", del.reduce((a, o) => a + o.charge, 0), ""],
                  ]);
                }}>Download invoice CSV</button>
              </div>
            </div>
            <div className="card">
              <h3>Delivery progress & history</h3>
              {state.orders.filter((o) => o.client_id === sassya?.id).length === 0 && <p className="muted">No orders yet.</p>}
              {state.orders.filter((o) => o.client_id === sassya?.id).map((o) => orderCard(o))}
            </div>
            <div className="card">
              <h3>Raise a complaint</h3>
              <form onSubmit={(e) => {
                e.preventDefault(); const f = new FormData(e.currentTarget);
                update({ ...state, complaints: [{
                  id: uid(), order_code: String(f.get("code") || ""), client_id: sassya?.id ?? null,
                  message: String(f.get("message") || ""), resolved: false, created_at: nowIso(),
                }, ...state.complaints] }, "Complaint sent. Admin will follow up.");
                e.currentTarget.reset();
              }}>
                <label>Order code</label><input name="code" placeholder="BLR-XXXXX" />
                <label>What happened?</label><textarea name="message" required rows={3} />
                <button className="btn warn" type="submit">Send complaint</button>
              </form>
              {state.complaints.map((c) => (
                <div className="order" key={c.id}><strong>{c.order_code || "General"}</strong> — {c.message}
                  <span className="pill" style={{ marginLeft: 6 }}>{c.resolved ? "resolved" : "open"}</span></div>
              ))}
            </div>
          </section>
        )}

        {tab === "rider" && (
          <section className="grid" style={{ gap: 14 }}>
            <div className="card">
              <h2>🛵 Rider portal</h2>
              <label>I am</label>
              <select value={activeRider?.id ?? ""} onChange={(e) => setRiderId(e.target.value)}>
                {state.riders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              {activeRider && (
                <p>💰 Earnings (delivered): <strong>{inr(state.orders.filter((o) => o.rider_id === activeRider.id && o.status === "delivered").reduce((a, o) => a + o.rider_pay, 0))}</strong>
                  <span className="muted"> · Add this page to your home screen for PWA use. Keep the app open for live status; background GPS needs a native app later.</span></p>
              )}
              {!activeRider && <p className="muted">No riders yet — Admin adds riders first.</p>}
            </div>
            <div className="card">
              <h3>My assigned orders</h3>
              {activeRider && state.orders.filter((o) => o.rider_id === activeRider.id && o.status !== "delivered" && o.status !== "cancelled").length === 0 &&
                <p className="muted">No active assignments. Admin assigns orders to you.</p>}
              {activeRider && state.orders
                .filter((o) => o.rider_id === activeRider.id && o.status !== "delivered" && o.status !== "cancelled")
                .map((o) => orderCard(o, (
                  <div>
                    <div className="row">
                      {o.status === "assigned" && <>
                        <button className="btn" onClick={() => patchOrder(o.id, { status: "accepted" }, "Accepted. Go to pickup.")}>Accept</button>
                        <button className="btn danger" onClick={() => patchOrder(o.id, { status: "rejected", rider_id: null }, "Rejected — back to admin board.")}>Reject</button>
                      </>}
                      {o.status === "accepted" && (
                        <button className="btn" onClick={() => patchOrder(o.id, { status: "picked_up" }, "Pickup confirmed. Deliver to customer.")}>Confirm parcel pickup</button>
                      )}
                    </div>
                    {o.status === "picked_up" && (
                      <form onSubmit={async (e) => {
                        e.preventDefault(); const f = new FormData(e.currentTarget);
                        const otp = String(f.get("otp") || "").trim();
                        const file = f.get("proof") as File | null;
                        let proof = o.proof_url;
                        if (file && file.size > 0) {
                          try { proof = await store.uploadProof(o.id, file); }
                          catch (err) { setError(`Proof upload failed: ${(err as Error).message}`); return; }
                        }
                        if (otp !== o.otp && !proof) { setError("Enter the customer's OTP or add a proof photo."); return; }
                        patchOrder(o.id, { status: "delivered", delivered_at: nowIso(), proof_url: proof },
                          `Delivered 🎉 ${inr(o.rider_pay)} added to your earnings.`);
                      }}>
                        <label>Customer delivery OTP</label>
                        <input name="otp" inputMode="numeric" placeholder="4-digit OTP from customer" />
                        <label>Or proof photo</label>
                        <input name="proof" type="file" accept="image/*" capture="environment" />
                        <button className="btn" type="submit">Complete delivery</button>
                      </form>
                    )}
                  </div>
                )))}
              <h3 style={{ marginTop: 16 }}>Completed</h3>
              {activeRider && state.orders.filter((o) => o.rider_id === activeRider.id && o.status === "delivered").map((o) => orderCard(o))}
            </div>
          </section>
        )}

        {tab === "book" && (
          <section className="grid c2">
            <div className="card">
              <h2>📦 Book a delivery in Bengaluru</h2>
              <label>Distance (km) — for instant quote</label>
              <input type="number" min="0" step="0.5" value={bookKm}
                onChange={(e) => setBookKm(Number(e.target.value))} />
              <p className="stat">{inr(quote(bookKm, state.settings).charge)}</p>
              <p className="muted">Base {inr(state.settings.base_fare)} + {inr(state.settings.per_km)}/km, minimum {inr(state.settings.min_fare)}. Final price confirmed by admin.</p>
              {orderForm("public", false)}
            </div>
            <div className="card">
              <h2>🔎 Track your parcel</h2>
              <label>Tracking code</label>
              <input value={trackCode} onChange={(e) => setTrackCode(e.target.value.toUpperCase())} placeholder="BLR-XXXXX" />
              {trackCode && (() => {
                const o = state.orders.find((x) => x.code.toUpperCase() === trackCode.trim());
                return o ? orderCard(o) : <p className="muted">No order found with that code{store.mode === "demo" ? " in demo data" : ""}.</p>;
              })()}
              <p className="muted">Keep your tracking code and delivery OTP safe. Give the OTP to the rider only when you receive the parcel.</p>
            </div>
          </section>
        )}
      </div>
      <footer>Sassya Delivery Platform · Bengaluru · Stage 1 — built in stages, spend only after first client pays.</footer>
    </main>
  );
}
