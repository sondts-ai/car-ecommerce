import type { Car } from "@/lib/cars";
import { API_CONFIG, ENDPOINTS } from "../config";
import { buildQuery, http } from "../http";
import type {
  AvailabilityDto,
  CarListQuery,
  CarListResult,
  CreateReviewPayload,
  ReviewDto,
  ReviewEligibilityDto,
} from "../types";

type BackendReview = Omit<ReviewDto, "id" | "status"> & {
  id: number | string;
  status: "PENDING" | "APPROVED" | "REJECTED" | ReviewDto["status"];
};

const REVIEW_STATUS_MAP: Record<BackendReview["status"], ReviewDto["status"]> = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  pending: "pending",
  approved: "approved",
  rejected: "rejected",
};

function mapReview(review: BackendReview): ReviewDto {
  return { ...review, id: String(review.id), status: REVIEW_STATUS_MAP[review.status] };
}

function reviewBaseUrl(): string | undefined {
  return API_CONFIG.useBackendServices ? API_CONFIG.services.customer : undefined;
}

export const carsApi = {
  /** GET /cars?q=&brands=&bodyTypes=&fuels=&priceRange=&sort=&page=&pageSize= */
  async list(query: CarListQuery = {}): Promise<CarListResult> {
    const search = buildQuery({
      q: query.q,
      brands: query.brands,
      bodyTypes: query.bodyTypes,
      fuels: query.fuels,
      priceRange: query.priceRange ?? undefined,
      sort: query.sort,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 12,
    });
    const { data, meta } = await http.get<{ items: Car[] }>(`${ENDPOINTS.cars.list}${search}`);
    return {
      items: data.items,
      meta: meta ?? { page: 1, pageSize: data.items.length, total: data.items.length, totalPages: 1 },
    };
  },

  /** GET /cars/{slug} */
  async getBySlug(slug: string): Promise<Car> {
    const { data } = await http.get<Car>(ENDPOINTS.cars.detail(slug));
    return data;
  },

  /** GET /cars/{slug}/availability — UC: Kiểm tra tình trạng xe */
  async checkAvailability(slug: string): Promise<AvailabilityDto> {
    const { data } = await http.get<AvailabilityDto>(ENDPOINTS.cars.availability(slug));
    return data;
  },

  /** POST /cars/{slug}/reserve — giữ xe sau khi thanh toán đặt cọc thành công */
  async reserve(slug: string, reservationId: string): Promise<{ unitsLeft: number }> {
    const { data } = await http.post<{ carSlug: string; unitsLeft: number; alreadyReserved: boolean }>(
      `/cars/${encodeURIComponent(slug)}/reserve`,
      { reservationId },
    );
    return { unitsLeft: data.unitsLeft };
  },

  /** GET /cars/{slug}/reviews */
  async listReviews(slug: string): Promise<ReviewDto[]> {
    const baseUrl = reviewBaseUrl();
    const path = baseUrl
      ? `/reviews?carSlug=${encodeURIComponent(slug)}`
      : ENDPOINTS.cars.reviews(slug);
    const { data } = await http.get<{ items: BackendReview[] }>(path, { baseUrl });
    return data.items.map(mapReview);
  },

  /** GET /cars/{slug}/reviews/eligibility — user đã cọc / lái thử chưa */
  async getReviewEligibility(slug: string): Promise<ReviewEligibilityDto> {
    const baseUrl = reviewBaseUrl();
    const path = baseUrl
      ? `/reviews/eligibility?carSlug=${encodeURIComponent(slug)}`
      : `${ENDPOINTS.cars.reviews(slug)}/eligibility`;
    const { data } = await http.get<Omit<ReviewEligibilityDto, "existingReview"> & {
      existingReview?: BackendReview | null;
    }>(path, { baseUrl });
    return {
      ...data,
      existingReview: data.existingReview ? mapReview(data.existingReview) : undefined,
    };
  },

  /** POST /cars/{slug}/reviews */
  async createReview(slug: string, payload: CreateReviewPayload): Promise<ReviewDto> {
    const baseUrl = reviewBaseUrl();
    const path = baseUrl ? "/reviews" : ENDPOINTS.cars.reviews(slug);
    const body = baseUrl ? { ...payload, carSlug: slug } : payload;
    const { data } = await http.post<BackendReview>(path, body, { baseUrl });
    return mapReview(data);
  },
};
