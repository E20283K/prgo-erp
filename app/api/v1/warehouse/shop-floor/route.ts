import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, WAREHOUSE_READ } from "@/lib/server/apiAuth";
import { getShopFloorView } from "@/lib/server/workOrderMaterialService";

export const dynamic = "force-dynamic";

/** Sex bo'limi: Sexdagi xomashyo, band qilgan va ishlatayotgan buyurtmalar bilan */
export async function GET(request: NextRequest) {
  const auth = await requireApiUser(request, WAREHOUSE_READ);
  if ("response" in auth) return auth.response;
  try {
    const sp = new URL(request.url).searchParams;
    const data = await getShopFloorView(sp.get("company") || sp.get("companyCode") || "PRINTGOO");
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Sex qoldig'ini yuklashda xatolik" },
      { status: 500 }
    );
  }
}
