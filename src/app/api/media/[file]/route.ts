import { getCurrentMember } from "@/server/auth";
import { readMedia } from "@/server/media";

/** Member photos and card portraits: only for signed-in members. Names are random, so cache for good. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  if (!(await getCurrentMember())) return new Response("Unauthorized", { status: 401 });
  const { file } = await params;
  const data = await readMedia(file);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
