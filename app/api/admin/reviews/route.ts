import type { AdminReview, AdminReviewListResponse, AdminReviewStats, ReviewStatus } from "@/lib/api";
import { getCarBySlug } from "@/lib/cars";
import { requireAdmin } from "../../_lib/admin-store";
import { latency, ok } from "../../_lib/response";
import { store } from "../../_lib/store";

export const dynamic = "force-dynamic";

const STATUSES: ReviewStatus[] = ["pending", "approved", "rejected"];

/** GET /api/admin/reviews?status=&q= — danh sách đánh giá cho admin kiểm duyệt */
export async function GET(request: Request) {
  await latency(80, 140);
  const auth = requireAdmin(request);
  if ("response" in auth) return auth.response;

  const url = new URL(request.url);
  const statusParam = url.searchParams.get("status") ?? "";
  const statusFilter = STATUSES.includes(statusParam as ReviewStatus)
    ? (statusParam as ReviewStatus)
    : null;
  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();

  const stats: AdminReviewStats = {
    total: store.reviews.length,
    pending: store.reviews.filter((review) => review.status === "pending").length,
    approved: store.reviews.filter((review) => review.status === "approved").length,
    rejected: store.reviews.filter((review) => review.status === "rejected").length,
  };

  const statusOrder: Record<ReviewStatus, number> = {
    pending: 0,
    rejected: 1,
    approved: 2,
  };

  const items: AdminReview[] = store.reviews
    .filter((review) => (statusFilter ? review.status === statusFilter : true))
    .map((review) => ({
      ...review,
      carName: getCarBySlug(review.carSlug)?.name ?? review.carSlug,
    }))
    .filter((review) => {
      if (!query) return true;
      return [review.carName, review.author, review.title, review.content]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => {
      const byStatus = statusOrder[a.status] - statusOrder[b.status];
      if (byStatus !== 0) return byStatus;
      return a.createdAt < b.createdAt ? 1 : -1;
    });

  const payload: AdminReviewListResponse = { items, stats };
  return ok(payload);
}
