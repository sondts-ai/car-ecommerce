# Cơ sở dữ liệu hệ thống bán ô tô (MySQL 8+)

Thiết kế database theo kiến trúc **microservices**, mỗi service sở hữu một database riêng.

## 1. Cấu trúc thư mục

```
database/
├── auth_db/
│   ├── schema.sql
│   └── seed.sql
├── customer_db/
│   ├── schema.sql
│   ├── seed.sql
│   ├── 001_test_drives.sql
│   └── 002_reviews.sql
├── vehicle_db/
│   ├── schema.sql
│   └── seed.sql
├── order_db/
│   ├── schema.sql
│   ├── seed.sql
│   └── 001_order_item_car_slug.sql
└── payment_db/
    ├── schema.sql
    └── seed.sql
```

Mỗi database gồm:

- `schema.sql`: tạo database, bảng, khóa ngoại, index, check constraint.
- `seed.sql`: dữ liệu mẫu (chạy sau `schema.sql`).

## 2. Thứ tự chạy

Chạy lần lượt theo thứ tự nghiệp vụ:

```bash
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/auth_db/schema.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/auth_db/seed.sql

mysql -h127.0.0.1 -P3306 -ucar_app -p < database/customer_db/schema.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/customer_db/seed.sql

mysql -h127.0.0.1 -P3306 -ucar_app -p < database/vehicle_db/schema.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/vehicle_db/seed.sql

mysql -h127.0.0.1 -P3306 -ucar_app -p < database/order_db/schema.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/order_db/seed.sql

mysql -h127.0.0.1 -P3306 -ucar_app -p < database/payment_db/schema.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/payment_db/seed.sql
```

Nếu database đã được tạo từ trước, chạy thêm các migration (idempotent, chạy lại được):

```bash
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/customer_db/001_test_drives.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/customer_db/002_reviews.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/order_db/001_order_item_car_slug.sql
mysql -h127.0.0.1 -P3306 -ucar_app -p < database/fix_utf8_mojibake.sql
```

`fix_utf8_mojibake.sql` sửa các dữ liệu tiếng Việt bị lỗi mã hoá (ví dụ
`Showroom HÃ  Ná»™i` → `Showroom Hà Nội`) trong database đã seed từ phiên bản cũ.
Database mới tạo từ `schema.sql` + `seed.sql` (đã có `SET NAMES utf8mb4`) không
cần chạy file này.

`002_reviews.sql` tạo bảng đánh giá mẫu xe có kiểm duyệt; `001_order_item_car_slug.sql`
bổ sung `order_items.car_slug` để xác định khách đã đặt cọc đúng mẫu xe hay chưa.

Trong DBeaver: mở từng file `schema.sql` → **Execute script** (Alt+X), sau đó mở `seed.sql` → **Execute script**.
Các file dùng `CREATE ... IF NOT EXISTS` và `INSERT IGNORE` nên có thể chạy lại nhiều lần.

## 3. Thông tin kết nối

| Thông số | Giá trị |
|---|---|
| Host | `localhost` (hoặc `127.0.0.1`) |
| Port | `3306` |
| User ứng dụng | `car_app` |
| Password | `CarApp@123` |
| Database | `auth_db`, `customer_db`, `vehicle_db`, `order_db`, `payment_db` |

Tạo user ứng dụng (chạy bằng tài khoản admin MySQL):

```sql
CREATE USER IF NOT EXISTS 'car_app'@'%' IDENTIFIED BY 'CarApp@123';
GRANT ALL PRIVILEGES ON auth_db.*     TO 'car_app'@'%';
GRANT ALL PRIVILEGES ON customer_db.* TO 'car_app'@'%';
GRANT ALL PRIVILEGES ON vehicle_db.*  TO 'car_app'@'%';
GRANT ALL PRIVILEGES ON order_db.*    TO 'car_app'@'%';
GRANT ALL PRIVILEGES ON payment_db.*  TO 'car_app'@'%';
FLUSH PRIVILEGES;
```

## 4. Thiết kế chi tiết

### A. `auth_db` – Auth Service (3 bảng)

| Bảng | Cột chính |
|---|---|
| `users` | `id`, `email` (UNIQUE), `password_hash`, `phone`, `status`, `created_at`, `updated_at` |
| `roles` | `id`, `name` (`CUSTOMER` / `ADMIN` / `STAFF`), `description` |
| `user_roles` | `user_id` + `role_id` (PK kép), FK CASCADE |

- Quan hệ N–N giữa `users` và `roles` qua `user_roles`.
- Mật khẩu seed: `Admin@123` (BCrypt).

### B. `customer_db` – Customer Service (4 bảng)

| Bảng | Cột chính |
|---|---|
| `customers` | `id`, `user_id` (UNIQUE, tham chiếu logic `auth_db.users.id`), `full_name`, `birthday`, `gender`, timestamps |
| `customer_addresses` | `id`, `customer_id` (FK), `receiver_name`, `phone`, `address`, `is_default` |
| `test_drives` | Lịch lái thử, khách, xe, showroom, thời gian và trạng thái; dữ liệu sở hữu bởi Customer Service |
| `customer_vehicle_reviews` | Đánh giá mẫu xe (rating, tiêu đề, nội dung, trạng thái duyệt) của khách đã cọc / lái thử |

- Ràng buộc mỗi khách chỉ có **1 địa chỉ mặc định** bằng generated column + UNIQUE.
- `customers.user_id` là tham chiếu logic xuyên service (không tạo FK vật lý).

### C. `vehicle_db` – Vehicle Service (11 bảng)

**Nhóm 1 – Danh mục xe**

| Bảng | Cột chính |
|---|---|
| `brands` | `id`, `name`, `logo_url`, `description` |
| `car_models` | `id`, `brand_id` (FK), `name`, `description` |
| `car_versions` | `id`, `model_id` (FK), `version_name`, `engine`, `transmission`, `fuel_type`, `seats` |
| `categories` | `id`, `name`, `description` |
| `car_model_categories` | `model_id` + `category_id` (N–N) |

**Nhóm 2 – Từng chiếc xe**

| Bảng | Cột chính |
|---|---|
| `vehicles` | `id`, `version_id` (FK), `vin` (UNIQUE), `license_plate`, `condition`, `year`, `color`, `mileage`, `price`, `description`, `status` |
| `vehicle_images` | `id`, `vehicle_id` (FK), `image_url`, `is_thumbnail`, `sort_order` |
| `vehicle_documents` | `id`, `vehicle_id` (FK), `document_type`, `file_url` |

- `condition`: `NEW` / `USED`; `status`: `AVAILABLE` / `RESERVED` / `SOLD` / `MAINTENANCE`.
- Ràng buộc: xe `NEW` phải có `mileage = 0`; mỗi xe tối đa 1 ảnh thumbnail.
- Mỗi dòng `vehicles` là **một chiếc xe cụ thể**, không phải một dòng xe.

**Nhóm 3 – Tồn kho**

| Bảng | Cột chính |
|---|---|
| `branches` | `id`, `name`, `address`, `phone` |
| `inventory` | `id`, `vehicle_id` (UNIQUE, FK), `branch_id` (FK), `quantity` = 1 |
| `inventory_history` | `id`, `vehicle_id` (FK), `old_status`, `new_status`, `reason` |

- `inventory` có UNIQUE trên `vehicle_id` và CHECK `quantity = 1`: mỗi chiếc xe nằm ở
  đúng một chi nhánh tại một thời điểm. Không dùng bảng này để đếm số lượng theo dòng xe.

### D. `order_db` – Order Service (6 bảng)

| Bảng | Cột chính |
|---|---|
| `carts` | `id`, `customer_id` (logic), `status`, timestamps |
| `cart_items` | `id`, `cart_id` (FK), `vehicle_id` (logic), `added_at` |
| `orders` | `id`, `order_code` (UNIQUE), `customer_id`, `subtotal`, `total_amount`, `deposit_amount`, `remaining_amount`, `status`, `reserved_until` |
| `order_items` | `id`, `order_id` (FK), `vehicle_id`, `car_slug`, `vehicle_name`, `vin`, `price` (snapshot) |
| `order_status_history` | `id`, `order_id` (FK), `old_status`, `new_status`, `note`, `changed_by` |
| `vehicle_reservations` | `id`, `vehicle_id`, `order_id` (FK), `customer_id`, `status`, `expires_at` |

- Trạng thái đơn: `PENDING_DEPOSIT → DEPOSIT_PAID → CONFIRMED →
  WAITING_REMAINING_PAYMENT → COMPLETED`, cùng các trạng thái kết thúc
  `CANCELLED`, `EXPIRED`, `REFUNDED`.
- `order_items` lưu snapshot tên xe / VIN / giá tại thời điểm đặt.
- Mỗi khách chỉ có 1 giỏ `ACTIVE` (generated column + UNIQUE).
- `vehicle_reservations` là cơ chế giữ xe: UNIQUE trên cột sinh
  `active_vehicle_id` bảo đảm mỗi chiếc xe chỉ có tối đa 1 reservation `ACTIVE`,
  ngăn 2 đơn hàng cùng giữ/mua thành công một chiếc xe.

### E. `payment_db` – Payment Service (3 bảng)

| Bảng | Cột chính |
|---|---|
| `payments` | `id`, `order_id` (logic), `payment_type` (`DEPOSIT` / `REMAINING`), `amount`, `status` |
| `payment_transactions` | `id`, `payment_id` (FK), `transaction_code` (UNIQUE), `gateway`, `response_code`, `transaction_status`, `paid_at` |
| `refunds` | `id`, `payment_id` (FK), `amount`, `reason`, `status` |

- Một đơn hàng có nhiều `payments` (cọc, phần còn lại, trả nhiều lần).
- Một `payment` có nhiều `payment_transactions` để hỗ trợ **retry** giao dịch.
- `payment_transactions.transaction_code` là UNIQUE để chống trùng giao dịch.

## 5. Dữ liệu mẫu

| Nhóm | Dữ liệu |
|---|---|
| Tài khoản | `admin@carsales.vn`, `customer@carsales.vn` – mật khẩu `Admin@123` |
| Vai trò | `CUSTOMER`, `ADMIN`, `STAFF` |
| Khách hàng | Nguyễn Văn Khách + 1 địa chỉ mặc định |
| Hãng / dòng xe | Toyota Camry, Honda CR-V, VinFast VF 8, Mercedes C 200 |
| Xe | 5 xe, gồm 3 xe Camry 2.0Q (NEW 0 km / USED 35.000 km / USED 50.000 km) đúng ví dụ |
| Chi nhánh | Hà Nội, TP.HCM, Đà Nẵng |

## 6. Quy ước thiết kế

- **Không dùng khóa ngoại vật lý xuyên database** (`user_id`, `customer_id`,
  `vehicle_id`, `order_id` chỉ là tham chiếu logic), đúng nguyên tắc mỗi service
  sở hữu database riêng.
- Trong từng database vẫn dùng đầy đủ FK, UNIQUE, CHECK, index.
- Mọi bảng dùng `InnoDB`, `utf8mb4`, `utf8mb4_0900_ai_ci`.
