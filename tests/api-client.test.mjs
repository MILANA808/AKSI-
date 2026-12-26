import test from "node:test";
import assert from "node:assert/strict";
import { createAxiApiClient, normalizeApiBase, AxiApiError } from "../api-client.mjs";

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
