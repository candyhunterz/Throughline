import { ok } from "@/lib/api/response";

export async function GET() {
  return ok({
    ok: true,
    app: "throughline",
    time: new Date(),
  });
}

