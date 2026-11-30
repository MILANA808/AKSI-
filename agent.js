// AKSI Personal Agent — browser control layer. Credentials stay out of source.
(() => {
  const API = window.AKSI_AGENT_API || 'https://aksi-backend-4v6n.onrender.com';
  async function searchWeb(q) {
    const r = await fetch(`${API}/api/world/search?q=${encodeURIComponent(q)}`);
    if (!r.ok) throw new Error(`Internet gateway HTTP ${r.status}`);
    return r.json();
  }
  async function capabilities() {
    const r = await fetch(`${API}/`);
    if (!r.ok) throw new Error(`Agent gateway HTTP ${r.status}`);
    return r.json();
  }
  window.AKSIAgent = { API, searchWeb, capabilities };
})();
