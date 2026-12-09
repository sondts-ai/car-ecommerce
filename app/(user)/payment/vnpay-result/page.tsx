import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, XIcon } from "@/components/ui/icons";
import { formatVnd } from "@/lib/cars";

export const metadata: Metadata = { title: "Kết quả thanh toán VNPay" };
export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function VnpayResultPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const success = first(params.status) === "success";
  const message =
    first(params.message) ??
    (success ? "Thanh toán VNPay thành công." : "Giao dịch VNPay không thành công.");
  const transactionCode = first(params.transactionCode);
  const orderId = first(params.orderId);
  const responseCode = first(params.responseCode);

  return (
    <div className="container-luxe py-12 lg:py-16">
      <div className="mx-auto max-w-2xl">
        <div className="card overflow-hidden">
          <div
            className={`px-8 py-10 text-center text-cream-50 ${
              success ? "bg-ink-950" : "bg-rose-900"
            }`}
          >
            <span
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
                success ? "bg-champagne-400 text-ink-950" : "bg-rose-200 text-rose-800"
              }`}
            >
              {success ? (
                <CheckIcon className="h-8 w-8" strokeWidth={2.5} />
              ) : (
                <XIcon className="h-8 w-8" strokeWidth={2.5} />
              )}
            </span>
            <h1 className="mt-5 font-display text-3xl">
              {success ? "Thanh toán thành công!" : "Thanh toán chưa hoàn tất"}
            </h1>
            <p className="mt-2 text-sm text-cream-100/75">{message}</p>
          </div>

          <div className="space-y-4 px-6 py-7 sm:px-8">
            {transactionCode && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink-600/75">Mã giao dịch</span>
                <span className="font-mono font-semibold text-ink-950">{transactionCode}</span>
              </div>
            )}
            {orderId && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink-600/75">Mã đơn hàng</span>
                <span className="font-mono font-semibold text-ink-950">#{orderId}</span>
              </div>
            )}
            {responseCode && (
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-ink-600/75">Mã phản hồi VNPay</span>
                <span className="font-mono font-semibold text-ink-950">{responseCode}</span>
              </div>
            )}
            <div className="rounded-xl bg-cream-100 p-4 text-[13px] leading-relaxed text-ink-700">
              {success
                ? "Khoản đặt cọc đã được ghi nhận và đơn hàng đã chuyển sang trạng thái đã cọc. Chuyên viên tư vấn sẽ liên hệ với bạn để xác nhận hợp đồng và lịch giao xe."
                : "Bạn có thể quay lại trang đặt cọc để thử thanh toán lại. Nếu tài khoản đã bị trừ tiền nhưng đơn chưa cập nhật, vui lòng liên hệ hotline 1900 8686."}
            </div>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <Link href="/profile#bookings" className="btn-primary flex-1">
                Xem đơn đặt cọc
              </Link>
              <Link href="/cars" className="btn-outline flex-1">
                Tiếp tục khám phá
              </Link>
            </div>
          </div>
        </div>

        {success && (
          <p className="mt-4 text-center text-[12px] text-ink-600/60">
            Số tiền đã thanh toán được xác nhận tự động từ VNPay.
          </p>
        )}
        {!success && (
          <p className="mt-4 text-center text-[12px] text-ink-600/60">
            Gợi ý: chọn lại xe và nhập số tiền đặt cọc tối thiểu{" "}
            {formatVnd(20_000_000)} để tiếp tục.
          </p>
        )}
      </div>
    </div>
  );
}
