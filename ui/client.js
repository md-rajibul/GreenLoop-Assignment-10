import { createAuthClient } from "better-auth/react";
export const auth = createAuthClient();
export const home = (u) =>
  u?.role === "admin"
    ? "/admin/dashboard"
    : u?.role === "operator"
      ? "/operator/dashboard"
      : "/dashboard";
export const base = (u) =>
  u?.role === "admin"
    ? "/admin"
    : u?.role === "operator"
      ? "/operator"
      : "/dashboard";
export const money = (n) =>
  "৳" + ((n || 0) / 100).toLocaleString("en-BD", { maximumFractionDigits: 2 });
export const kg = (n) =>
  ((n || 0) / 1000).toLocaleString("en-BD", { maximumFractionDigits: 3 }) +
  " kg";
export const states = [
  "REQUESTED",
  "APPROVED",
  "SCHEDULED",
  "COLLECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
];
export const slots = ["09:00–12:00", "12:00–15:00", "15:00–18:00"];
export const label = (s) =>
  String(s || "")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (x) => x.toUpperCase());
export async function api(path, method = "GET", body, priv = true) {
  const headers = {};
  if (priv) {
    const t = await fetch("/api/auth/token", { cache: "no-store" });
    if (!t.ok) throw Error("Please sign in to continue.");
    headers.Authorization = "Bearer " + (await t.json()).token;
  }
  if (body && !(body instanceof FormData))
    headers["Content-Type"] = "application/json";
  const res = await fetch("/api/" + path, {
    method,
    headers,
    cache: "no-store",
    body: body
      ? body instanceof FormData
        ? body
        : JSON.stringify(body)
      : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(data.error || data.message || "Could not connect. Try again.");
  return data;
}
