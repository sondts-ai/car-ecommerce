import { API_CONFIG } from "../config";
import { buildQuery, http } from "../http";
import type {
  AdminReview,
  AdminReviewListParams,
  AdminReviewListResponse,
} from "../admin-types";
import type { ReviewDto, ReviewStatus, UpdateReviewPayload } from "../types";

type BackendAdminReview = Omit<AdminReview, "id" | "status"> & {
  id: number | string;
  status: "PENDING" | "APPROVED" | "REJECTED" | ReviewStatus;
};

const STATUS_MAP: Record<BackendAdminReview["status"], ReviewStatus> = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
};

const BACKEND_STATUS: Record<ReviewStatus, "PENDING" | "APPROVED" | "REJECTED"> = {
  pending: "PENDING",
  approved: "APPROVED",
  rejected: "REJECTED",
};

function mapReview(review: BackendAdminReview): AdminReview {
  return { ...review, id: String(review.id), status: STATUS_MAP[review.status] };
}

/**
 * Đánh giá được lưu trong customer-service khi bật backend thật,
 * hoặc trong mock API của Next.js khi chạy offline.
 */
function reviewBaseUrl(): string {
  return API_CONFIG.useBackendServices ? API_CONFIG.services.customer : API_CONFIG.baseUrl;
}

export const adminReviewApi = {
  async list(params: AdminReviewListParams = {}): Promise<AdminReviewListResponse> {
    const search = buildQuery({ status: params.status, q: params.q });
    const { data } = await http.get<{
      items: BackendAdminReview[];
      stats: AdminReviewListResponse["stats"];
    }>(`/admin/reviews${search}`, { baseUrl: reviewBaseUrl() });
    return { items: data.items.map(mapReview), stats: data.stats };
  },

  async update(id: string, payload: UpdateReviewPayload): Promise<ReviewDto> {
    const body = API_CONFIG.useBackendServices
      ? { ...payload, status: payload.status ? BACKEND_STATUS[payload.status] : undefined }
      : payload;
    const { data } = await http.put<BackendAdminReview>(
      `/admin/reviews/${encodeURIComponent(id)}`,
      body,
      { baseUrl: reviewBaseUrl() },
    );
    return mapReview(data);
  },

  async remove(id: string): Promise<void> {
    await http.delete(`/admin/reviews/${encodeURIComponent(id)}`, {
      baseUrl: reviewBaseUrl(),
    });
  },
};
