// Browser-side adapter for the documented Milana-backend (AKSI) contract.
// No credentials or bearer session identifiers are persisted by this module.
const SESSION_ID = /^[A-Za-z0-9_.:-]{32,128}$/;

export class AxiApiError extends Error {
  constructor(code, message, status = null) {
    super(message);
    this.name = "AxiApiError";
    this.code = code;
    this.status = status;
  }
}

export function normalizeApiBase(value) {
  let url;
  try { url = new URL(String(value || "")); }
  catch { throw new AxiApiError("invalid_config", "Адрес API не задан или имеет неверный формат."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new AxiApiError("invalid_config", "API должен использовать HTTPS и не содержать учётные данные.");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

function statusError(status) {
  if (status === 503) return new AxiApiError("not_ready", "Сервер доступен, но обязательные возможности пока не готовы.", status);
  if (status === 404) return new AxiApiError("endpoint_unavailable", "Сервер не предоставляет ожидаемый endpoint.", status);
  if (status === 401 || status === 403) return new AxiApiError("authorization", "Сервер отклонил запрос по правилам доступа.", status);
  if (status >= 500) return new AxiApiError("server_error", "Внутренняя ошибка сервера.", status);
  return new AxiApiError("request_rejected", "Сервер отклонил запрос.", status);
}

export function createAxiApiClient({ baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const base = normalizeApiBase(baseUrl);
  if (typeof fetchImpl !== "function") throw new AxiApiError("invalid_config", "В этой среде недоступен Fetch API.");

  async function request(path, { method = "GET", body } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(base + path, {
        method,
        headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal
      });
    } catch (error) {
      if (error?.name === "AbortError") throw new AxiApiError("timeout", "Сервер не ответил за отведённое время.");
      throw new AxiApiError("network_or_cors", "Не удалось связаться с API: проверь сеть, CORS и доступность сервера.");
    } finally {
      clearTimeout(timer);
    }
    if (!response || !response.ok) throw statusError(response?.status || 0);
    let data;
    try { data = await response.json(); }
    catch { throw new AxiApiError("invalid_response", "Сервер вернул некорректный JSON.", response.status); }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new AxiApiError("invalid_response", "Формат ответа сервера не соответствует контракту.", response.status);
    }
    return data;
  }

  return Object.freeze({
    baseUrl: base,
    health: () => request("/health"),
    readiness: () => request("/ready"),
    chat: async ({ message, mode = "aksi", history = [], sessionId = null } = {}) => {
      const clean = String(message || "").trim();
      if (!clean || clean.length > 12000) throw new AxiApiError("invalid_input", "Сообщение должно содержать от 1 до 12000 символов.");
      if (!Array.isArray(history) || history.length > 30) throw new AxiApiError("invalid_input", "История диалога превышает лимит контракта.");
      if (sessionId !== null && !SESSION_ID.test(sessionId)) throw new AxiApiError("invalid_session", "Идентификатор сессии имеет неверный формат.");
      const data = await request("/api/chat", {
        method: "POST",
        body: { message: clean, mode, history, ...(sessionId ? { session_id: sessionId } : {}) }
      });
      if (typeof data.answer !== "string" || !SESSION_ID.test(String(data.session_id || ""))) {
        throw new AxiApiError("invalid_response", "Ответ чата не содержит answer и корректный server-issued session_id.");
      }
      return data;
    }
  });
}
