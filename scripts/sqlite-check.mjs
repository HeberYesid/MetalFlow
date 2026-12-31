import { createServer } from "vite";
import assert from "node:assert/strict";
process.env.TEST_MEMORY = "yes";
const server = await createServer({
  mode: "localdb",
  server: { host: "127.0.0.1", port: 0, watch: null },
});
try {
  await server.listen();
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  const state = async () => (await fetch(origin + "/api/state")).json();
  assert.equal((await state()).revision, 0);
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
    Origin: origin,
  };
  const post = () =>
    fetch(origin + "/api/customers", {
      method: "POST",
      headers,
      body: JSON.stringify({
        revision: 0,
        data: {
          name: "Demo",
          phone: "555",
          nit: "100",
          contact: "Demo",
          email: "ventas@example.com",
          address: "Zona Demo",
        },
      }),
    });
  const r = await post();
  assert.equal(r.status, 200, await r.text());
  assert.equal((await post()).status, 200);
  assert.equal((await state()).revision, 1);
  headers.Origin = "https://example.com";
  assert.equal((await post()).status, 403);
  console.log("SQLite OK");
} finally {
  await server.close();
}
