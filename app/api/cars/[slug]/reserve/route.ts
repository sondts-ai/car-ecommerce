import { reserveCar } from "@/lib/car-stock";
import { fail, latency, notFound, ok, parseBody } from "../../../_lib/response";

export const dynamic = "force-dynamic";

/**
 * POST /api/cars/{slug}/reserve
 * Body: { reservationId: string }
 *
 * Được gọi sau khi thanh toán đặt cọc thành công (kể cả khi đơn nằm ở
 * Order/Payment Service thật) để trừ tồn kho của catalog.
 */
export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  await latency(80, 160);
  const { slug } = await context.params;
  const body = await parseBody<{ reservationId?: string }>(request);
  const reservationId = body?.reservationId?.trim();
  if (!reservationId) {
    return fail(400, "VALIDATION_ERROR", "Thiếu mã đơn đặt cọc để giữ xe.");
  }

  const result = reserveCar(slug, reservationId);
  if (!result.ok) {
    if (result.message === "Mẫu xe không tồn tại.") return notFound(result.message);
    return fail(409, "OUT_OF_STOCK", result.message ?? "Mẫu xe này vừa hết hàng.");
  }

  return ok(
    {
      carSlug: slug,
      unitsLeft: result.unitsLeft,
      alreadyReserved: result.duplicate,
    },
    {
      message: result.duplicate
        ? "Xe đã được giữ cho đơn này trước đó."
        : `Đã giữ xe thành công (còn ${result.unitsLeft} chiếc).`,
    },
  );
}
