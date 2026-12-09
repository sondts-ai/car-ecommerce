# BÁO CÁO TIẾN ĐỘ DỰ ÁN CAR E-COMMERCE

**Ngày lập:** 07/12/2026  
**Tên dự án:** AutoWeb — Nền tảng thương mại điện tử kinh doanh ô tô  
**Phạm vi báo cáo:** Tiến độ chức năng, kiến trúc, kiểm thử và triển khai theo mã nguồn/tài liệu hiện có trong repository.

## 1. Tóm tắt

Dự án đã xây dựng được nền tảng bán ô tô theo kiến trúc microservices, gồm giao diện khách hàng và quản trị bằng Next.js, sáu backend Spring Boot, cơ sở dữ liệu MySQL tách theo service, API Gateway Nginx và pipeline Jenkins. Các luồng nghiệp vụ cốt lõi như tài khoản, hồ sơ khách hàng, đặt cọc, thanh toán mô phỏng, lịch lái thử và quản trị dữ liệu đã có phần backend tương ứng.

Phần còn cần hoàn thiện tập trung ở việc đưa catalog xe công khai và đánh giá ra khỏi mock, bổ sung cơ chế giữ xe nhất quán khi đặt cọc, tích hợp cổng thanh toán thật và xác nhận triển khai production trên môi trường EC2. Vì vậy, trạng thái phù hợp là **đã hoàn thành nền tảng và phần lớn chức năng cốt lõi; một số luồng khách hàng và triển khai production vẫn đang hoàn thiện**.

## 2. Tiến độ theo hạng mục

| Hạng mục | Tiến độ | Ghi chú |
|---|---|---|
| Giao diện khách hàng | Đã xây dựng | Trang chủ, tìm kiếm/danh sách và chi tiết xe, đăng nhập/đăng ký, hồ sơ, đặt cọc, lịch lái thử |
| Giao diện quản trị | Đã xây dựng | Dashboard; quản lý hãng, danh mục, dòng xe, xe, chi nhánh, đơn đặt cọc và lịch lái thử tại `/admin` |
| Auth và phân quyền | Đã xây dựng | Auth Service hỗ trợ đăng ký/đăng nhập và JWT; các service áp dụng xác thực/phân quyền theo vai trò |
| Hồ sơ và địa chỉ | Đã xây dựng | Customer Service quản lý hồ sơ, địa chỉ; tài khoản đăng ký có thể được tạo hồ sơ khách hàng |
| Danh mục và tồn kho quản trị | Đã xây dựng | Car Service và Inventory Service cung cấp API quản trị danh mục, xe, chi nhánh, ảnh và giấy tờ |
| Đặt cọc và lịch sử đơn | Đã xây dựng | Order Service lưu đơn và lịch sử trạng thái; API quản trị có thể theo dõi/cập nhật đơn |
| Thanh toán | Có luồng mô phỏng | Payment Service có xác thực JWT, kiểm tra quyền sở hữu đơn qua Order Service; chưa tích hợp VNPay/MoMo hoặc cổng thật |
| Đặt lịch lái thử | Đã xây dựng | Customer Service lưu lịch trong `customer_db`; hỗ trợ khách đặt và quản trị xác nhận/từ chối |
| Catalog công khai | Còn dùng mock | Danh sách, chi tiết và tình trạng xe phía khách chưa lấy trực tiếp từ Inventory Service |
| Đánh giá xe | Chưa hoàn thiện backend | Frontend/API mock; schema đánh giá mới là đề xuất, chưa áp dụng |
| Quên mật khẩu/OTP | Còn dùng mock | Chưa có quy trình reset token và gửi email thực tế |
| Cơ sở dữ liệu | Đã thiết kế | Năm database theo quyền sở hữu của từng service: auth, customer, order, payment và vehicle |
| Docker và API Gateway | Đã cấu hình | Docker Compose cho stack; Nginx định tuyến các API; có healthcheck |
| CI/CD | Đã cấu hình | Jenkinsfile có kiểm tra cấu hình, typecheck/build frontend, test backend, build image; push/deploy được điều kiện hóa theo môi trường và credentials |
| Production trên EC2 | Chưa xác nhận hoàn tất | Có compose production và script deploy/healthcheck/rollback; cần xác nhận credentials, môi trường và lần deploy thực tế |

## 3. Kiến trúc và công nghệ

- **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS.
- **Backend:** Java 21, Spring Boot 3, Spring Data JPA, Spring Security và JWT.
- **Các service:** Auth, Customer, Order, Car, Inventory và Payment.
- **Dữ liệu:** MySQL 8; mỗi service sở hữu database riêng, không dùng khóa ngoại vật lý xuyên database.
- **Giao tiếp:** Nginx API Gateway là điểm vào cho frontend; service giao tiếp nội bộ qua API khi cần.
- **Đóng gói/triển khai:** Docker, Docker Compose; Jenkins pipeline; script deploy EC2 hỗ trợ healthcheck và rollback.

## 4. Kiểm thử và minh chứng hiện có

Tài liệu trạng thái trong repository ghi nhận lần kiểm chứng gần nhất vào **27/11/2026**:

- Stack Docker Compose được khởi chạy; ghi nhận 9 container ở trạng thái healthy.
- Healthcheck gateway và frontend trả kết quả thành công.
- Frontend typecheck, cấu hình Nginx và cấu hình Compose được ghi nhận pass.
- Auth Service ghi nhận 6/6 test pass.
- Các API admin được kiểm tra trả 200 với token admin; endpoint nội bộ bị chặn qua gateway.
- Mã nguồn hiện có test JUnit/Spring Boot Test ở các service; Jenkinsfile cấu hình chạy test cho cả sáu service.

Các kết quả trên là **minh chứng được ghi trong tài liệu dự án**, không phải kết quả chạy lại trong ngày lập báo cáo. Cần chạy lại pipeline hoặc bộ kiểm thử trước khi trình bày như trạng thái kiểm chứng mới nhất.

## 5. Hạn chế và rủi ro còn lại

1. **Catalog công khai chưa dùng dữ liệu backend:** trải nghiệm xem xe và tình trạng xe chưa phản ánh dữ liệu Inventory Service.
2. **Đặt cọc chưa giữ xe thực tế:** Order Service hiện nhận snapshot xe từ client; chưa xác minh tồn kho/giá với Inventory Service và chưa ghi reservation hoặc tự hết hạn reservation.
3. **Thanh toán chỉ mô phỏng:** chưa có tích hợp cổng thanh toán, callback và xác thực chữ ký giao dịch.
4. **Đánh giá và khôi phục mật khẩu chưa chạy thật:** vẫn phụ thuộc mock; đánh giá chưa có schema được áp dụng.
5. **Production chưa có bằng chứng triển khai mới nhất:** pipeline và script đã có, nhưng cần xác nhận Jenkins credentials, EC2 và kết quả smoke test thực tế.
6. **Kiểm thử tích hợp với MySQL thật chưa được xác nhận:** phần lớn test backend được thiết kế để chạy với H2; cần thêm kiểm thử tích hợp xuyên service/database.

## 6. Kế hoạch ưu tiên tiếp theo

### Ưu tiên cao

1. Hoàn thiện API catalog công khai từ Inventory Service và chuyển frontend khỏi mock.
2. Bổ sung kiểm tra tồn kho, giá và giữ xe khi tạo đơn đặt cọc; xác định thời hạn và cơ chế giải phóng reservation.
3. Chạy lại Jenkins pipeline đầy đủ; lưu lại kết quả test/build gần nhất.
4. Xác nhận cấu hình credentials và môi trường EC2; deploy có kiểm soát, sau đó lưu kết quả healthcheck/smoke test.

### Ưu tiên sau

5. Tích hợp cổng thanh toán thật nếu nằm trong phạm vi dự án.
6. Thiết kế và triển khai đánh giá xe; bổ sung luồng quên mật khẩu/OTP có gửi email nếu cần.
7. Thực hiện kiểm thử tích hợp trên MySQL và kiểm thử các luồng xuyên service.

## 7. Kết luận

Dự án đã có kiến trúc triển khai được và nền tảng nghiệp vụ tương đối đầy đủ: giao diện khách hàng/quản trị, sáu backend service, cơ sở dữ liệu tách biệt, gateway và CI/CD. Các luồng tài khoản, hồ sơ, đơn đặt cọc, thanh toán mô phỏng, lịch lái thử và quản trị đã được hiện thực ở các mức độ khác nhau. Trọng tâm giai đoạn tiếp theo là kết nối catalog với tồn kho thật, bảo đảm giữ xe xuyên suốt quy trình đặt cọc, kiểm thử lại toàn hệ thống và xác minh triển khai production.

## 8. Tài liệu tham chiếu

- `README.md` — tổng quan, cách chạy, kiến trúc và trạng thái dự án.
- `docs/PROJECT_STATUS.md` — phân biệt luồng chạy thật/mock và các việc còn lại.
- `docs/STRUCTURE.md` — cấu trúc frontend và các route.
- `docs/CI_JENKINS.md`, `Jenkinsfile` — pipeline CI/CD và hướng dẫn vận hành.
- `order-service/README.md`, `customer-service/README.md` — phạm vi API và hạn chế nghiệp vụ.
