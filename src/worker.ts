import { intake } from "./webhook";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { api, params, sql, type Row } from "./api";
type Env = {
  YCLOUD_SECRET?: string;
  YCLOUD_NUMBER?: string;
  DB: D1Database;
  ASSETS: Fetcher;
  ACCESS_TEAM: string;
  ACCESS_AUD: string;
  ADMIN_EMAIL: string;
};
export async function authorized(req: Request, env: Env) {
  const token = req.headers.get("Cf-Access-Jwt-Assertion");
  if (
    !token ||
    !env.ADMIN_EMAIL ||
    !env.ACCESS_AUD ||
    !env.ACCESS_TEAM ||
    !/^[-a-z0-9]+$/.test(env.ACCESS_TEAM)
  )
    return false;
  const issuer = "https://" + env.ACCESS_TEAM + ".cloudflareaccess.com";
  try {
    const { payload } = await jwtVerify(
      token,
      createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs")),
      {
        issuer,
        audience: env.ACCESS_AUD,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "email", "sub"],
      },
    );
    return payload.email === env.ADMIN_EMAIL;
  } catch {
    return false;
  }
}
export default {
  async fetch(req: Request, env: Env) {
    const path = new URL(req.url).pathname;
    if (path === "/webhooks/ycloud")
      return intake(req, env.DB, env.YCLOUD_SECRET, env.YCLOUD_NUMBER);
    if (!(await authorized(req, env)))
      return new Response("Acceso denegado", { status: 403 });
    if (path === "/api/inbox" && req.method === "GET")
      return Response.json(
        (
          await env.DB.prepare(
            "SELECT phone,sent_at,body FROM inbox ORDER BY received_at DESC LIMIT 100",
          ).all()
        ).results,
        { headers: { "Cache-Control": "no-store" } },
      );
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);
    return api(req, {
      async read() {
        return (
          await env.DB.prepare(
            "SELECT * FROM events ORDER BY revision",
          ).all<Row>()
        ).results;
      },
      async insert(row) {
        await env.DB.prepare(sql)
          .bind(...params(row))
          .run();
      },
    });
  },
};
