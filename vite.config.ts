import { defineConfig } from "vite";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { api, params, sql, type Row } from "./src/api.ts";
export default defineConfig(({ mode }) => ({
  base: "./",
  server: {
    host: "127.0.0.1",
    cors: false,
    fs: {
      deny: [
        "**/*.sqlite*",
        "**/.env*",
        "**/.dev.vars*",
        "**/.git/**",
        "**/*.{crt,pem}",
      ],
    },
  },
  plugins:
    mode !== "localdb"
      ? []
      : [
          {
            name: "simulador-local",
            configureServer(server) {
              const db = new DatabaseSync(
                process.env.TEST_MEMORY ? ":memory:" : "local.sqlite",
              );
              db.exec(readFileSync("migrations/0001.sql", "utf8"));
              server.httpServer?.once("close", () => db.close());
              server.middlewares.use(async (req, res, next) => {
                if (!req.url?.startsWith("/api/")) return next();
                if (
                  !/^127\.0\.0\.1:\d+$/.test(req.headers.host ?? "") ||
                  req.socket.remoteAddress !== "127.0.0.1"
                ) {
                  res.writeHead(403).end();
                  return;
                }
                const chunks: Buffer[] = [];
                let size = 0;
                for await (const part of req) {
                  size += part.length;
                  if (size > 1600000) {
                    res.writeHead(413).end();
                    return;
                  }
                  chunks.push(part);
                }
                const request = new Request(
                  "http://" + req.headers.host + req.url,
                  {
                    method: req.method,
                    headers: req.headers as Record<string, string>,
                    body: chunks.length ? Buffer.concat(chunks) : undefined,
                  },
                );
                const result = await api(
                  request,
                  {
                    async read() {
                      return db
                        .prepare("SELECT * FROM events ORDER BY revision")
                        .all() as Row[];
                    },
                    async insert(row) {
                      db.prepare(sql).run(...params(row));
                    },
                  },
                  true,
                );
                res.writeHead(
                  result.status,
                  Object.fromEntries(result.headers),
                );
                res.end(await result.text());
              });
            },
          },
        ],
}));
