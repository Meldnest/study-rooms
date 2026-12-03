// Bring-your-own LLM. Calls go straight from this browser to the provider with YOUR key or
// account; nothing passes through the study-room site. Keys are stored only on this device
// (localStorage if "remember" is ticked, otherwise this tab only) and are never synced.
const STORE = "sr3:llm";
export const PROVIDERS = {
  anthropic: { name: "Anthropic (Claude)", base: "https://api.anthropic.com/v1", keyHint: "sk-ant-…", keyUrl: "https://console.anthropic.com/settings/keys" },
  openai: { name: "OpenAI", base: "https://api.openai.com/v1", keyHint: "sk-…", keyUrl: "https://platform.openai.com/api-keys" },
  gemini: { name: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta", keyHint: "AIza…", keyUrl: "https://aistudio.google.com/apikey" },
  openrouter: { name: "OpenRouter (any model, sign in)", base: "https://openrouter.ai/api/v1", keyHint: "sk-or-…", keyUrl: "https://openrouter.ai/keys", oauth: true },
  custom: { name: "OpenAI-compatible (Azure, Groq, Mistral, Ollama…)", base: "", keyHint: "key (optional for local)", keyUrl: "" },
};

const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || sessionStorage.getItem(STORE) || "{}"); } catch (e) { return {}; } };
export const LLM = {
  get settings() { const s = load(); return { provider: "anthropic", model: "", baseUrl: "", keys: {}, remember: false, ...s }; },
  save(patch) {
    const s = { ...this.settings, ...patch };
    try {
      localStorage.removeItem(STORE); sessionStorage.removeItem(STORE);
      (s.remember ? localStorage : sessionStorage).setItem(STORE, JSON.stringify(s));
    } catch (e) {}
    return s;
  },
  forget() { try { localStorage.removeItem(STORE); sessionStorage.removeItem(STORE); } catch (e) {} },
  key(p = this.settings.provider) { return this.settings.keys[p] || ""; },
  connected() { const s = this.settings; return !!(s.model && (this.key() || s.provider === "custom")); },

  async listModels(p = this.settings.provider) {
    const k = this.key(p), s = this.settings;
    if (p === "anthropic") { const j = await call(`${PROVIDERS.anthropic.base}/models?limit=100`, { headers: anthHeaders(k) }); return j.data.map(m => ({ id: m.id, name: m.display_name || m.id })); }
    if (p === "openai") { const j = await call(`${PROVIDERS.openai.base}/models`, { headers: { Authorization: `Bearer ${k}` } }); return j.data.map(m => ({ id: m.id, name: m.id })).filter(m => /^(gpt|o\d|chatgpt)/.test(m.id)).sort((a, b) => b.id.localeCompare(a.id)); }
    if (p === "gemini") { const j = await call(`${PROVIDERS.gemini.base}/models?pageSize=200`, { headers: { "x-goog-api-key": k } }); return j.models.filter(m => (m.supportedGenerationMethods || []).includes("generateContent")).map(m => ({ id: m.name.replace(/^models\//, ""), name: m.displayName || m.name })); }
    if (p === "openrouter") { const j = await call(`${PROVIDERS.openrouter.base}/models`, {}); return j.data.map(m => ({ id: m.id, name: m.name || m.id })); }
    if (p === "custom") { const j = await call(`${s.baseUrl.replace(/\/$/, "")}/models`, { headers: k ? { Authorization: `Bearer ${k}` } : {} }); return (j.data || []).map(m => ({ id: m.id, name: m.id })); }
    return [];
  },

  // One request; returns the model's text. `json: true` asks for a JSON object where the API supports it.
  async complete({ system, prompt, json = true, maxTokens = 8000, signal }) {
    const s = this.settings, p = s.provider, k = this.key(p), model = s.model;
    if (!model) throw new Error("Choose a model first.");
    if (p === "anthropic") {
      const j = await call(`${PROVIDERS.anthropic.base}/messages`, { method: "POST", signal, headers: anthHeaders(k), body: { model, max_tokens: maxTokens, system, messages: [{ role: "user", content: prompt }] } });
      if (j.stop_reason === "max_tokens") throw new Error("The model ran out of output space. Try fewer items per chapter or a model with a larger output limit.");
      return j.content.filter(c => c.type === "text").map(c => c.text).join("");
    }
    if (p === "gemini") {
      const j = await call(`${PROVIDERS.gemini.base}/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", signal, headers: { "x-goog-api-key": k },
        body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) } } });
      const c = j.candidates?.[0]; if (!c) throw new Error("The model returned no answer" + (j.promptFeedback?.blockReason ? ` (blocked: ${j.promptFeedback.blockReason})` : "."));
      if (c.finishReason === "MAX_TOKENS") throw new Error("The model ran out of output space. Try fewer items per chapter.");
      return (c.content?.parts || []).map(x => x.text || "").join("");
    }
    // OpenAI, OpenRouter and OpenAI-compatible APIs share the chat-completions format.
    const base = p === "custom" ? s.baseUrl.replace(/\/$/, "") : PROVIDERS[p].base;
    const headers = k ? { Authorization: `Bearer ${k}` } : {};
    if (p === "openrouter") Object.assign(headers, { "HTTP-Referer": location.origin, "X-Title": "Study Rooms" });
    const body = { model, messages: [{ role: "system", content: system }, { role: "user", content: prompt }], ...(json ? { response_format: { type: "json_object" } } : {}) };
    let j;
    try { j = await call(`${base}/chat/completions`, { method: "POST", signal, headers, body }); }
    catch (e) { if (json && /response_format|json_object/i.test(e.message)) { delete body.response_format; j = await call(`${base}/chat/completions`, { method: "POST", signal, headers, body }); } else throw e; }
    const ch = j.choices?.[0]; if (!ch) throw new Error("The model returned no answer.");
    if (ch.finish_reason === "length") throw new Error("The model ran out of output space. Try fewer items per chapter.");
    return ch.message?.content || "";
  },

  // OpenRouter "Sign in" (OAuth PKCE): no key copying; OpenRouter returns a key tied to your account.
  async openRouterSignIn() {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
    sessionStorage.setItem("sr3:or-verifier", verifier);
    sessionStorage.setItem("sr3:or-return", "studio");
    const cb = location.origin + location.pathname;          // no #hash: OpenRouter appends ?code=…
    location.href = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(cb)}&code_challenge=${challenge}&code_challenge_method=S256`;
  },
  // Call on load: finishes the OpenRouter sign-in if we came back with ?code=…
  async finishOpenRouter() {
    const code = new URLSearchParams(location.search).get("code") || new URLSearchParams(location.hash.split("?")[1] || "").get("code"), verifier = sessionStorage.getItem("sr3:or-verifier");
    if (!code || !verifier) return false;
    sessionStorage.removeItem("sr3:or-verifier");
    history.replaceState(null, "", location.pathname + "#" + (sessionStorage.getItem("sr3:or-return") || "studio"));
    const j = await call("https://openrouter.ai/api/v1/auth/keys", { method: "POST", body: { code, code_verifier: verifier, code_challenge_method: "S256" } });
    const s = this.settings; this.save({ provider: "openrouter", keys: { ...s.keys, openrouter: j.key } });
    return true;
  },
};

const anthHeaders = k => ({ "x-api-key": k, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" });
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function call(url, { method = "GET", headers = {}, body, signal } = {}) {
  let res;
  try { res = await fetch(url, { method, signal, headers: { ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { if (e.name === "AbortError") throw e; throw new Error("Couldn't reach the provider (network or browser blocked the request)."); }
  const text = await res.text(); let j = null; try { j = JSON.parse(text); } catch (e) {}
  if (!res.ok) {
    const msg = j?.error?.message || j?.error?.status || j?.message || text.slice(0, 200);
    throw new Error(res.status === 401 || res.status === 403 ? `The provider refused the key (${res.status}): ${msg}` : res.status === 429 ? `Rate limit or quota reached (429): ${msg}` : `Provider error ${res.status}: ${msg}`);
  }
  if (!j) throw new Error("The provider sent something that isn't JSON.");
  return j;
}

// Pull a JSON object out of a model reply (handles ```json fences and stray prose).
export function parseJSON(text) {
  let t = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch (e) {}
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
  throw new Error("The model's reply wasn't valid JSON.");
}
