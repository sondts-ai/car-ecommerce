import { getCarBySlug } from "@/lib/cars";
import type { CreateReviewPayload, ReviewDto } from "@/lib/api/types";
import {
  fail,
  getAuthUser,
  latency,
  notFound,
  ok,
  parseBody,
  validationError,
} from "../../../_lib/response";
import { getReviewEligibility } from "../../../_lib/reviews";
import { store } from "../../../_lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

/** GET /api/cars/{slug}/reviews — chỉ trả về đánh giá đã được admin duyệt */
export async function GET(_request: Request, context: Context) {
  await latency(160, 280);
  const { slug } = await context.params;
  if (!getCarBySlug(slug)) return notFound("Không tìm thấy mẫu xe.");
  const items = store.reviews
    .filter((review) => review.carSlug === slug && review.status === "approved")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return ok({ items });
}

/** POST /api/cars/{slug}/reviews — chỉ khách đã cọc / lái thử mẫu xe mới được gửi */
export async function POST(request: Request, context: Context) {
  await latency(260, 420);
  const { slug } = await context.params;
  if (!getCarBySlug(slug)) return notFound("Không tìm thấy mẫu xe.");

  const user = getAuthUser(request);
  if (!user) {
    return fail(401, "UNAUTHORIZED", "Bạn cần đăng nhập để gửi đánh giá.");
  }

  const eligibility = getReviewEligibility(user, slug);
  if (!eligibility.canReview) {
    return fail(
      403,
      "REVIEW_NOT_ELIGIBLE",
      eligibility.reason ?? "Bạn chưa đủ điều kiện đánh giá mẫu xe này.",
    );
  }

  const body = await parseBody<CreateReviewPayload>(request);
  if (!body) return validationError({}, "Body JSON không hợp lệ.");

  const errors: Record<string, string> = {};
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = "Điểm đánh giá phải từ 1 đến 5 sao.";
  }
  const content = (body.content ?? "").trim();
  if (content.length < 20) errors.content = "Nội dung đánh giá cần tối thiểu 20 ký tự.";
  if (content.length > 800) errors.content = "Nội dung đánh giá tối đa 800 ký tự.";
  if (Object.keys(errors).length > 0) return validationError(errors);

  const review: ReviewDto = {
    id: `rv_${Date.now().toString(36)}`,
    carSlug: slug,
    author: user.fullName,
    rating,
    title: (body.title ?? "").trim() || "Đánh giá của tôi",
    content,
    createdAt: new Date().toISOString(),
    verified: eligibility.hasDeposit || eligibility.hasTestDrive,
    status: "pending",
    userId: user.id,
  };

  store.reviews.unshift(review);
  return ok(review, {
    status: 201,
    message: "Cảm ơn bạn! Đánh giá đã được gửi và đang chờ kiểm duyệt.",
  });
}
