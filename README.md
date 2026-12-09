# AutoWeb — Car E-commerce

Nền tảng thương mại điện tử bán ô tô gồm **frontend Next.js** (khách hàng + trang quản trị `/admin`) và **6 backend Spring Boot** chạy theo kiến trúc microservices, có API Gateway (Nginx), MySQL 8 và pipeline CI/CD bằng Jenkins.

> Tài khoản demo: `admin@carsales.vn` / `Admin@123` (ADMIN) · `customer@carsales.vn` / `Admin@123` (CUSTOMER)

---

## Mục lục

- [Kiến trúc](#kiến-trúc)
- [Công nghệ](#công-nghệ)
- [Cấu trúc repository](#cấu-trúc-repository)
- [Yêu cầu](#yêu-cầu)
- [Chạy nhanh bằng Docker](#chạy-nhanh-bằng-docker)
- [Dịch vụ và cổng](#dịch-vụ-và-cổng)
- [Tài khoản seed](#tài-khoản-seed)
- [Biến môi trường](#biến-môi-trường)
- [Chạy development không dùng Docker](#chạy-development-không-dùng-docker)
- [Database và DBeaver](#database-và-dbeaver)
- [API và tài liệu](#api-và-tài-liệu)
- [Kiểm thử](#kiểm-thử)
- [CI/CD với Jenkins](#cicd-với-jenkins)
- [Deploy production](#deploy-production)
- [Xử lý sự cố](#xử-lý-sự-cố)
- [Trạng thái dự án](#trạng-thái-dự-án)

---

## Kiến trúc

```
┌──────────────────────────── Trình duyệt ────────────────────────────┐
│  Next.js (khách hàng + /admin)          http://localhost:3000        │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ /api, /api/v1
                                ▼
┌──────────────────────── API Gateway (Nginx) :8080 ──────────────────┐
│  /api/v1/auth       → auth-service        :8081                      │
│  /api/v1/customers  → customer-service    :8082                      │
│  /api/v1/me         → order-service       :8083                      │
│  /api/v1/admin/*    → car/inventory/order :8084 / :8085 / :8083      │
│  /api/v1/payments   → payment-service     :8086                      │
└───────────────────────────────┬─────────────────────────────────────┘
                                ▼
                      MySQL 8 (host port 3307)
       auth_db · customer_db · order_db · payment_db · vehicle_db
```

- **Frontend** phục vụ cả giao diện khách hàng và quản trị (`/admin`), không có app admin riêng.
- **Backend** chỉ truy cập trong Docker network; trình duyệt đi qua gateway ở cổng `8080`.
- **MySQL** chỉ mở trên loopback `127.0.0.1:3307` (container nội bộ vẫn dùng `3306`).

---

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| Backend | Java 21, Spring Boot 3, Spring Data JPA, Spring Security + JWT |
| API Gateway | Nginx 1.27 Alpine |
| Database | MySQL 8.4, InnoDB, utf8mb4 |
| Hạ tầng | Docker, Docker Compose, Jenkins (LTS + JDK 21) |
| Kiểm thử | JUnit / Spring Boot Test (H2), TypeScript typecheck |

---

## Cấu trúc repository

```
.
├── app/                     # Next.js App Router (trang khách hàng + /admin + mock API)
├── components/              # UI components (site, admin, auth, profile…)
├── lib/                     # API client, catalog xe, tồn kho, booking
├── auth-service/            # Đăng ký / đăng nhập / JWT            :8081
├── customer-service/        # Hồ sơ, địa chỉ, lịch lái thử          :8082
├── order-service/           # Đơn đặt cọc, lịch sử đơn             :8083
├── car-service/             # Danh mục hãng / dòng / phiên bản     :8084
├── inventory-service/       # Xe cụ thể, chi nhánh, ảnh, giấy tờ    :8085
├── payment-service/         # Thanh toán đặt cọc + VNPay sandbox   :8086
├── database/                # Schema + seed cho 5 database
├── docker/
│   ├── nginx/default.conf   # Route API gateway
│   └── mysql/init/          # Tạo user app + init database
├── docs/                    # API, CI/CD, trạng thái, cấu trúc
├── Jenkinsfile              # Pipeline CI/CD
├── jenkins/                 # Dockerfile + plugins cho Jenkins
├── scripts/deploy.sh        # Deploy EC2 (pull + up --wait + smoke test + rollback)
├── docker-compose.yml       # Stack development / build local
├── docker-compose.prod.yml  # Overlay production (pull image, restart, log)
├── Dockerfile               # Image frontend Next.js
└── .env.example             # Mẫu biến môi trường frontend
```

---

## Yêu cầu

- **Docker Engine** và **Docker Compose v2** (≥ 2.20 để có `up --wait`)
- RAM khuyến nghị ≥ 8 GB nếu chạy toàn bộ stack + Jenkins
- (Tuỳ chọn) Node.js 20+, Java 21, Maven 3.9 nếu chạy dev trực tiếp
- (Tuỳ chọn) Tài khoản Docker Hub + EC2 nếu deploy production

---

## Chạy nhanh bằng Docker

```bash
# 1. Clone repo
git clone https://github.com/sondts-ai/car-ecommerce.git
cd car-ecommerce

# 2. (Tuỳ chọn) tạo .env từ mẫu để đổi mật khẩu/cổng
cp .env.prod.example .env

# 3. Build và chạy toàn bộ stack
docker compose up -d --build

# 4. Chờ tất cả container healthy
docker compose ps

# 5. Mở ứng dụng
#    Frontend : http://localhost:3000
#    Admin    : http://localhost:3000/admin
#    Gateway  : http://localhost:8080/healthz
```

Kiểm tra nhanh:

```bash
curl -fsS http://localhost:8080/healthz
curl -fsS http://localhost:3000/api/health
```

Dừng stack:

```bash
docker compose down          # giữ dữ liệu
docker compose down -v       # xoá luôn volume MySQL (reset database)
```

> Lần khởi tạo volume đầu tiên, MySQL tự chạy toàn bộ schema + seed trong `database/`.
> Nếu sửa file SQL mà volume đã tồn tại, cần `docker compose down -v` rồi chạy lại.

---

## Dịch vụ và cổng

| Service | Container | Cổng host | Cổng nội bộ | URL |
|---|---|---:|---:|---|
| Frontend (Next.js) | `car-ecommerce-frontend-1` | 3000 | 3000 | http://localhost:3000 |
| API Gateway (Nginx) | `car-ecommerce-api-gateway-1` | 8080 | 80 | http://localhost:8080 |
| MySQL | `car-ecommerce-mysql-1` | 3307 | 3306 | `127.0.0.1:3307` |
| auth-service | `car-ecommerce-auth-service-1` | — | 8081 | nội bộ |
| customer-service | `car-ecommerce-customer-service-1` | — | 8082 | nội bộ |
| order-service | `car-ecommerce-order-service-1` | — | 8083 | nội bộ |
| car-service | `car-ecommerce-car-service-1` | — | 8084 | nội bộ |
| inventory-service | `car-ecommerce-inventory-service-1` | — | 8085 | nội bộ |
| payment-service | `car-ecommerce-payment-service-1` | — | 8086 | nội bộ |
| Jenkins (riêng) | `jenkins` | 9090 | 8080 | http://localhost:9090 |

Có thể đổi cổng bằng biến môi trường: `FRONTEND_PORT`, `GATEWAY_PORT`, `MYSQL_PORT`.

---

## Tài khoản seed

| Vai trò | Email | Mật khẩu |
|---|---|---|
| ADMIN | `admin@carsales.vn` | `Admin@123` |
| CUSTOMER | `customer@carsales.vn` | `Admin@123` |

Đăng nhập admin tại `http://localhost:3000/admin/login`.

---

## Biến môi trường

### Frontend (`.env.local` khi chạy dev)

Sao chép từ `.env.example`:

```bash
cp .env.example .env.local
```

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `/api` | Base URL của mock API nội bộ Next.js |
| `NEXT_PUBLIC_USE_BACKEND_SERVICES` | `true` | Gọi backend Spring Boot thật |
| `NEXT_PUBLIC_USE_MOCK_API` | `true` | Dùng mock cho catalog / lái thử / OTP |
| `NEXT_PUBLIC_*_API_URL` | `http://localhost:8080/api/v1` | URL gateway cho từng nhóm API |

> `NEXT_PUBLIC_*` là **build-time** của Next.js. Khi deploy phải build lại frontend với URL public đúng; sửa `.env` lúc runtime không có tác dụng.

### Hạ tầng / production (`.env`, xem `.env.prod.example`)

| Biến | Ý nghĩa |
|---|---|
| `IMAGE_PREFIX`, `IMAGE_TAG` | Registry/namespace và tag image do CI push |
| `MYSQL_ROOT_PASSWORD`, `DB_USERNAME`, `DB_PASSWORD` | Thông tin MySQL |
| `JWT_SECRET` | Khoá ký JWT, **≥ 32 byte**, giống nhau ở mọi service |
| `JWT_ISSUER`, `ORDER_INTERNAL_KEY` | Cấu hình nội bộ |
| `CORS_ALLOWED_ORIGINS` | Origin frontend được phép gọi API |
| `FRONTEND_PORT`, `GATEWAY_PORT`, `MYSQL_BIND` | Cổng public / bind MySQL |

> Không commit file `.env` thật. `.env.prod.example` chỉ chứa placeholder.

---

## Chạy development không dùng Docker

Cần MySQL 8 đang chạy và đã import schema/seed trong `database/`.

### Backend

```bash
cd auth-service      && mvn spring-boot:run
cd customer-service  && mvn spring-boot:run
cd order-service     && mvn spring-boot:run
cd car-service       && mvn spring-boot:run
cd inventory-service && mvn spring-boot:run
cd payment-service   && mvn spring-boot:run
```

Mỗi service đọc cấu hình DB/JWT qua biến môi trường hoặc `application.yml`; xem README trong từng thư mục service.

### Frontend

```bash
cp .env.example .env.local
npm install
npm run dev
```

Nếu chạy trực tiếp từng service (không qua gateway), bỏ comment khối URL cổng trực tiếp trong `.env.local`:

```env
NEXT_PUBLIC_AUTH_API_URL=http://localhost:8081/api/v1
NEXT_PUBLIC_CUSTOMER_API_URL=http://localhost:8082/api/v1
NEXT_PUBLIC_ORDER_API_URL=http://localhost:8083/api/v1
NEXT_PUBLIC_ADMIN_CAR_API_URL=http://localhost:8084/api/v1
NEXT_PUBLIC_ADMIN_INVENTORY_API_URL=http://localhost:8085/api/v1
NEXT_PUBLIC_PAYMENT_API_URL=http://localhost:8086/api/v1
```

### VNPay sandbox

`payment-service` đã tích hợp VNPay (HMAC-SHA512). Cấu hình mặc định dùng sandbox
trong `payment-service/src/main/resources/application.yml`; có thể ghi đè bằng env:

```env
VNPAY_TMN_CODE=EVE0ERE4
VNPAY_HASH_SECRET=...
VNPAY_PAY_URL=https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html
VNPAY_RETURN_URL=http://localhost:8090/api/v1/payments/vnpay/return
VNPAY_FRONTEND_RETURN_URL=http://localhost:3000/payment/vnpay-result
```

Mức đặt cọc tối thiểu là **20.000.000 ₫** (UI, mock API và backend đều kiểm tra).
Khi chạy production, đổi `VNPAY_PAY_URL`/`VNPAY_RETURN_URL`/`VNPAY_FRONTEND_RETURN_URL`
sang domain public thật.

---

## Database và DBeaver

Dữ liệu nằm trong Docker volume **`car-ecommerce_mysql_data`**, thuộc container **`car-ecommerce-mysql-1`**. Host port là **3307**.

| Trường | Giá trị |
|---|---|
| Host | `127.0.0.1` |
| Port | **`3307`** |
| Database | `auth_db`, `customer_db`, `order_db`, `payment_db`, `vehicle_db` |
| User | `car_app` |
| Password | `CarApp@123` |
| Root (tuỳ chọn) | `root` / `root` |

> Máy có thể đang chạy một MySQL khác ở cổng **3306** (volume khác). Nếu DBeaver nối 3306 sẽ **không thấy** database của app. Luôn dùng **3307** cho project này.

Kiểm tra nhanh:

```bash
docker volume ls | grep car-ecommerce
docker inspect car-ecommerce-mysql-1 --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{println}}{{end}}'
docker exec -i car-ecommerce-mysql-1 mysql -uroot -proot -e "SHOW DATABASES;"
```

Chi tiết schema và migration: [`database/README.md`](./database/README.md).

---

## API và tài liệu

- Tổng hợp endpoint: [`docs/API.md`](./docs/API.md)
- Collection Postman: [`postman/`](./postman)
- Gateway health: `GET http://localhost:8080/healthz`
- Frontend health: `GET http://localhost:3000/api/health`

Các API chính đi qua gateway:

| Nhóm | Tiền tố |
|---|---|
| Auth | `/api/v1/auth/*` |
| Hồ sơ / địa chỉ | `/api/v1/customers/*` |
| Đơn đặt cọc của tôi | `/api/v1/me/*` |
| Thanh toán | `/api/v1/payments/*` |
| Lịch lái thử | `/api/v1/test-drives`, `/api/v1/admin/test-drives` |
| Quản trị danh mục | `/api/v1/admin/brands`, `categories`, `car-models`, `versions` |
| Quản trị kho xe | `/api/v1/admin/vehicles`, `vehicle-images`, `vehicle-documents`, `branches`, `stats` |
| Quản trị đơn | `/api/v1/admin/orders` |

---

## Kiểm thử

```bash
# Frontend
npm run typecheck
npm run build

# Backend (từng service)
cd auth-service && mvn -B test
cd ../customer-service && mvn -B test
# ... tương tự cho order, car, inventory, payment

# Toàn bộ CI step (giống Jenkins)
bash -n scripts/deploy.sh
IMAGE_PREFIX=ci-check IMAGE_TAG=ci-check \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q
```

Backend test dùng H2 nên không cần MySQL.

---

## CI/CD với Jenkins

Jenkins chạy bằng Docker, có sẵn JDK 21 + Maven 3.9 + Node 20 + Docker CLI + Compose:

```bash
export DOCKER_GID=$(stat -c '%g' /var/run/docker.sock)
docker compose -f docker-compose.jenkins.yml up -d --build

# UI: http://localhost:9090
docker logs -f jenkins
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

### Pipeline làm gì

| Stage | Nội dung |
|---|---|
| `Prepare` | Tính `IMAGE_TAG = <BUILD_NUMBER>-<git-sha7>`, quyết định push/deploy |
| `Validate compose + scripts` | `bash -n scripts/deploy.sh` + `docker compose config -q` |
| `Frontend: install, typecheck, build` | `npm ci` → `npm run typecheck` → `npm run build` |
| `Backend: test (parallel)` | `mvn test` song song cho 6 service |
| `Docker: build images` | Build 7 image (6 service + frontend) |
| `Docker: push to Docker Hub` | Push tag + `latest` (chỉ branch `main`, khi bật `PUSH_IMAGES`) |
| `Deploy to EC2` | SSH → `scripts/deploy.sh` (chỉ khi bật `DEPLOY`) |
| `Smoke test (public URL)` | `curl <PUBLIC_URL>/api/health` |

### Điều kiện để CD chạy

CD **chỉ chạy** khi tất cả điều kiện sau đúng:

1. Branch là `main`
2. `PUSH_IMAGES = true`
3. `IMAGE_PREFIX` khác `your-dockerhub-user` (là username Docker Hub thật)
4. `DEPLOY = true`
5. `DEPLOY_HOST` có giá trị (IP/DNS EC2)

Ngoài ra cần cấu hình trong Jenkins:

- Credential `dockerhub-credentials` (Docker Hub username + **Access Token**)
- Credential `ec2-ssh-key` (SSH private key, username `ubuntu` hoặc user EC2)

Hướng dẫn đầy đủ: [`docs/CI_JENKINS.md`](./docs/CI_JENKINS.md).

---

## Deploy production

### 1. Chuẩn bị EC2

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 git curl
sudo usermod -aG docker $USER   # logout/login lại

sudo mkdir -p /opt/car-ecommerce
sudo chown $USER:$USER /opt/car-ecommerce
git clone https://github.com/sondts-ai/car-ecommerce.git /opt/car-ecommerce
cd /opt/car-ecommerce

cp .env.prod.example .env
nano .env
#   IMAGE_PREFIX=<dockerhub-username>
#   IMAGE_TAG=latest
#   JWT_SECRET=<chuỗi ngẫu nhiên >= 32 byte>
#   DB_PASSWORD=<mật khẩu mạnh>
#   CORS_ALLOWED_ORIGINS=http://<EC2-IP>:3000
#   NEXT_PUBLIC_*_API_URL=http://<EC2-IP>:8080/api/v1
#   NEXT_PUBLIC_USE_MOCK_API=false

chmod +x scripts/deploy.sh
```

### 2. Deploy

Tự động qua Jenkins: chạy pipeline `main` với `IMAGE_PREFIX`, `PUSH_IMAGES=true`, `DEPLOY=true`, `DEPLOY_HOST`, `PUBLIC_URL`.

Thủ công trên EC2:

```bash
cd /opt/car-ecommerce
IMAGE_PREFIX=<dockerhub-username> IMAGE_TAG=<tag> ./scripts/deploy.sh
```

`deploy.sh` sẽ pull image, `up -d --no-build --wait`, smoke test gateway + frontend, và tự rollback về tag cũ nếu thất bại (khi `ROLLBACK_ON_FAILURE=true`).

---

## Xử lý sự cố

| Hiện tượng | Nguyên nhân / cách xử lý |
|---|---|
| DBeaver không thấy database app | Đang nối cổng **3306**. Đổi sang **3307**, user `car_app` / `CarApp@123` |
| `permission denied ... docker.sock` (Jenkins) | Thiếu `DOCKER_GID`. `export DOCKER_GID=$(stat -c '%g' /var/run/docker.sock)` rồi `up -d` lại |
| Frontend gọi `localhost:8081` sau deploy | `NEXT_PUBLIC_*` là build-time; build lại với `PUBLIC_API_BASE_URL` đúng |
| CORS lỗi trên trình duyệt | Đặt `CORS_ALLOWED_ORIGINS` đúng origin frontend |
| Container không healthy | `docker compose ps`, `docker compose logs -f <service>` |
| Cần reset database | `docker compose down -v && docker compose up -d --build` |
| Jenkins push lỗi `unauthorized` | Dùng Access Token, kiểm tra credential ID `dockerhub-credentials` |
| `--wait` không hỗ trợ | Nâng Docker Compose lên ≥ 2.20 trên EC2 |

---

## Trạng thái dự án

| Hạng mục | Trạng thái |
|---|---|
| 6 backend Spring Boot + JWT | ✅ chạy thật |
| Đặt cọc + thanh toán VNPay sandbox | ✅ Order + Payment Service |
| Lịch lái thử + admin duyệt | ✅ Customer Service |
| Admin UI (`/admin`) | ✅ Next.js |
| Catalog xe công khai | ⚠️ mock (`app/api/cars`) |
| Đánh giá / quên mật khẩu / OTP | ⚠️ mock |
| CI (build/test/push image) | ✅ Jenkins |
| CD (deploy EC2) | ⏳ code + script sẵn, chờ cấu hình credential/EC2 |

Chi tiết từng luồng và việc còn lại: [`docs/PROJECT_STATUS.md`](./docs/PROJECT_STATUS.md).
