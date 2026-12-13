import type { Settings } from "./types";

export function quote(distanceKm: number, s: Settings) {
  const km = Math.max(0, Number(distanceKm) || 0);
  const charge = Math.round(Math.max(s.min_fare, s.base_fare + km * s.per_km));
  const riderPay = Math.round((charge * s.rider_share_pct) / 100);
  return { charge, riderPay, profit: charge - riderPay };
}
export const inr = (n: number) =>
  "₹" + Math.round(n).toLocaleString("en-IN");

export function mapsDirections(from: string, to: string) {
  const p = new URLSearchParams({
    api: "1", origin: from, destination: to, travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${p.toString()}`;
}
export function mapsSearch(q: string) {
  const p = new URLSearchParams({ api: "1", query: q });
  return `https://www.google.com/maps/search/?${p.toString()}`;
}
export const newCode = () =>
  "BLR-" + Math.random().toString(36).slice(2, 7).toUpperCase();
export const newOtp = () =>
  String(Math.floor(1000 + Math.random() * 9000));
export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });
