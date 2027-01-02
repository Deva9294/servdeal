import test from "node:test";
import assert from "node:assert/strict";
import { ServDealApiClient } from "../dist/index.js";

const makeSession = () => {
  let tokens = { accessToken: "expired", refreshToken: "refresh-1" };
  return {
    getTokens: async () => tokens,
    setTokens: async next => { tokens = next; },
    clear: async () => { tokens = null; },
  };
};

test("concurrent 401 responses share one refresh operation", async () => {
  const session = makeSession();
  let refreshCalls = 0;
  let authorizedCalls = 0;
  const fetchImpl = async (_url, init) => {
    const auth = new Headers(init.headers).get("Authorization");
    if (auth === "Bearer expired") return new Response(JSON.stringify({ success: false, message: "expired" }), { status: 401 });
    authorizedCalls += 1;
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  };
  const client = new ServDealApiClient({
    baseUrl: "https://api.example.test/api/v1/",
    session,
    fetchImpl,
    refreshSession: async refreshToken => {
      refreshCalls += 1;
      assert.equal(refreshToken, "refresh-1");
      await new Promise(resolve => setTimeout(resolve, 20));
      return { accessToken: "fresh", refreshToken: "refresh-2" };
    },
  });
  const results = await Promise.all([client.request("profile"), client.request("wallet")]);
  assert.equal(results.length, 2);
  assert.equal(refreshCalls, 1);
  assert.equal(authorizedCalls, 2);
  assert.deepEqual(await session.getTokens(), { accessToken: "fresh", refreshToken: "refresh-2" });
});

test("mutation idempotency key is forwarded to the backend", async () => {
  const session = makeSession();
  let receivedKey;
  const client = new ServDealApiClient({
    baseUrl: "https://api.example.test/api/v1",
    session,
    fetchImpl: async (_url, init) => {
      receivedKey = new Headers(init.headers).get("Idempotency-Key");
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    },
  });
  await client.request("bookings", { method: "POST", body: JSON.stringify({ serviceId: "s1" }), idempotencyKey: "booking-attempt-001" });
  assert.equal(receivedKey, "booking-attempt-001");
});
