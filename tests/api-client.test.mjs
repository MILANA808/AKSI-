import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createAxiApiClient, normalizeApiBase, AxiApiError, createSessionRevocationQueue } from "../api-client.mjs";

const response = (status, value) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => value
});

test("API base requires HTTPS and strips trailing slash", () => {
  assert.equal(normalizeApiBase("https://example.onrender.com/"), "https://example.onrender.com");
  assert.throws(() => normalizeApiBase("http://example.com"), AxiApiError);
  assert.throws(() => normalizeApiBase("https://user:pass@example.com"), AxiApiError);
});

test("health and readiness use separate documented endpoints", async () => {
  const seen = [];
  const client = createAxiApiClient({
    baseUrl: "https://example.onrender.com",
    fetchImpl: async url => { seen.push(url); return response(200, { status: "healthy" }); }
  });
  await client.health();
  await client.readiness();
  assert.deepEqual(seen, ["https://example.onrender.com/health", "https://example.onrender.com/ready"]);
});

test("503 readiness is classified as not_ready", async () => {
  const client = createAxiApiClient({
    baseUrl: "https://example.onrender.com",
    fetchImpl: async () => response(503, { detail: "not ready" })
  });
  await assert.rejects(client.readiness(), error => error.code === "not_ready" && error.status === 503);
});

test("chat sends documented JSON and accepts server-issued session id", async () => {
  let request;
  const session = "a".repeat(40);
  const client = createAxiApiClient({
    baseUrl: "https://example.onrender.com",
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return response(200, { answer: "Привет", session_id: session, did: "did:aksi:test" });
    }
  });
  const result = await client.chat({ message: "  привет  ", history: [{ role: "user", content: "раньше" }] });
  assert.equal(result.answer, "Привет");
  assert.equal(request.url, "https://example.onrender.com/api/chat");
  assert.equal(request.body.message, "привет");
  assert.equal(request.body.history.length, 1);
  assert.equal(request.body.session_id, undefined);
  assert.equal(request.options.method, "POST");
});

test("chat never retries a rejected POST", async () => {
  let calls = 0;
  const client = createAxiApiClient({
    baseUrl: "https://example.onrender.com",
    fetchImpl: async () => { calls++; return response(500, {}); }
  });
  await assert.rejects(client.chat({ message: "hello" }), error => error.code === "server_error");
  assert.equal(calls, 1);
});

test("network and CORS failures share the browser-observable classification", async () => {
  const client = createAxiApiClient({
    baseUrl: "https://example.onrender.com",
    fetchImpl: async () => { throw new TypeError("Failed to fetch"); }
  });
  await assert.rejects(client.health(), error => error.code === "network_or_cors");
});

import { createAxiApiClient as createAccountClient } from "../api-client.mjs";

function mockFetch(handler) {
  const calls = [];
  return {
    calls,
    fetchImpl: async (url, options = {}) => {
      calls.push({ url, options });
      const result = await handler(url, options);
      return new Response(JSON.stringify(result.body), {
        status: result.status ?? 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  };
}

test("registration returns an in-memory session and sends credentials only to the auth endpoint", async () => {
  const mock = mockFetch(async () => ({ body: { ok: true, user: { id: "u1" }, token: "session-secret", expires_in: 3600 } }));
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  const result = await api.register({ username: "alfiya", password: "password123" });
  assert.equal(result.token, "session-secret");
  assert.equal(mock.calls[0].url, "https://api.example.test/api/register");
  assert.equal(JSON.parse(mock.calls[0].options.body).username, "alfiya");
  assert.equal(mock.calls[0].options.headers.Authorization, undefined);
});

test("world project list sends bearer token and validates its shape", async () => {
  const mock = mockFetch(async () => ({ body: { ok: true, projects: [{ id: "world-1", version: 2 }] } }));
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  const projects = await api.listWorldProjects("session-secret");
  assert.equal(projects[0].version, 2);
  assert.equal(mock.calls[0].options.headers.Authorization, "Bearer session-secret");
});

test("world project updates classify HTTP 409 as a version conflict", async () => {
  const mock = mockFetch(async () => ({ status: 409, body: { detail: "version conflict" } }));
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  await assert.rejects(
    api.updateWorldProject("session-secret", "world-1", { expected_version: 1, title: "World", snapshot: {} }),
    error => error instanceof AxiApiError && error.code === "version_conflict" && error.status === 409
  );
});

test("world project version restore calls the exact version endpoint", async () => {
  const mock = mockFetch(async () => ({ body: { ok: true, version: { project_id: "world-1", version: 1, snapshot: { seed: 7 } } } }));
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  const version = await api.getWorldProjectVersion("session-secret", "world-1", 1);
  assert.deepEqual(version.snapshot, { seed: 7 });
  assert.equal(mock.calls[0].url, "https://api.example.test/api/world/projects/world-1/versions/1");
});

test("account methods reject missing credentials without network access", async () => {
  const mock = mockFetch(async () => ({ body: { ok: true } }));
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  await assert.rejects(api.currentUser(""), error => error.code === "invalid_input");
  await assert.rejects(api.login({ username: "", password: "" }), error => error.code === "invalid_input");
  assert.equal(mock.calls.length, 0);
});

test("world page loads API config before its module and preserves the local fallback", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const config = readFileSync(new URL("../config.js", import.meta.url), "utf8");
  const configIndex = world.indexOf('<script src="./config.js"></script>');
  const moduleIndex = world.indexOf('<script type="module">');
  assert.ok(configIndex >= 0, "world.html must load config.js");
  assert.ok(moduleIndex > configIndex, "config.js must execute before the module script");
  assert.match(config, /window\.AXI_CONFIG/);
  assert.match(world, /function requireAxiApi\(\)/);
  assert.match(world, /local world mode remains active/);
});

test("world project create and get use authenticated endpoints", async () => {
  const mock = mockFetch(async (url, options) => {
    if (options.method === "POST") return { body: { ok: true, project: { id: "world-1", version: 1, title: "World" } } };
    return { body: { ok: true, project: { id: "world-1", version: 1, title: "World", snapshot: { seed: 7 } } } };
  });
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  const created = await api.createWorldProject("session-secret", { title: "World", snapshot: { seed: 7 } });
  const loaded = await api.getWorldProject("session-secret", created.id);
  assert.equal(created.version, 1);
  assert.equal(loaded.snapshot.seed, 7);
  assert.equal(mock.calls[0].options.method, "POST");
  assert.equal(mock.calls[0].options.headers.Authorization, "Bearer session-secret");
  assert.equal(mock.calls[1].url, "https://api.example.test/api/world/projects/world-1");
});

test("successful world update sends optimistic version and returns incremented version", async () => {
  const mock = mockFetch(async (_url, options) => {
    assert.equal(options.method, "PUT");
    assert.equal(JSON.parse(options.body).expected_version, 3);
    return { body: { ok: true, project: { id: "world-1", version: 4, title: "Updated" } } };
  });
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  const updated = await api.updateWorldProject("session-secret", "world-1", { expected_version: 3, title: "Updated", snapshot: {} });
  assert.equal(updated.version, 4);
});

test("logout revokes the bearer session through the documented GET endpoint", async () => {
  const mock = mockFetch(async () => ({ body: { ok: true } }));
  const api = createAccountClient({ baseUrl: "https://api.example.test", fetchImpl: mock.fetchImpl });
  const result = await api.logout("session-secret");
  assert.equal(result.ok, true);
  assert.equal(mock.calls[0].options.method, "GET");
  assert.equal(mock.calls[0].options.headers.Authorization, "Bearer session-secret");
  assert.equal(mock.calls[0].url, "https://api.example.test/api/logout");
});

test("remote world selection ignores stale asynchronous responses", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  assert.match(world, /remoteSelectionGeneration/);
  assert.match(world, /request!==remoteSelectionGeneration\|\|select\.value!==id/);
  assert.match(world, /remoteSelectionPending/);
  assert.match(world, /Выбор проекта изменился во время загрузки/);
});

test("save responses cannot replace a newer remote project selection", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const start = world.indexOf("document.getElementById('saveRemoteWorld').onclick=async()=>{");
  const end = world.indexOf("document.getElementById('loadRemoteWorld').onclick=async()=>{", start);
  const saveHandler = world.slice(start, end);
  assert.match(world, /function selectionStillCurrent\(token,generation,id\)/);
  assert.match(saveHandler, /if\(selectionStillCurrent\(tokenAtStart,generationAtStart,selectedId\)\)/);
  assert.match(saveHandler, /if\(bearerToken===tokenAtStart\)/);
});

test("historical restore checks account and selection before applying the snapshot", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const start = world.indexOf("document.getElementById('restoreRemoteVersion').onclick=async()=>{");
  const end = world.indexOf("document.getElementById('generate').onclick=buildWorld;", start);
  const restoreHandler = world.slice(start, end);
  const guard = restoreHandler.indexOf("if(!selectionStillCurrent(tokenAtStart,generationAtStart,selectedId)");
  const apply = restoreHandler.indexOf("buildWorld(");
  assert.ok(guard >= 0 && apply > guard, "the snapshot must not be applied before the selection guard");
  assert.match(restoreHandler, /remoteProject\?\.id!==projectAtStart\.id/);
});

test("login and registration discard superseded authentication responses", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  assert.match(world, /let authRequestGeneration=0/);
  assert.match(world, /if\(request!==authRequestGeneration\)\{await revokeSupersededAuthentication\(result\);return\}/);
  assert.match(world, /async function establishAccount\(result,requestGeneration\)/);
  assert.match(world, /if\(requestGeneration!==authRequestGeneration\)return false/);
});

test("remote save is serialized to prevent duplicate project creation", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const start = world.indexOf("document.getElementById('saveRemoteWorld').onclick=async()=>{");
  const end = world.indexOf("document.getElementById('loadRemoteWorld').onclick=async()=>{", start);
  const saveHandler = world.slice(start, end);
  assert.match(saveHandler, /if\(remoteSaveInFlight\)return/);
  assert.match(saveHandler, /remoteSaveInFlight=true/);
  assert.match(saveHandler, /finally\{remoteSaveInFlight=false/);
});

test("logout clears the remote library before awaiting server revocation", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const start = world.indexOf("document.getElementById('accountLogout').onclick=async()=>{");
  const end = world.indexOf("document.getElementById('remoteWorldLibrary').onchange=async()=>{", start);
  const logoutHandler = world.slice(start, end);
  const clear = logoutHandler.indexOf("remoteWorldLibrary').replaceChildren");
  const revoke = logoutHandler.indexOf("await requireAxiApi().logout(token)");
  assert.ok(clear >= 0 && revoke > clear, "the project list must be cleared before network logout");
  assert.match(logoutHandler, /authRequestGeneration\+=1/);
});

test("starting a new authentication request invalidates the prior account session", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const start = world.indexOf("function beginAuthenticationRequest(){");
  const end = world.indexOf("async function refreshRemoteLibrary(){", start);
  const begin = world.slice(start, end);
  assert.match(begin, /const request=\+\+authRequestGeneration/);
  assert.match(begin, /bearerToken=null;accountUser=null;remoteProject=null/);
  assert.ok(begin.includes("remoteWorldLibrary').replaceChildren"));
  assert.match(begin, /sessionRevocations\.enqueue\(previousToken\)/);
  assert.match(begin, /sessionRevocations\.retry\(\)/);
});

test("superseded login and registration responses revoke their issued session tokens", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  assert.match(world, /async function revokeSupersededAuthentication\(result\)/);
  assert.match(world, /sessionRevocations\.enqueue\(result\.token\)/);
  assert.match(world, /await sessionRevocations\.retry\(\)/);
  assert.match(world, /if\(request!==authRequestGeneration\)\{await revokeSupersededAuthentication\(result\);return\}/);
  const login = world.slice(world.indexOf("document.getElementById('accountLogin').onclick"), world.indexOf("document.getElementById('accountRegister').onclick"));
  const register = world.slice(world.indexOf("document.getElementById('accountRegister').onclick"), world.indexOf("document.getElementById('accountLogout').onclick"));
  assert.match(login, /revokeSupersededAuthentication/);
  assert.match(register, /revokeSupersededAuthentication/);
});

test("failed prior-session revocations remain queued and can be retried", async () => {
  let shouldFail = true;
  const revoked = [];
  const queue = createSessionRevocationQueue(async token => {
    if (shouldFail) throw new Error("temporary network failure");
    revoked.push(token);
  });
  assert.equal(queue.enqueue("old-session"), 1);
  assert.deepEqual(await queue.retry(), { attempted: 1, remaining: 1 });
  assert.equal(queue.size, 1);
  shouldFail = false;
  assert.deepEqual(await queue.retry(), { attempted: 1, remaining: 0 });
  assert.equal(queue.size, 0);
  assert.deepEqual(revoked, ["old-session"]);
});

test("session revocation queue coalesces concurrent retries", async () => {
  let release;
  let calls = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const queue = createSessionRevocationQueue(async () => { calls += 1; await gate; });
  queue.enqueue("session-a");
  const first = queue.retry();
  const second = queue.retry();
  assert.equal(first, second);
  release();
  assert.deepEqual(await first, { attempted: 1, remaining: 0 });
  assert.equal(calls, 1);
});

test("authentication replacement keeps failed revocation tokens available to logout", () => {
  const world = readFileSync(new URL("../world.html", import.meta.url), "utf8");
  const start = world.indexOf("function beginAuthenticationRequest(){");
  const end = world.indexOf("async function refreshRemoteLibrary(){", start);
  const begin = world.slice(start, end);
  assert.match(begin, /sessionRevocations\.enqueue\(previousToken\)/);
  assert.match(world, /async function revokeSupersededAuthentication\(result\)/);
  assert.match(world, /sessionRevocations\.enqueue\(result\.token\)/);
  const logoutStart = world.indexOf("document.getElementById('accountLogout').onclick=async()=>{");
  const logoutEnd = world.indexOf("document.getElementById('remoteWorldLibrary').onchange=async()=>{", logoutStart);
  const logout = world.slice(logoutStart, logoutEnd);
  assert.match(logout, /if\(token\)sessionRevocations\.enqueue\(token\)/);
  assert.match(logout, /const outcome=await sessionRevocations\.retry\(\)/);
  assert.match(logout, /outcome\.remaining/);
});
