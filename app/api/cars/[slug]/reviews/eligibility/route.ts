import { getCarBySlug } from "@/lib/cars";
import { getAuthUser, latency, notFound, ok, unauthorized } from "../../../../_lib/response";
import { getReviewEligibility } from "../../../../_lib/reviews";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

/** GET /api/cars/{slug}/reviews/eligibility — user có được đánh giá mẫu xe này không */
export async function GET(request: Request, context: Context) {
  await latency(80, 160);
  const { slug } = await context.params;
  if (!getCarBySlug(slug)) return notFound("Không tìm thấy mẫu xe.");

  const user = getAuthUser(request);
  if (!user) return unauthorized("Bạn cần đăng nhập để đánh giá.");

  return ok(getReviewEligibility(user, slug));
}
