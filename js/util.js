// Small shared helpers. No dependencies.
export const DAY = 864e5;
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const md = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const pct = x => Math.round((x || 0) * 100) + "%";
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
export const mins = s => s < 3600 ? Math.round(s / 60) + " min" : (s / 3600).toFixed(1) + " h";
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const relDay = ts => { const d = Math.round((new Date(dayKey(new Date(ts))) - new Date(dayKey())) / DAY); return d <= 0 ? (d === 0 ? "today" : "overdue") : d === 1 ? "tomorrow" : `in ${d} days`; };
export function announce(msg) { const el = document.getElementById("live"); if (el) { el.textContent = ""; setTimeout(() => el.textContent = msg, 30); } }
export function copyText(btn, text) {
  navigator.clipboard.writeText(text).then(() => { btn.textContent = "Copied"; }, () => { btn.textContent = "Select and copy"; });
  setTimeout(() => btn.textContent = "Copy", 1500);
}
