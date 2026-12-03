#!/usr/bin/env bash
# =============================================================
# Deploy Car E-commerce trên EC2 bằng Docker Compose.
#
# Chạy trên server (sau khi đã clone repo và tạo .env):
#   IMAGE_TAG=12-a1b2c3d ./scripts/deploy.sh
#   ./scripts/deploy.sh 12-a1b2c3d
#
# Jenkins gọi (khuyến nghị truyền cả prefix để không phụ thuộc .env):
#   IMAGE_PREFIX=<dockerhub-user> IMAGE_TAG=12-a1b2c3d ./scripts/deploy.sh
#
# Yêu cầu: Docker Engine + Docker Compose v2 (>= 2.20 để có --wait).
# =============================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

TAG="${IMAGE_TAG:-${1:-latest}}"
PREFIX="${IMAGE_PREFIX:-}"

COMPOSE_FILES=(-f docker-compose.yml -f docker-compose.prod.yml)

if [[ ! -f .env ]]; then
    echo "ERROR: thiếu file .env. Tạo từ .env.prod.example trước khi deploy." >&2
    exit 1
fi

read_env() {
    # Đọc giá trị từ .env (không export toàn bộ file để tránh lộ secret ra log)
    grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- || true
}

# IMAGE_PREFIX ưu tiên biến môi trường (Jenkins truyền) rồi mới tới .env.
if [[ -z "$PREFIX" ]]; then
    PREFIX="$(read_env IMAGE_PREFIX)"
fi
PREFIX="${PREFIX:-car-ecommerce}"

ENV_PREFIX="$(read_env IMAGE_PREFIX)"
if [[ -n "$ENV_PREFIX" && "$ENV_PREFIX" != "$PREFIX" ]]; then
    echo "WARN: IMAGE_PREFIX truyền vào ('$PREFIX') khác .env ('$ENV_PREFIX'). Dùng giá trị truyền vào." >&2
fi

export IMAGE_PREFIX="$PREFIX"
export IMAGE_TAG="$TAG"

FRONTEND_PORT="$(read_env FRONTEND_PORT)"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
GATEWAY_PORT="$(read_env GATEWAY_PORT)"
GATEWAY_PORT="${GATEWAY_PORT:-8080}"

ROLLBACK_ON_FAILURE="${ROLLBACK_ON_FAILURE:-true}"

current_tag() {
    local cid image
    cid="$(docker compose "${COMPOSE_FILES[@]}" ps -q frontend 2>/dev/null || true)"
    [[ -z "$cid" ]] && return 0
    image="$(docker inspect --format '{{.Config.Image}}' "$cid" 2>/dev/null || true)"
    [[ -z "$image" ]] && return 0
    echo "${image##*:}"
}

compose_up() {
    docker compose "${COMPOSE_FILES[@]}" up -d --no-build --remove-orphans --wait --wait-timeout 300
}

smoke_test() {
    curl -fsS "http://127.0.0.1:${GATEWAY_PORT}/healthz" >/dev/null
    echo "  gateway  : OK (port ${GATEWAY_PORT})"
    curl -fsS "http://127.0.0.1:${FRONTEND_PORT}/api/health" >/dev/null
    echo "  frontend : OK (port ${FRONTEND_PORT})"
}

rollback() {
    local prev_tag="$1"
    echo "==> Deploy thất bại. Rollback về tag cũ: ${prev_tag}" >&2
    export IMAGE_TAG="$prev_tag"
    docker compose "${COMPOSE_FILES[@]}" pull
    compose_up
    smoke_test || true
    echo "==> Rollback xong (tag ${prev_tag}). Image lỗi: ${TAG}" >&2
}

PREV_TAG="$(current_tag || true)"
echo "==> Deploy image : ${IMAGE_PREFIX}/*:${IMAGE_TAG}"
if [[ -n "$PREV_TAG" ]]; then
    echo "==> Tag đang chạy: ${PREV_TAG}"
fi
echo "==> Thư mục     : ${ROOT_DIR}"

echo "==> Pull image"
docker compose "${COMPOSE_FILES[@]}" pull

echo "==> Khởi động container và chờ healthy"
if ! compose_up; then
    if [[ "$ROLLBACK_ON_FAILURE" == "true" && -n "$PREV_TAG" && "$PREV_TAG" != "$TAG" ]]; then
        rollback "$PREV_TAG"
    fi
    exit 1
fi

echo "==> Trạng thái container"
docker compose "${COMPOSE_FILES[@]}" ps

echo "==> Smoke test"
if ! smoke_test; then
    if [[ "$ROLLBACK_ON_FAILURE" == "true" && -n "$PREV_TAG" && "$PREV_TAG" != "$TAG" ]]; then
        rollback "$PREV_TAG"
    fi
    exit 1
fi

echo "==> Deploy xong: ${IMAGE_TAG}"
