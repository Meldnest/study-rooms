// Members (admins): invite-only access. Add an email, choose a role, share the link.
import { Sync } from "../sync.js";
import { esc, copyText } from "../util.js";
import { pageHead } from "../components/page.js";

export function renderMembers(el) {
  if (!Sync.configured) { el.innerHTML = `${pageHead({ title: "Members", eyebrow: "Manage" })}<p class="empty">Multi-user is off: the app is running for one person on this device. Follow docs/MULTI-USER.md to set up Firebase, then invite people here.</p>`; return; }
  if (!Sync.isAdmin) { el.innerHTML = `${pageHead({ title: "Members", eyebrow: "Manage" })}<p class="empty">Only admins can manage members.</p>`; return; }
  const site = location.origin + location.pathname;
  el.innerHTML = `${pageHead({ title: "Members", eyebrow: "Manage", lead: "Only people on this list can sign in. Members study; admins also create rooms and manage members. Each person's progress is private to them." })}
  <form class="panel row" data-inv><label class="inl grow"><span class="sr">Email</span><input type="email" required name="email" placeholder="name@example.com" autocomplete="off"></label>
   <select name="role" aria-label="Role"><option value="member">Member</option><option value="admin">Admin</option></select><button class="pri">Invite</button><p class="err" data-err role="alert"></p></form>
  <div data-list aria-live="polite"></div>
  <section class="panel"><h2>Invitation message</h2><p class="mut small">There's no email service, so send this yourself (they must sign in with the Google account for that address):</p>
   <pre><button class="copy">Copy</button><code>You're invited to our Study Rooms: ${esc(site)}\nOpen the link and choose "Sign in with Google" using this email address.</code></pre></section>`;
  const list = el.querySelector("[data-list]"), errEl = el.querySelector("[data-err]");
  const me = (Sync.user?.email || "").toLowerCase();
  const paint = ms => {
    if (!list.isConnected) return off?.();
    list.innerHTML = `<table class="stack"><thead><tr><th>Email</th><th>Role</th><th>Invited</th><th></th></tr></thead><tbody>
     ${ms.map(m => `<tr><td>${esc(m.email)}${m.email === me ? " <span class='mut small'>(you)</span>" : ""}</td>
      <td><select data-role="${esc(m.email)}" aria-label="Role for ${esc(m.email)}" ${m.email === me ? "disabled" : ""}><option value="member" ${m.role !== "admin" ? "selected" : ""}>Member</option><option value="admin" ${m.role === "admin" ? "selected" : ""}>Admin</option></select></td>
      <td class="small mut">${m.invitedAt ? new Date(m.invitedAt).toLocaleDateString() : ""}${m.invitedBy ? " by " + esc(m.invitedBy) : ""}</td>
      <td>${m.email === me ? "" : `<button data-rm="${esc(m.email)}">Remove</button>`}</td></tr>`).join("")}</tbody></table>`;
  };
  const off = Sync.onMembers(paint);
  const run = async f => { errEl.textContent = ""; try { await f(); } catch (e) { errEl.textContent = e.message; } };
  el.querySelector("[data-inv]").addEventListener("submit", e => { e.preventDefault(); const fd = new FormData(e.target); run(async () => { await Sync.invite(fd.get("email"), fd.get("role")); e.target.reset(); }); });
  el.addEventListener("change", e => { if (e.target.dataset.role) run(() => Sync.setRole(e.target.dataset.role, e.target.value)); });
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("copy")) return copyText(b, b.parentElement.querySelector("code").textContent);
    if (b.dataset.rm) { if (b.dataset.arm) run(() => Sync.removeMember(b.dataset.rm)); else { b.dataset.arm = 1; b.textContent = "Click again to remove"; } }
  });
}
