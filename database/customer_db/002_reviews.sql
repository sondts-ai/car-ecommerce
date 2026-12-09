SET NAMES utf8mb4;

-- Idempotent migration for deployments whose customer_db predates vehicle reviews.
-- Reviews are submitted by customers who already placed a deposit or booked a
-- test drive, then moderated by an admin before becoming public.
USE customer_db;

CREATE TABLE IF NOT EXISTS customer_vehicle_reviews (
    id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id  BIGINT UNSIGNED NOT NULL,
    car_slug     VARCHAR(100)    NOT NULL,
    car_name     VARCHAR(150)    NOT NULL,
    rating       INT UNSIGNED    NOT NULL,
    title        VARCHAR(120)    NOT NULL,
    content      TEXT            NOT NULL,
    status       ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
    verified     BOOLEAN         NOT NULL DEFAULT TRUE,
    moderated_at DATETIME        DEFAULT NULL,
    created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_reviews_car_status (car_slug, status, created_at),
    KEY idx_reviews_customer (customer_id, created_at),
    CONSTRAINT fk_reviews_customer FOREIGN KEY (customer_id)
        REFERENCES customers (id) ON DELETE CASCADE,
    CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB COMMENT='Đánh giá mẫu xe của khách (có kiểm duyệt)';

-- Upgrade a table created by an earlier interim version that used TINYINT.
ALTER TABLE customer_vehicle_reviews MODIFY COLUMN rating INT UNSIGNED NOT NULL;
