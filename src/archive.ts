import { z } from "zod";
import type { content } from "./template";
export async function archive(
  version: string,
  data: ReturnType<typeof content>,
  scriptId: string,
  token: string,
  transport: typeof fetch,
) {
  if (!/^[\w-]+$/.test(scriptId) || !token)
    throw Error("Google no configurado");
  const response = await transport(
    "https://script.googleapis.com/v1/scripts/" + scriptId + ":run",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        function: "archivar",
        parameters: [version, data],
      }),
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!response.ok) throw Error("Archivo pendiente");
  const result = z
    .object({
      response: z.object({
        result: z.object({
          document: z.string(),
          pdf: z.string(),
          docx: z.string(),
        }),
      }),
    })
    .parse(await response.json());
  return result.response.result;
}
