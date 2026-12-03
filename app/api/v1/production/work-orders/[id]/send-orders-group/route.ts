import { NextRequest, NextResponse } from "next/server";
import {
  previewOrdersChat,
  sendWorkOrderToOrdersGroup,
  updateTelegramOrderCardStatus,
} from "@/lib/server/telegramService";
import { parseOrderCardLogo } from "@/lib/server/orderCardGenerator";
import { releaseDraftForDispatch, undoDraftRelease } from "@/lib/server/workOrderService";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const site = searchParams.has("site") ? searchParams.get("site") : undefined;
    const data = await previewOrdersChat({ workOrderId: id, site });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[GET /api/v1/production/work-orders/[id]/send-orders-group] Error:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Guruhni aniqlab bo'lmadi" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const {
      chatId,
      customNote,
      updateOnly,
      replacePdf,
      alertReply,
      companyCode = "PRINTGOO",
    } = body;
    const logo = parseOrderCardLogo(body.logo);

    // 1. Agar mavjud xabarning biriktirilgan PDF faylini almashtirish (editMessageMedia)
    if (replacePdf) {
      const updateResult = await updateTelegramOrderCardStatus(
        id,
        companyCode,
        true,
        Boolean(alertReply),
        customNote,
        logo
      );

      if (!updateResult.success) {
        return NextResponse.json(
          { success: false, error: updateResult.error || "Kartani yangilab bo'lmadi" },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Telegram guruhidagi buyurtma kartasi yangilandi",
        updated: updateResult.updated,
        mediaReplaced: updateResult.mediaReplaced,
        alertSent: updateResult.alertSent,
        telegramMeta: updateResult.telegramMeta,
      });
    }

    // 2. Agar faqat status / bosqich matnini yangilash (editMessageCaption)
    if (updateOnly) {
      const updateResult = await updateTelegramOrderCardStatus(
        id,
        companyCode,
        false,
        Boolean(alertReply),
        customNote
      );

      if (!updateResult.success) {
        return NextResponse.json(
          { success: false, error: updateResult.error || "Statusni yangilab bo'lmadi" },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Telegram guruhidagi buyurtma statusi muvaffaqiyatli yangilandi",
        updated: updateResult.updated,
        alertSent: updateResult.alertSent,
        telegramMeta: updateResult.telegramMeta,
      });
    }

    // 3. Yangi buyurtma yuborish (yoki qayta yangi xabar sifatida yuborish).
    // Pasport guruhga ketishi — ishni boshlash buyrug'i: qoralama shu yerda Active bo'ladi.
    const release = await releaseDraftForDispatch(id, companyCode);
    if (release.error) {
      return NextResponse.json({ success: false, error: release.error }, { status: 400 });
    }

    const result = await sendWorkOrderToOrdersGroup({
      workOrderId: id,
      chatId: chatId || undefined,
      customNote: customNote || undefined,
      companyCode,
      alertReply: Boolean(alertReply),
      logo,
    });

    if (!result.success) {
      if (release.released) await undoDraftRelease(id, companyCode);
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Buyurtma Telegram guruhiga muvaffaqiyatli jo'natildi",
      data: result.message,
      telegramMeta: result.telegramMeta,
      released: release.released,
    });
  } catch (error) {
    console.error("[POST /api/v1/production/work-orders/[id]/send-orders-group] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Xabarni yuborishda xatolik yuz berdi",
      },
      { status: 500 }
    );
  }
}
