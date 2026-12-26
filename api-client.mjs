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


/**
 * Retains bearer tokens whose server-side logout could not be confirmed.
 * Tokens stay in page memory only; callers may retry after transient failures.
 */
export function createSessionRevocationQueue(revoke) {
  if (typeof revoke !== "function") throw new TypeError("A revocation function is required.");
  const pending = new Set();
  let active = null;
  return Object.freeze({
    enqueue(token) {
      if (typeof token === "string" && token.length > 0) pending.add(token);
      return pending.size;
    },
    retry() {
      if (active) return active;
      active = (async () => {
        let attempted = 0;
        for (const token of [...pending]) {
          attempted += 1;
          try {
            await revoke(token);
            pending.delete(token);
          } catch {
            // Keep the token available for a later explicit retry.
          }
        }
        return { attempted, remaining: pending.size };
      })().finally(() => { active = null; });
      return active;
    },
    get size() { return pending.size; }
  });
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
  if (status === 409) return new AxiApiError("version_conflict", "Проект уже изменён в другой сессии. Перезагрузи его перед сохранением.", status);
  if (status === 401 || status === 403) return new AxiApiError("authorization", "Сервер отклонил запрос по правилам доступа.", status);
  if (status >= 500) return new AxiApiError("server_error", "Внутренняя ошибка сервера.", status);
  return new AxiApiError("request_rejected", "Сервер отклонил запрос.", status);
}

export function createAxiApiClient({ baseUrl, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const base = normalizeApiBase(baseUrl);
  if (typeof fetchImpl !== "function") throw new AxiApiError("invalid_config", "В этой среде недоступен Fetch API.");

  async function request(path, { method = "GET", body, token } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(base + path, {
        method,
        headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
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
    },
    register: async ({ username, password, email = "" } = {}) => {
      const clean = String(username || "").trim();
      if (clean.length < 3 || String(password || "").length < 6) {
        throw new AxiApiError("invalid_input", "Логин должен содержать минимум 3 символа, пароль — минимум 6.");
      }
      const data = await request("/api/register", { method: "POST", body: { username: clean, password: String(password), email: String(email || "") } });
      if (data.ok !== true || typeof data.token !== "string" || !data.user?.id) {
        throw new AxiApiError("invalid_response", "Регистрация не вернула ожидаемую пользовательскую сессию.");
      }
      return data;
    },
    login: async ({ username, password } = {}) => {
      const clean = String(username || "").trim();
      if (!clean || !password) throw new AxiApiError("invalid_input", "Укажи логин и пароль.");
      const data = await request("/api/login", { method: "POST", body: { username: clean, password: String(password) } });
      if (data.ok !== true || typeof data.token !== "string" || !data.user?.id) {
        throw new AxiApiError("invalid_response", "Вход не вернул ожидаемую пользовательскую сессию.");
      }
      return data;
    },
    currentUser: async (token) => {
      if (!token) throw new AxiApiError("invalid_input", "Для запроса профиля требуется активная сессия.");
      return request("/api/auth/user", { token });
    },
    logout: async (token) => {
      if (!token) return { ok: true };
      return request("/api/logout", { token });
    },
    listWorldProjects: async (token) => {
      if (!token) throw new AxiApiError("invalid_input", "Для списка миров требуется вход.");
      const data = await request("/api/world/projects", { token });
      if (!Array.isArray(data.projects)) throw new AxiApiError("invalid_response", "Сервер вернул некорректный список миров.");
      return data.projects;
    },
    createWorldProject: async (token, project) => {
      if (!token) throw new AxiApiError("invalid_input", "Для сохранения мира требуется вход.");
      const data = await request("/api/world/projects", { method: "POST", token, body: project });
      if (!data.project?.id || !Number.isInteger(data.project.version)) throw new AxiApiError("invalid_response", "Сервер вернул некорректный проект.");
      return data.project;
    },
    getWorldProject: async (token, projectId) => {
      if (!token || !projectId) throw new AxiApiError("invalid_input", "Для загрузки мира требуются сессия и ID проекта.");
      const data = await request("/api/world/projects/" + encodeURIComponent(projectId), { token });
      if (!data.project?.id) throw new AxiApiError("invalid_response", "Сервер вернул некорректный проект.");
      return data.project;
    },
    getWorldProjectVersion: async (token, projectId, version) => {
      if (!token || !projectId || !Number.isInteger(version) || version < 1) throw new AxiApiError("invalid_input", "Некорректные параметры версии мира.");
      const data = await request("/api/world/projects/" + encodeURIComponent(projectId) + "/versions/" + version, { token });
      if (!data.version?.snapshot) throw new AxiApiError("invalid_response", "Сервер не вернул снимок выбранной версии.");
      return data.version;
    },
    updateWorldProject: async (token, projectId, project) => {
      if (!token || !projectId || !Number.isInteger(project?.expected_version) || project.expected_version < 1) {
        throw new AxiApiError("invalid_input", "Для обновления требуются сессия, ID и expected_version.");
      }
      const data = await request("/api/world/projects/" + encodeURIComponent(projectId), { method: "PUT", token, body: project });
      if (!data.project?.id || !Number.isInteger(data.project.version)) throw new AxiApiError("invalid_response", "Сервер вернул некорректный проект после сохранения.");
      return data.project;
    }
  });
}
