package vn.carsales.customer.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.carsales.customer.domain.CustomerVehicleReview;
import vn.carsales.customer.domain.ReviewStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CustomerVehicleReviewRepository extends JpaRepository<CustomerVehicleReview, Long> {
    List<CustomerVehicleReview> findByCarSlugAndStatusOrderByCreatedAtDesc(String carSlug, ReviewStatus status);
    List<CustomerVehicleReview> findAllByOrderByCreatedAtDesc();
    List<CustomerVehicleReview> findByCustomerIdAndCarSlugAndStatusInOrderByCreatedAtDesc(
            Long customerId, String carSlug, Collection<ReviewStatus> statuses);
    Optional<CustomerVehicleReview> findFirstByCustomerIdAndCarSlugAndStatusInOrderByCreatedAtDesc(
            Long customerId, String carSlug, Collection<ReviewStatus> statuses);
}
