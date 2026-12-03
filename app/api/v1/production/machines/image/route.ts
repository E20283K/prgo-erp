import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/server/apiAuth";
import { saveMachineImage } from "@/lib/server/machineImages";

export const dynamic = "force-dynamic";

/**
 * Machine photo upload. The photo is shrunk to WebP (with a thumbnail) in
 * public/uploads/machines and only its URL is returned; the machine document stores that
 * URL when it is saved, so the database never carries the image bytes.
 */

const ACCEPTED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Phone photos run large; they are shrunk on the way in, so the cap only guards the server. */
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const auth = await requireApiUser(request, [
    ["production", "create"],
    ["production", "edit"],
  ]);
  if ("response" in auth) return auth.response;

  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "Rasm fayli topilmadi." }, { status: 400 });
    }
    if (!ACCEPTED_MIME.has(file.type)) {
      return NextResponse.json(
        { success: false, error: "Faqat PNG, JPG yoki WEBP rasm yuklash mumkin." },
        { status: 400 }
      );
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { success: false, error: "Rasm hajmi 15 MB dan oshmasligi kerak." },
        { status: 400 }
      );
    }

    const url = await saveMachineImage(Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ success: true, url });
  } catch (error) {
    console.error("POST /api/v1/production/machines/image error:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Rasmni yuklab bo'lmadi." },
      { status: 500 }
    );
  }
}
