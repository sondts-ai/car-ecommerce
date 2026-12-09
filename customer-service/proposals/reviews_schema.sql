-- IMPLEMENTED: the review schema is active in database/customer_db/schema.sql
-- and database/customer_db/002_reviews.sql. Kept as a short design reference.
USE customer_db;

CREATE TABLE IF NOT EXISTS customer_vehicle_reviews (
    id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id  BIGINT UNSIGNED NOT NULL COMMENT 'FK -> customers.id',
    car_slug     VARCHAR(100)    NOT NULL COMMENT 'Slug mẫu xe, khớp với carSlug của frontend',
    car_name     VARCHAR(150)    NOT NULL COMMENT 'Snapshot tên xe cho trang kiểm duyệt',
    rating       INT UNSIGNED    NOT NULL COMMENT '1..5',
    title        VARCHAR(120)    NOT NULL,
    content      TEXT            NOT NULL,
    status       ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
    verified     BOOLEAN         NOT NULL DEFAULT TRUE COMMENT 'Khách đã cọc / lái thử',
    moderated_at DATETIME        DEFAULT NULL,
    created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_reviews_car_status (car_slug, status, created_at),
    KEY idx_reviews_customer (customer_id, created_at),
    CONSTRAINT fk_reviews_customer FOREIGN KEY (customer_id)
        REFERENCES customers (id) ON DELETE CASCADE,
    CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB COMMENT='Đánh giá mẫu xe của khách (có kiểm duyệt)';
