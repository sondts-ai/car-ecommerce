import type { ReviewStatus, UpdateReviewPayload } from "@/lib/api/types";
import { requireAdmin } from "../../../_lib/admin-store";
import { fail, latency, notFound, ok, parseBody, validationError } from "../../../_lib/response";
import { store } from "../../../_lib/store";

export const dynamic = "force-dynamic";

const STATUSES: ReviewStatus[] = ["pending", "approved", "rejected"];

/** PUT /api/admin/reviews/{id} — duyệt / từ chối / sửa nội dung đánh giá */
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  await latency(100, 200);
  const auth = requireAdmin(request);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const review = store.reviews.find((item) => item.id === id);
  if (!review) return notFound("Không tìm thấy đánh giá.");

  const body = await parseBody<UpdateReviewPayload>(request);
  if (!body) return validationError({}, "Body JSON không hợp lệ.");

  const errors: Record<string, string> = {};

  if (body.status !== undefined && !STATUSES.includes(body.status)) {
    errors.status = "Trạng thái kiểm duyệt không hợp lệ.";
  }

  let rating: number | undefined;
  if (body.rating !== undefined) {
    rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      errors.rating = "Điểm đánh giá phải từ 1 đến 5 sao.";
    }
  }

  let title: string | undefined;
  if (body.title !== undefined) {
    title = body.title.trim();
    if (title.length > 80) errors.title = "Tiêu đề tối đa 80 ký tự.";
  }

  let content: string | undefined;
  if (body.content !== undefined) {
    content = body.content.trim();
    if (content.length < 20) errors.content = "Nội dung đánh giá cần tối thiểu 20 ký tự.";
    if (content.length > 800) errors.content = "Nội dung đánh giá tối đa 800 ký tự.";
  }

  if (Object.keys(errors).length > 0) return validationError(errors);

  if (body.status !== undefined) {
    review.status = body.status;
    review.moderatedAt = body.status === "pending" ? undefined : new Date().toISOString();
  }
  if (rating !== undefined) review.rating = rating;
  if (title !== undefined) review.title = title || "Đánh giá của tôi";
  if (content !== undefined) review.content = content;
  review.updatedAt = new Date().toISOString();

  const message =
    body.status === "approved"
      ? "Đã duyệt đánh giá và hiển thị công khai."
      : body.status === "rejected"
        ? "Đã từ chối đánh giá."
        : "Đã cập nhật đánh giá.";

  return ok(review, { message });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  await latency(80, 160);
  const auth = requireAdmin(request);
  if ("response" in auth) return auth.response;

  const { id } = await context.params;
  const index = store.reviews.findIndex((item) => item.id === id);
  if (index === -1) return notFound("Không tìm thấy đánh giá.");

  const [removed] = store.reviews.splice(index, 1);
  return ok(removed, { message: "Đã xoá đánh giá." });
}

/** Tránh lỗi type khi endpoint chỉ hỗ trợ PUT/DELETE */
export async function GET() {
  return fail(405, "METHOD_NOT_ALLOWED", "Dùng PUT để cập nhật hoặc DELETE để xoá đánh giá.");
}
