-- ============================================================================
-- Sửa dữ liệu tiếng Việt bị lỗi mã hoá (mojibake) trong các database.
--
-- Nguyên nhân: dữ liệu seed cũ được nạp trước khi thêm `SET NAMES utf8mb4;`,
-- nên chuỗi UTF-8 bị hiểu nhầm thành latin1 rồi lưu lại thành UTF-8 hai lớp
-- (ví dụ "Hà Nội" → "HÃ  Ná»™i").
--
-- Cách chạy (một lần cho database đã có dữ liệu):
--   mysql -h127.0.0.1 -P3306 -uroot -p --default-character-set=utf8mb4 \
--         < database/fix_utf8_mojibake.sql
--
-- Script chỉ cập nhật những dòng còn chứa ký tự lỗi, an toàn khi chạy lại.
-- Database mới tạo từ schema/seed (đã có SET NAMES utf8mb4) không cần chạy file này.
-- ============================================================================

SET NAMES utf8mb4;

UPDATE vehicle_db.branches
SET name = CONVERT(BINARY(CONVERT(name USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(name, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.branches
SET address = CONVERT(BINARY(CONVERT(address USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(address, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.brands
SET description = CONVERT(BINARY(CONVERT(description USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(description, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.car_models
SET description = CONVERT(BINARY(CONVERT(description USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(description, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.categories
SET description = CONVERT(BINARY(CONVERT(description USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(description, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.vehicles
SET color = CONVERT(BINARY(CONVERT(color USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(color, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.vehicles
SET description = CONVERT(BINARY(CONVERT(description USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(description, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE vehicle_db.inventory_history
SET reason = CONVERT(BINARY(CONVERT(reason USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(reason, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE customer_db.customer_addresses
SET receiver_name = CONVERT(BINARY(CONVERT(receiver_name USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(receiver_name, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE customer_db.customer_addresses
SET address = CONVERT(BINARY(CONVERT(address USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(address, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');

UPDATE auth_db.roles
SET description = CONVERT(BINARY(CONVERT(description USING latin1)) USING utf8mb4)
WHERE REGEXP_LIKE(description, 'Ã|Â|Ä|Å|Æ|Ð|â€|áº|á»|Æ°|Æ¡|Ä‘', 'c');
