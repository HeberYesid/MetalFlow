import { z } from "zod";
export async function authentic(
  header: string | null,
  raw: string,
  secret: string,
  now = Date.now(),
) {
  const fields = /^t=(\d{10}),\s*s=([a-f0-9]{64})$/i.exec(header ?? "");
  if (!fields || !secret || Math.abs(now - Number(fields[1]) * 1000) > 300000)
    return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signature = Uint8Array.from(fields[2].match(/../g)!, (s) =>
    parseInt(s, 16),
  );
  return crypto.subtle.verify(
    "HMAC",
    key,
    signature,
    enc.encode(fields[1] + "." + raw),
  );
}
const envelope = z.object({ id: z.string().min(1).max(200), type: z.string() });
const inbound = z.object({
  id: z.string().min(1).max(200),
  from: z.string().regex(/^\+?\d{7,16}$/),
  to: z.string(),
  type: z.string(),
  sendTime: z.iso.datetime({ offset: true }),
  text: z.object({ body: z.string().min(1).max(4096) }).optional(),
});
export async function intake(
  req: Request,
  db: D1Database,
  secret?: string,
  number?: string,
) {
  const status = (status: number) => new Response(null, { status });
  if (!secret || !number || req.method !== "POST") return status(403);
  const raw = await req.text();
  if (raw.length > 128000) return status(413);
  if (!(await authentic(req.headers.get("YCloud-Signature"), raw, secret)))
    return status(403);
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    return status(400);
  }
  const event = envelope.safeParse(obj);
  if (!event.success) return status(400);
  if (event.data.type === "whatsapp.message.updated") {
    const receipt = z
      .object({ id: z.string().min(1), from: z.string(), status: z.string() })
      .safeParse(obj.whatsappMessage);
    if (!receipt.success) return status(400);
    if (receipt.data.from !== number) return status(403);
    const next =
      receipt.data.status === "failed"
        ? "fallida"
        : ["delivered", "read"].includes(receipt.data.status)
          ? "entregada"
          : undefined;
    if (next)
      await db
        .prepare(
          "UPDATE outbox SET status=?, updated_at=CURRENT_TIMESTAMP WHERE provider_id=? AND status='enviada'",
        )
        .bind(next, receipt.data.id)
        .run();
    return status(204);
  }
  if (event.data.type !== "whatsapp.inbound_message.received")
    return status(204);
  const message = inbound.safeParse(obj.whatsappInboundMessage);
  if (!message.success) return status(400);
  const m = message.data;
  if (m.to !== number) return status(403);
  const body = m.type === "text" ? m.text?.body : null;
  if (m.type === "text" && !body) return status(400);
  await db
    .prepare(
      "INSERT INTO inbox (id, external_id, phone, sent_at, body) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
    )
    .bind(event.data.id, m.id, m.from, m.sendTime, body ?? null)
    .run();
  return status(204);
}
