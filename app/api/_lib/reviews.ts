import type { ReviewEligibilityDto } from "@/lib/api/types";
import { store, type StoredUser } from "./store";

/** Đơn đặt cọc đã thanh toán / được xác nhận mới đủ điều kiện đánh giá. */
const ELIGIBLE_DEPOSIT_STATUSES = new Set(["paid", "confirmed", "completed"]);

/** Lịch lái thử đã gửi (kể cả đang chờ xác nhận), trừ lịch bị hủy / từ chối. */
const ELIGIBLE_TEST_DRIVE_STATUSES = new Set(["pending", "confirmed", "completed"]);

function contactMatchesCustomer(
  user: StoredUser,
  customer: { email?: string; phone?: string },
): boolean {
  return (
    customer.email?.toLowerCase() === user.email.toLowerCase() ||
    customer.phone === user.phone
  );
}

/**
 * Kiểm tra user hiện tại đã đặt cọc hoặc đặt lịch lái thử đúng mẫu xe hay chưa.
 * Đồng thời trả về đánh giá đang chờ duyệt / đã duyệt của chính user (nếu có)
 * để tránh gửi trùng.
 */
export function getReviewEligibility(
  user: StoredUser,
  carSlug: string,
): ReviewEligibilityDto {
  const deposit = store.deposits.find(
    (item) =>
      item.carSlug === carSlug &&
      ELIGIBLE_DEPOSIT_STATUSES.has(item.status) &&
      contactMatchesCustomer(user, item.customer),
  );

  const testDrive = store.testDrives.find(
    (item) =>
      item.carSlug === carSlug &&
      ELIGIBLE_TEST_DRIVE_STATUSES.has(item.status) &&
      store.testDriveOwners.get(item.id) === user.id,
  );

  const existingReview = store.reviews.find(
    (review) =>
      review.carSlug === carSlug &&
      review.userId === user.id &&
      (review.status === "pending" || review.status === "approved"),
  );

  const eligible = Boolean(deposit || testDrive);
  const canReview = eligible && !existingReview;

  let reason: string | undefined;
  if (existingReview?.status === "pending") {
    reason = "Bạn đã gửi đánh giá cho mẫu xe này và đang chờ kiểm duyệt.";
  } else if (existingReview?.status === "approved") {
    reason = "Bạn đã đánh giá mẫu xe này. Cảm ơn đóng góp của bạn!";
  } else if (!eligible) {
    reason =
      "Bạn cần đặt cọc hoặc đặt lịch lái thử mẫu xe này trước khi có thể đánh giá.";
  }

  return {
    canReview,
    hasDeposit: Boolean(deposit),
    hasTestDrive: Boolean(testDrive),
    reason,
    depositCode: deposit?.code,
    testDriveCode: testDrive?.code,
    existingReview,
  };
}
