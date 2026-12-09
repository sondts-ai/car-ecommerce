SET NAMES utf8mb4;

-- Idempotent migration: store the car model slug on order items so that
-- reviews can be tied to the exact model a customer deposited for.
USE order_db;

SET @has_car_slug := (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'order_db'
      AND TABLE_NAME = 'order_items'
      AND COLUMN_NAME = 'car_slug'
);

SET @sql := IF(
    @has_car_slug = 0,
    'ALTER TABLE order_items
        ADD COLUMN car_slug VARCHAR(100) DEFAULT NULL
            COMMENT ''Slug mẫu xe, dùng để xét điều kiện đánh giá'' AFTER vehicle_id,
        ADD KEY idx_order_items_car_slug (car_slug)',
    'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
