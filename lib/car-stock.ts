import { CARS, type Car } from "./cars";
import { store } from "@/app/api/_lib/store";

/**
 * Tồn kho động cho catalog xe.
 *
 * Catalog công khai hiện lấy dữ liệu từ `lib/cars.ts` (mock). Khi khách đặt cọc
 * thành công, ta giữ một "reservation" theo slug để trừ tồn kho hiển thị và ẩn
 * xe khi đã hết. State nằm trên `globalThis` để dùng chung giữa route handler
 * (API) và server component trong cùng process Next.js.
 *
 * Khi chuyển catalog sang inventory-service thật, chỉ cần thay các hàm dưới
 * đây bằng lời gọi API tương ứng.
 */

type StockEntry = {
  /** Mỗi reservation là một mã đơn/khách để tránh trừ trùng khi retry. */
  reservedBy: string[];
};

type StockState = {
  entries: Record<string, StockEntry>;
};

const globalForStock = globalThis as unknown as { __autowebCarStock?: StockState };

const state: StockState =
  globalForStock.__autowebCarStock ?? (globalForStock.__autowebCarStock = { entries: {} });

function entryFor(slug: string): StockEntry {
  return (state.entries[slug] ??= { reservedBy: [] });
}

/**
 * Đồng bộ các đơn đã thanh toán (kể cả đơn seed có sẵn) vào tồn kho.
 * Idempotent theo mã đơn nên gọi lại nhiều lần không trừ trùng.
 */
function syncPaidDeposits(): void {
  for (const deposit of store.deposits) {
    if (deposit.status !== "paid") continue;
    if (!CARS.some((car) => car.slug === deposit.carSlug)) continue;
    const entry = entryFor(deposit.carSlug);
    if (!entry.reservedBy.includes(deposit.code)) entry.reservedBy.push(deposit.code);
  }
}

/** Số xe còn lại sau khi trừ các đơn đã đặt cọc. */
export function getCarStock(car: Car): number {
  syncPaidDeposits();
  return Math.max(0, car.stock - entryFor(car.slug).reservedBy.length);
}

/** Trả bản copy của xe với tồn kho hiện tại (không sửa object gốc). */
export function withCurrentStock(car: Car): Car {
  return { ...car, stock: getCarStock(car) };
}

/** Danh sách xe còn ít nhất 1 chiếc — dùng cho catalog/trang chủ. */
export function getAvailableCars(): Car[] {
  return CARS.map(withCurrentStock).filter((car) => car.stock > 0);
}

/** Lấy xe theo slug kèm tồn kho hiện tại (vẫn trả xe đã hết hàng). */
export function getCarWithCurrentStock(slug: string): Car | undefined {
  const car = CARS.find((item) => item.slug === slug);
  return car ? withCurrentStock(car) : undefined;
}

export type ReserveResult = {
  ok: boolean;
  unitsLeft: number;
  duplicate: boolean;
  message?: string;
};

/**
 * Giữ 1 xe cho đơn đặt cọc. Idempotent theo `reservationId` để retry an toàn.
 */
export function reserveCar(slug: string, reservationId: string): ReserveResult {
  const car = CARS.find((item) => item.slug === slug);
  if (!car) {
    return { ok: false, unitsLeft: 0, duplicate: false, message: "Mẫu xe không tồn tại." };
  }

  const entry = entryFor(slug);
  const id = reservationId.trim();
  if (!id) {
    return { ok: false, unitsLeft: getCarStock(car), duplicate: false, message: "Thiếu mã đơn đặt cọc." };
  }
  if (entry.reservedBy.includes(id)) {
    return { ok: true, unitsLeft: getCarStock(car), duplicate: true };
  }
  if (getCarStock(car) <= 0) {
    return { ok: false, unitsLeft: 0, duplicate: false, message: "Mẫu xe này vừa hết hàng." };
  }

  entry.reservedBy.push(id);
  return { ok: true, unitsLeft: getCarStock(car), duplicate: false };
}
