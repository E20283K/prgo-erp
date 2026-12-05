import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, type PermissionRule } from "@/lib/server/apiAuth";
import { isAdminRole } from "@/lib/userRole";
import { closeRoutelessOrder, getRoutelessCloseInfo } from "@/lib/server/routelessCloseService";
import { errorHttpStatus } from "@/lib/server/requestActor";

export const dynamic = "force-dynamic";

/** Closing an order without route steps is an admin's call, or of whoever may approve in production. */
const CLOSE_RULES: PermissionRule[] = [["production", "approve"]];

async function authorize(request: NextRequest) {
  const auth = await requireApiUser(request, [["production", "view"]]);
  if ("response" in auth) return auth;
  const { user } = auth;
  const allowed = isAdminRole(user.role) || CLOSE_RULES.some(([m, a]) => user.permissions?.[m]?.[a] === true);
  if (!allowed) {
    return {
      response: NextResponse.json(
        { success: false, error: "Buyurtmani yopish uchun ruxsatingiz yo'q." },
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  try {
    const { id } = await params;
    const companyCode = new URL(request.url).searchParams.get("company") ?? "PRINTGOO";
    return NextResponse.json({ success: true, data: await getRoutelessCloseInfo(companyCode, id) });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Xatolik" },
      { status: errorHttpStatus(error) }
    );
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  try {
    const { id } = await params;
    const companyCode = new URL(request.url).searchParams.get("company") ?? "PRINTGOO";
    const body = (await request.json().catch(() => ({}))) as { endDate?: string; issueMaterials?: boolean };
    const data = await closeRoutelessOrder(companyCode, id, {
      endDate: String(body.endDate || ""),
      issueMaterials: body.issueMaterials === true,
      author: { id: auth.user.id, name: auth.user.fullName || auth.user.username },
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Buyurtmani yopishda xatolik" },
      { status: errorHttpStatus(error) }
    );
  }
}
