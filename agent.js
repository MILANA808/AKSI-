// AKSI Personal Agent — browser control layer. Credentials stay out of source.
(() => {
  const API = window.AKSI_AGENT_API || (window.AXI_CONFIG && window.AXI_CONFIG.apiBase) || 'https://aksi-backend-ym4b.onrender.com';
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
