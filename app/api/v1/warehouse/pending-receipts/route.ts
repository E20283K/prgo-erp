import { NextRequest, NextResponse } from "next/server";
import {
  getPendingFinishedGoodsReceipts,
  confirmFinishedGoodsReceipt,
  handOverWorkOrderBoxes,
} from "@/lib/server/warehouseService";
import { closeRoutelessOrderIfReceived } from "@/lib/server/routelessCloseService";
import { requireApiUser, WAREHOUSE_READ, WAREHOUSE_WRITE } from "@/lib/server/apiAuth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireApiUser(request, WAREHOUSE_READ);
  if ("response" in auth) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const companyCode = searchParams.get("company") || searchParams.get("companyCode") || "PRINTGOO";

    const data = await getPendingFinishedGoodsReceipts(companyCode);
    return NextResponse.json({
      success: true,
      data,
      total: data.length,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Kutilayotgan qabullarni olishda xatolik",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiUser(request, WAREHOUSE_WRITE);
  if ("response" in auth) return auth.response;

  try {
    const body = await request.json();
    const { searchParams } = new URL(request.url);
    const companyCode = searchParams.get("company") || searchParams.get("companyCode") || "PRINTGOO";

    if (!body.fgId) {
      return NextResponse.json(
        { success: false, error: "fgId parametri kiritilishi shart" },
        { status: 400 }
      );
    }

    const result = await confirmFinishedGoodsReceipt(
      body.fgId,
      body.confirmedQty,
      body.locationShelf,
      companyCode
    );
    // An order without route steps closes once this receipt brings it to the ordered quantity.
    if (result?.workOrderId) {
      await closeRoutelessOrderIfReceived(result.companyId, result.workOrderId).catch((e) =>
        console.warn("[WorkOrder] Marshrutsiz buyurtma yopilmadi:", e)
      );
    }

    return NextResponse.json({
      success: true,
      data: result,
      message: "Omborga qabul qilindi",
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Tayyor mahsulotni qabul qilishda xatolik",
      },
      { status: 500 }
    );
  }
}

/** Shop hands an order's packed boxes over to the FG warehouse (waits for confirmation). */
export async function PUT(request: NextRequest) {
  // The shop hands over, the warehouse receives: the hand-over is a production action too.
  const auth = await requireApiUser(request, [...WAREHOUSE_WRITE, ["production", "create"], ["production", "edit"]]);
  if ("response" in auth) return auth.response;

  try {
    const body = await request.json();
    const { searchParams } = new URL(request.url);
    const companyCode = searchParams.get("company") || searchParams.get("companyCode") || "PRINTGOO";
    const result = await handOverWorkOrderBoxes(body, companyCode);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Omborga topshirishda xatolik",
      },
      { status: 400 }
    );
  }
}
