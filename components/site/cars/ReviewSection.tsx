"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Car } from "@/lib/cars";
import { StarRating } from "@/components/ui/StarRating";
import { StarIcon } from "@/components/ui/icons";
import {
  ApiError,
  carsApi,
  getErrorDetails,
  getErrorMessage,
  hasSession,
  onAuthChange,
} from "@/lib/api";
import type { ReviewDto, ReviewEligibilityDto } from "@/lib/api/types";

type Review = {
  id: string;
  author: string;
  rating: number;
  date: string;
  title: string;
  content: string;
  verified: boolean;
};

const SEED_REVIEWS: Record<string, Review[]> = {
  default: [
    {
      id: "r1",
      author: "Trần Minh Quân",
      rating: 5,
      date: "12/10/2026",
      title: "Trải nghiệm mua xe rất chuyên nghiệp",
      content:
        "Đặt cọc online buổi tối, sáng hôm sau đã có chuyên viên gọi xác nhận. Xe giao đúng hẹn, nội thất sạch sẽ và được hướng dẫn sử dụng rất kỹ.",
      verified: true,
    },
    {
      id: "r2",
      author: "Nguyễn Thu Hà",
      rating: 4,
      date: "28/09/2026",
      title: "Xe vận hành êm, dịch vụ tốt",
      content:
        "Mình chọn bản màu trắng, nhận xe sau 9 ngày. Điểm trừ nhỏ là thời gian chờ làm hợp đồng hơi lâu, còn lại mọi thứ ổn.",
      verified: true,
    },
    {
      id: "r3",
      author: "Lê Hoàng Nam",
      rating: 5,
      date: "05/09/2026",
      title: "Đáng từng đồng",
      content:
        "Lái thử tại showroom Tây Hồ rồi quyết định luôn. Cảm giác lái chắc chắn, cách âm tốt, gia đình rất hài lòng.",
      verified: false,
    },
  ],
};

function toLocalReview(review: ReviewDto): Review {
  return {
    id: review.id,
    author: review.author,
    rating: review.rating,
    date: new Date(review.createdAt).toLocaleDateString("vi-VN"),
    title: review.title,
    content: review.content,
    verified: review.verified,
  };
}

export function ReviewSection({ car }: { car: Car }) {
  const [reviews, setReviews] = useState<Review[]>(SEED_REVIEWS.default);
  const [rating, setRating] = useState(5);
  const [hovered, setHovered] = useState(0);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [eligibility, setEligibility] = useState<ReviewEligibilityDto | null>(null);
  const [eligibilityError, setEligibilityError] = useState("");
  const [eligibilityLoading, setEligibilityLoading] = useState(true);

  /* Tải đánh giá đã duyệt từ API; nếu lỗi thì giữ dữ liệu mẫu */
  useEffect(() => {
    let cancelled = false;
    carsApi
      .listReviews(car.slug)
      .then((items) => {
        if (cancelled) return;
        if (items.length > 0) setReviews(items.map(toLocalReview));
      })
      .catch(() => {
        /* fallback: giữ SEED_REVIEWS */
      });
    return () => {
      cancelled = true;
    };
  }, [car.slug]);

  /* Kiểm tra user đã đặt cọc / đặt lịch lái thử mẫu xe này chưa */
  useEffect(() => {
    let cancelled = false;

    const loadEligibility = () => {
      if (!hasSession()) {
        if (cancelled) return;
        setLoggedIn(false);
        setEligibility(null);
        setEligibilityError("");
        setEligibilityLoading(false);
        return;
      }

      setEligibilityLoading(true);
      setEligibilityError("");
      carsApi
        .getReviewEligibility(car.slug)
        .then((data) => {
          if (cancelled) return;
          setLoggedIn(true);
          setEligibility(data);
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof ApiError && err.status === 401) {
            setLoggedIn(false);
            setEligibility(null);
          } else {
            setLoggedIn(true);
            setEligibilityError(
              getErrorMessage(err, "Không kiểm tra được điều kiện đánh giá. Vui lòng thử lại."),
            );
          }
        })
        .finally(() => {
          if (!cancelled) setEligibilityLoading(false);
        });
    };

    loadEligibility();
    const unsubscribe = onAuthChange(loadEligibility);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [car.slug]);

  const average = useMemo(() => {
    const total = reviews.reduce((sum, review) => sum + review.rating, 0);
    return reviews.length ? total / reviews.length : 0;
  }, [reviews]);

  const distribution = useMemo(() => {
    return [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((review) => review.rating === star).length;
      return { star, count, percent: reviews.length ? (count / reviews.length) * 100 : 0 };
    });
  }, [reviews]);

  const submitReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (content.trim().length < 20) {
      setError("Vui lòng chia sẻ ít nhất 20 ký tự để đánh giá hữu ích hơn.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const created = await carsApi.createReview(car.slug, {
        rating,
        title: title.trim() || undefined,
        content: content.trim(),
        carName: car.name,
      });
      setEligibility((prev) => ({
        canReview: false,
        hasDeposit: prev?.hasDeposit ?? false,
        hasTestDrive: prev?.hasTestDrive ?? false,
        existingReview: created,
        reason: "Bạn đã gửi đánh giá cho mẫu xe này và đang chờ kiểm duyệt.",
      }));
      setTitle("");
      setContent("");
      setRating(5);
    } catch (submitError) {
      const details = getErrorDetails(submitError);
      setError(
        details.content ??
          details.rating ??
          getErrorMessage(submitError, "Không thể gửi đánh giá. Vui lòng thử lại."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="danh-gia" className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Đánh giá & bình luận</p>
          <h2 className="mt-2 font-display text-2xl text-ink-950 sm:text-3xl">
            Khách hàng nói gì về {car.name}
          </h2>
        </div>
        <div className="flex items-center gap-3 rounded-full bg-white px-4 py-2 shadow-card">
          <span className="font-display text-2xl text-ink-950">{average.toFixed(1)}</span>
          <div>
            <StarRating value={average} size="sm" />
            <p className="mt-0.5 text-[11px] text-ink-600/60">{reviews.length} đánh giá</p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* Tổng quan */}
        <div className="h-fit rounded-2xl border border-cream-200 bg-white p-5 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-600/55">
            Phân bố điểm
          </p>
          <div className="mt-3 space-y-2">
            {distribution.map((item) => (
              <div key={item.star} className="flex items-center gap-2.5 text-xs text-ink-700">
                <span className="flex w-7 items-center gap-0.5">
                  {item.star}
                  <StarIcon className="h-3 w-3 text-champagne-400" />
                </span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream-200">
                  <span
                    className="block h-full rounded-full bg-champagne-400"
                    style={{ width: `${item.percent}%` }}
                  />
                </span>
                <span className="w-6 text-right text-ink-600/60">{item.count}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-xl bg-cream-100 p-3.5 text-[11px] leading-relaxed text-ink-700">
            96% khách hàng đã mua xe tại AutoWeb sẵn sàng giới thiệu cho bạn bè và người thân.
          </div>
        </div>

        {/* Danh sách + form */}
        <div className="space-y-4">
          {reviews.slice(0, 3).map((review) => (
            <article key={review.id} className="rounded-2xl border border-cream-200 bg-white p-5">
              <header className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-950 font-display text-sm text-champagne-300">
                    {review.author.charAt(0)}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink-950">{review.author}</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <StarRating value={review.rating} size="sm" />
                      <span className="text-[11px] text-ink-600/50">{review.date}</span>
                    </div>
                  </div>
                </div>
                {review.verified && (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-500">
                    Đã mua xe
                  </span>
                )}
              </header>
              <h3 className="mt-3 text-sm font-semibold text-ink-900">{review.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-700/85">{review.content}</p>
            </article>
          ))}

          {/* Form đánh giá / điều kiện */}
          <div className="rounded-2xl border border-cream-200 bg-white p-5 sm:p-6">
            <h3 className="font-display text-xl text-ink-950">Viết đánh giá của bạn</h3>
            <p className="mt-1 text-[13px] text-ink-600/70">
              Chỉ khách đã đặt cọc hoặc đặt lịch lái thử mẫu xe này mới có thể đánh giá. Mọi đánh
              giá đều được kiểm duyệt trước khi hiển thị.
            </p>

            {eligibilityLoading ? (
              <p className="mt-4 rounded-xl bg-cream-100 px-4 py-3 text-[13px] text-ink-600">
                Đang kiểm tra điều kiện đánh giá…
              </p>
            ) : !loggedIn ? (
              <div className="mt-4 rounded-xl border border-champagne-400/40 bg-champagne-50 px-4 py-4">
                <p className="text-[13px] text-ink-800">
                  Bạn cần đăng nhập bằng tài khoản đã đặt cọc hoặc đặt lịch lái thử để đánh giá.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/login" className="btn-primary px-5 py-2 text-xs">
                    Đăng nhập để đánh giá
                  </Link>
                  <Link href="/register" className="btn-outline px-5 py-2 text-xs">
                    Tạo tài khoản
                  </Link>
                </div>
              </div>
            ) : eligibilityError ? (
              <div className="mt-4 rounded-xl border border-red-300/70 bg-red-50 px-4 py-3 text-[13px] text-red-700">
                {eligibilityError}
              </div>
            ) : eligibility?.existingReview ? (
              <div
                className={`mt-4 rounded-xl border px-4 py-3 text-[13px] ${
                  eligibility.existingReview.status === "approved"
                    ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-700"
                    : "border-amber-400/40 bg-amber-50 text-amber-800"
                }`}
              >
                <p className="font-semibold">
                  {eligibility.existingReview.status === "approved"
                    ? "Đánh giá của bạn đã được duyệt và hiển thị công khai."
                    : "Đánh giá của bạn đang chờ admin kiểm duyệt."}
                </p>
                <p className="mt-1.5 leading-relaxed">
                  “{eligibility.existingReview.title}” — {eligibility.existingReview.content}
                </p>
              </div>
            ) : !eligibility?.canReview ? (
              <div className="mt-4 rounded-xl border border-cream-300 bg-cream-100 px-4 py-4">
                <p className="text-[13px] text-ink-800">
                  {eligibility?.reason ??
                    "Bạn cần đặt cọc hoặc đặt lịch lái thử mẫu xe này trước khi đánh giá."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/cars/${car.slug}/deposit`} className="btn-primary px-5 py-2 text-xs">
                    Đặt cọc xe này
                  </Link>
                  <Link
                    href={`/cars/${car.slug}/test-drive`}
                    className="btn-outline px-5 py-2 text-xs"
                  >
                    Đặt lịch lái thử
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={submitReview} className="mt-4 space-y-4">
                <div>
                  <p className="field-label">Chấm điểm</p>
                  <div className="flex items-center gap-1.5" onMouseLeave={() => setHovered(0)}>
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= (hovered || rating);
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          onMouseEnter={() => setHovered(star)}
                          aria-label={`${star} sao`}
                          aria-pressed={rating === star}
                          className="rounded p-0.5 transition-transform hover:scale-110"
                        >
                          <StarIcon
                            className={`h-7 w-7 transition-colors ${
                              active ? "text-champagne-400" : "text-ink-600/20"
                            }`}
                          />
                        </button>
                      );
                    })}
                    <span className="ml-2 text-xs font-medium text-ink-700">
                      {["Rất tệ", "Tệ", "Bình thường", "Tốt", "Tuyệt vời"][(hovered || rating) - 1]}
                    </span>
                  </div>
                </div>

                <div>
                  <label htmlFor="review-title" className="field-label">
                    Tiêu đề
                  </label>
                  <input
                    id="review-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={80}
                    placeholder="Ví dụ: Xe vận hành êm, dịch vụ chuyên nghiệp"
                    className="field"
                  />
                </div>

                <div>
                  <label htmlFor="review-content" className="field-label">
                    Nội dung đánh giá <span className="text-champagne-600">*</span>
                  </label>
                  <textarea
                    id="review-content"
                    rows={4}
                    value={content}
                    onChange={(event) => {
                      setContent(event.target.value);
                      if (error) setError("");
                    }}
                    maxLength={800}
                    placeholder="Cảm nhận của bạn về thiết kế, vận hành, dịch vụ và quá trình nhận xe…"
                    className={`field resize-none ${error ? "field-error" : ""}`}
                    aria-invalid={Boolean(error)}
                  />
                  <div className="mt-1 flex justify-between">
                    <span className="field-error-text !mt-0">{error}</span>
                    <span className="text-[11px] text-ink-600/50">{content.length}/800</span>
                  </div>
                </div>

                <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                  <p className="text-[11px] text-ink-600/55">
                    Đánh giá sẽ được kiểm duyệt trước khi hiển thị công khai.
                  </p>
                  <button type="submit" disabled={submitting} className="btn-primary px-7">
                    {submitting ? "Đang gửi…" : "Gửi đánh giá"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
