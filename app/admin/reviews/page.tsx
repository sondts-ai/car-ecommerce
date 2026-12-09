"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  adminReviewApi,
  getErrorMessage,
  type AdminReview,
  type AdminReviewStats,
  type ReviewStatus,
} from "@/lib/api";
import { AdminModal, AlertBanner, formatDateTime } from "@/components/admin/AdminUi";

const STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};

const STATUS_TONES: Record<ReviewStatus, string> = {
  pending: "border-amber-300 bg-amber-50 text-amber-800",
  approved: "border-emerald-300 bg-emerald-50 text-emerald-800",
  rejected: "border-red-300 bg-red-50 text-red-800",
};

const STATUS_FILTERS: Array<ReviewStatus | "all"> = ["all", "pending", "approved", "rejected"];

const STATUS_OPTIONS: ReviewStatus[] = ["pending", "approved", "rejected"];

const EMPTY_STATS: AdminReviewStats = { total: 0, pending: 0, approved: 0, rejected: 0 };

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [stats, setStats] = useState<AdminReviewStats>(EMPTY_STATS);
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "all">("pending");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editing, setEditing] = useState<AdminReview | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editRating, setEditRating] = useState(5);
  const [editStatus, setEditStatus] = useState<ReviewStatus>("pending");
  const [saving, setSaving] = useState(false);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await adminReviewApi.list();
      setReviews(data.items);
      setStats(data.stats);
    } catch (err) {
      setError(getErrorMessage(err, "Không tải được danh sách đánh giá."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReviews();
  }, [fetchReviews]);

  const visibleReviews = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reviews.filter((review) => {
      if (statusFilter !== "all" && review.status !== statusFilter) return false;
      if (!query) return true;
      return [review.carName, review.author, review.title, review.content]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [reviews, search, statusFilter]);

  const updateStatus = async (review: AdminReview, status: ReviewStatus) => {
    const action =
      status === "approved" ? "duyệt" : status === "rejected" ? "từ chối" : "chuyển về chờ duyệt";
    if (!window.confirm(`Bạn muốn ${action} đánh giá của ${review.author}?`)) return;

    setBusyId(review.id);
    setError("");
    setSuccess("");
    try {
      await adminReviewApi.update(review.id, { status });
      setSuccess(`Đã ${action} đánh giá của ${review.author}.`);
      await fetchReviews();
    } catch (err) {
      setError(getErrorMessage(err, "Không cập nhật được trạng thái đánh giá."));
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (review: AdminReview) => {
    setEditing(review);
    setEditTitle(review.title);
    setEditContent(review.content);
    setEditRating(review.rating);
    setEditStatus(review.status);
  };

  const closeEdit = () => {
    if (saving) return;
    setEditing(null);
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    if (editContent.trim().length < 20) {
      setError("Nội dung đánh giá cần tối thiểu 20 ký tự.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await adminReviewApi.update(editing.id, {
        title: editTitle,
        content: editContent,
        rating: editRating,
        status: editStatus,
      });
      setSuccess(`Đã cập nhật đánh giá của ${editing.author}.`);
      setEditing(null);
      await fetchReviews();
    } catch (err) {
      setError(getErrorMessage(err, "Không lưu được đánh giá."));
    } finally {
      setSaving(false);
    }
  };

  const removeReview = async (review: AdminReview) => {
    if (!window.confirm(`Xoá vĩnh viễn đánh giá của ${review.author}?`)) return;
    setBusyId(review.id);
    setError("");
    setSuccess("");
    try {
      await adminReviewApi.remove(review.id);
      setSuccess("Đã xoá đánh giá.");
      await fetchReviews();
    } catch (err) {
      setError(getErrorMessage(err, "Không xoá được đánh giá."));
    } finally {
      setBusyId(null);
    }
  };

  const statCards: Array<{ key: keyof AdminReviewStats; label: string; tone: string }> = [
    { key: "total", label: "Tổng đánh giá", tone: "text-ink-950" },
    { key: "pending", label: "Chờ duyệt", tone: "text-amber-700" },
    { key: "approved", label: "Đã duyệt", tone: "text-emerald-700" },
    { key: "rejected", label: "Từ chối", tone: "text-red-700" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Kiểm duyệt — Car Service</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink-950">
          Kiểm duyệt đánh giá
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Duyệt, từ chối hoặc chỉnh sửa bình luận của khách trước khi hiển thị công khai.
        </p>
      </div>

      <AlertBanner type="error" message={error} onClose={() => setError("")} />
      <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.key} className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-600/60">
              {card.label}
            </p>
            <p className={`mt-1.5 font-display text-3xl font-semibold ${card.tone}`}>
              {stats[card.key]}
            </p>
          </div>
        ))}
      </div>

      <div className="card flex flex-wrap gap-3 p-4">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm mẫu xe, khách hàng hoặc nội dung..."
          className="field min-w-56 flex-1 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as ReviewStatus | "all")}
          className="field w-full py-2 text-sm sm:w-56"
        >
          {STATUS_FILTERS.map((status) => (
            <option key={status} value={status}>
              {status === "all" ? "Tất cả trạng thái" : STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => void fetchReviews()} className="btn-outline py-2 text-xs">
          Tải lại
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="border-b border-cream-200 bg-cream-50 text-xs uppercase tracking-wider text-ink-600">
              <tr>
                <th className="px-5 py-3.5">Khách hàng</th>
                <th className="px-5 py-3.5">Mẫu xe / Điểm</th>
                <th className="px-5 py-3.5">Nội dung</th>
                <th className="px-5 py-3.5">Trạng thái</th>
                <th className="px-5 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-ink-600">
                    Đang tải đánh giá...
                  </td>
                </tr>
              ) : visibleReviews.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-ink-600">
                    Không có đánh giá phù hợp.
                  </td>
                </tr>
              ) : (
                visibleReviews.map((review) => (
                  <tr key={review.id} className="align-top hover:bg-cream-50/70">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-ink-950">{review.author}</p>
                      <p className="mt-1 text-[11px] text-ink-500">
                        Gửi lúc {formatDateTime(review.createdAt)}
                      </p>
                      {review.moderatedAt && (
                        <p className="mt-0.5 text-[11px] text-ink-500">
                          Duyệt lúc {formatDateTime(review.moderatedAt)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-ink-900">{review.carName}</p>
                      <p className="mt-1 text-xs text-champagne-600">
                        {"★".repeat(review.rating)}
                        <span className="text-ink-600/25">{"★".repeat(5 - review.rating)}</span>
                      </p>
                    </td>
                    <td className="max-w-md whitespace-normal px-5 py-4">
                      <p className="font-semibold text-ink-900">{review.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-600">{review.content}</p>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STATUS_TONES[review.status]}`}
                      >
                        {STATUS_LABELS[review.status]}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        {review.status !== "approved" && (
                          <button
                            type="button"
                            disabled={busyId === review.id}
                            onClick={() => void updateStatus(review, "approved")}
                            className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 disabled:opacity-50"
                          >
                            Duyệt
                          </button>
                        )}
                        {review.status !== "rejected" && (
                          <button
                            type="button"
                            disabled={busyId === review.id}
                            onClick={() => void updateStatus(review, "rejected")}
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50"
                          >
                            Từ chối
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === review.id}
                          onClick={() => openEdit(review)}
                          className="rounded-lg border border-cream-300 bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 disabled:opacity-50"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          disabled={busyId === review.id}
                          onClick={() => void removeReview(review)}
                          className="rounded-lg border border-cream-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-50"
                        >
                          Xoá
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AdminModal
        open={Boolean(editing)}
        title="Sửa & kiểm duyệt đánh giá"
        subtitle={editing ? `${editing.author} · ${editing.carName}` : undefined}
        onClose={closeEdit}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={saveEdit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="review-status" className="field-label">
                Trạng thái
              </label>
              <select
                id="review-status"
                value={editStatus}
                onChange={(event) => setEditStatus(event.target.value as ReviewStatus)}
                className="field py-2 text-sm"
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="review-rating" className="field-label">
                Điểm đánh giá
              </label>
              <select
                id="review-rating"
                value={editRating}
                onChange={(event) => setEditRating(Number(event.target.value))}
                className="field py-2 text-sm"
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} sao
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="review-edit-title" className="field-label">
              Tiêu đề
            </label>
            <input
              id="review-edit-title"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              maxLength={80}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="review-edit-content" className="field-label">
              Nội dung đánh giá
            </label>
            <textarea
              id="review-edit-content"
              rows={6}
              value={editContent}
              onChange={(event) => setEditContent(event.target.value)}
              maxLength={800}
              className="field resize-none"
            />
            <p className="mt-1 text-right text-[11px] text-ink-600/50">
              {editContent.length}/800
            </p>
          </div>

          <div className="flex justify-end gap-2 border-t border-cream-200 pt-4">
            <button
              type="button"
              onClick={closeEdit}
              disabled={saving}
              className="btn-outline px-5 py-2 text-xs"
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className="btn-primary px-6 py-2 text-xs">
              {saving ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
