package vn.carsales.customer.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.carsales.customer.api.ReviewDtos;
import vn.carsales.customer.domain.*;
import vn.carsales.customer.repository.CustomerRepository;
import vn.carsales.customer.repository.CustomerVehicleReviewRepository;
import vn.carsales.customer.repository.TestDriveRepository;

import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ReviewService {
    private static final Set<ReviewStatus> BLOCKING_REVIEW_STATUSES =
            EnumSet.of(ReviewStatus.PENDING, ReviewStatus.APPROVED);
    private static final Set<TestDriveStatus> ELIGIBLE_TEST_DRIVE_STATUSES =
            EnumSet.of(TestDriveStatus.PENDING, TestDriveStatus.CONFIRMED, TestDriveStatus.COMPLETED);

    private final CustomerVehicleReviewRepository reviews;
    private final CustomerRepository customers;
    private final TestDriveRepository testDrives;
    private final OrderEligibilityClient deposits;

    public ReviewService(CustomerVehicleReviewRepository reviews,
                         CustomerRepository customers,
                         TestDriveRepository testDrives,
                         OrderEligibilityClient deposits) {
        this.reviews = reviews;
        this.customers = customers;
        this.testDrives = testDrives;
        this.deposits = deposits;
    }

    @Transactional(readOnly = true)
    public ReviewDtos.ListView listApproved(String carSlug) {
        validateCarSlug(carSlug);
        List<CustomerVehicleReview> items =
                reviews.findByCarSlugAndStatusOrderByCreatedAtDesc(carSlug, ReviewStatus.APPROVED);
        return new ReviewDtos.ListView(views(items));
    }

    @Transactional(readOnly = true)
    public ReviewDtos.EligibilityView eligibility(Long userId, String carSlug) {
        validateCarSlug(carSlug);
        Customer customer = customers.findByUserId(userId).orElse(null);
        TestDrive testDrive = testDrives
                .findFirstByUserIdAndCarSlugAndStatusInOrderByCreatedAtDesc(
                        userId, carSlug, ELIGIBLE_TEST_DRIVE_STATUSES)
                .orElse(null);
        OrderEligibilityClient.DepositEligibilityView deposit = customer == null
                ? new OrderEligibilityClient.DepositEligibilityView(false, null)
                : deposits.deposit(customer.getId(), carSlug);
        CustomerVehicleReview existing = customer == null ? null
                : reviews.findFirstByCustomerIdAndCarSlugAndStatusInOrderByCreatedAtDesc(
                        customer.getId(), carSlug, BLOCKING_REVIEW_STATUSES).orElse(null);

        boolean eligible = deposit.eligible() || testDrive != null;
        boolean canReview = customer != null && eligible && existing == null;

        String reason = null;
        if (customer == null) {
            reason = "Bạn cần hoàn thiện hồ sơ khách hàng trước khi đánh giá.";
        } else if (existing != null && existing.getStatus() == ReviewStatus.PENDING) {
            reason = "Bạn đã gửi đánh giá cho mẫu xe này và đang chờ kiểm duyệt.";
        } else if (existing != null && existing.getStatus() == ReviewStatus.APPROVED) {
            reason = "Bạn đã đánh giá mẫu xe này. Cảm ơn đóng góp của bạn!";
        } else if (!eligible) {
            reason = "Bạn cần đặt cọc hoặc đặt lịch lái thử mẫu xe này trước khi có thể đánh giá.";
        }

        Map<Long, Customer> customerMap = customer == null
                ? Map.of()
                : Map.of(customer.getId(), customer);
        return new ReviewDtos.EligibilityView(
                canReview,
                deposit.eligible(),
                testDrive != null,
                reason,
                deposit.orderCode(),
                testDrive == null ? null : testDrive.getCode(),
                existing == null ? null : view(existing, customerMap));
    }

    @Transactional
    public ReviewDtos.ReviewView create(Long userId, ReviewDtos.CreateInput input) {
        Customer customer = customers.findByUserId(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Bạn cần hoàn thiện hồ sơ khách hàng trước khi đánh giá."));
        String carSlug = input.carSlug().trim();

        CustomerVehicleReview existing = reviews
                .findFirstByCustomerIdAndCarSlugAndStatusInOrderByCreatedAtDesc(
                        customer.getId(), carSlug, BLOCKING_REVIEW_STATUSES)
                .orElse(null);
        if (existing != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Bạn đã gửi đánh giá cho mẫu xe này rồi.");
        }

        boolean hasTestDrive = testDrives
                .findFirstByUserIdAndCarSlugAndStatusInOrderByCreatedAtDesc(
                        userId, carSlug, ELIGIBLE_TEST_DRIVE_STATUSES)
                .isPresent();
        boolean hasDeposit = deposits.deposit(customer.getId(), carSlug).eligible();
        if (!hasTestDrive && !hasDeposit) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Bạn cần đặt cọc hoặc đặt lịch lái thử mẫu xe này trước khi có thể đánh giá.");
        }

        CustomerVehicleReview review = new CustomerVehicleReview();
        review.setCustomerId(customer.getId());
        review.setCarSlug(carSlug);
        review.setCarName(input.carName() == null || input.carName().isBlank()
                ? carSlug : input.carName().trim());
        review.setRating(input.rating());
        review.setTitle(input.title() == null || input.title().isBlank()
                ? "Đánh giá của tôi" : input.title().trim());
        review.setContent(input.content().trim());
        review.setStatus(ReviewStatus.PENDING);
        review.setVerified(true);
        CustomerVehicleReview saved = reviews.saveAndFlush(review);
        return view(saved, Map.of(customer.getId(), customer));
    }

    @Transactional(readOnly = true)
    public ReviewDtos.AdminListView adminList(String statusText, String q) {
        ReviewStatus filter = parseStatusOrNull(statusText);
        List<CustomerVehicleReview> all = reviews.findAllByOrderByCreatedAtDesc();
        ReviewDtos.Stats stats = new ReviewDtos.Stats(
                all.size(),
                all.stream().filter(r -> r.getStatus() == ReviewStatus.PENDING).count(),
                all.stream().filter(r -> r.getStatus() == ReviewStatus.APPROVED).count(),
                all.stream().filter(r -> r.getStatus() == ReviewStatus.REJECTED).count());

        List<CustomerVehicleReview> filtered = all.stream()
                .filter(r -> filter == null || r.getStatus() == filter)
                .toList();
        List<ReviewDtos.ReviewView> views = views(filtered);
        String query = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        if (!query.isEmpty()) {
            views = views.stream()
                    .filter(v -> String.join(" ",
                                    v.carName(), v.author(), v.title(), v.content())
                            .toLowerCase(Locale.ROOT).contains(query))
                    .toList();
        }
        List<ReviewDtos.ReviewView> ordered = new ArrayList<>(views);
        ordered.sort(Comparator
                .comparingInt((ReviewDtos.ReviewView v) -> statusOrder(v.status()))
                .thenComparing(ReviewDtos.ReviewView::createdAt, Comparator.reverseOrder()));
        return new ReviewDtos.AdminListView(ordered, stats);
    }

    @Transactional
    public ReviewDtos.ReviewView adminUpdate(Long id, ReviewDtos.UpdateInput input) {
        CustomerVehicleReview review = reviews.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy đánh giá."));

        if (input.status() != null) {
            ReviewStatus status = parseStatusOrNull(input.status());
            if (status == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Trạng thái kiểm duyệt không hợp lệ.");
            }
            review.setStatus(status);
            review.setModeratedAt(status == ReviewStatus.PENDING ? null : LocalDateTime.now());
        }
        if (input.rating() != null) review.setRating(input.rating());
        if (input.title() != null) {
            String title = input.title().trim();
            review.setTitle(title.isEmpty() ? "Đánh giá của tôi" : title);
        }
        if (input.content() != null) {
            String content = input.content().trim();
            if (content.length() < 20) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Nội dung đánh giá cần tối thiểu 20 ký tự.");
            }
            review.setContent(content);
        }
        CustomerVehicleReview saved = reviews.saveAndFlush(review);
        return view(saved, Map.of());
    }

    @Transactional
    public void adminDelete(Long id) {
        CustomerVehicleReview review = reviews.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy đánh giá."));
        reviews.delete(review);
    }

    private List<ReviewDtos.ReviewView> views(List<CustomerVehicleReview> items) {
        Set<Long> customerIds = items.stream()
                .map(CustomerVehicleReview::getCustomerId)
                .collect(Collectors.toSet());
        Map<Long, Customer> customerMap = customers.findAllById(customerIds).stream()
                .collect(Collectors.toMap(Customer::getId, Function.identity()));
        return items.stream().map(r -> view(r, customerMap)).toList();
    }

    private ReviewDtos.ReviewView view(CustomerVehicleReview review, Map<Long, Customer> customerMap) {
        Customer customer = customerMap.get(review.getCustomerId());
        if (customer == null) {
            customer = customers.findById(review.getCustomerId()).orElse(null);
        }
        return new ReviewDtos.ReviewView(
                String.valueOf(review.getId()),
                review.getCarSlug(),
                review.getCarName(),
                customer == null ? "Khách hàng AutoWeb" : customer.getFullName(),
                review.getRating(),
                review.getTitle(),
                review.getContent(),
                review.getCreatedAt() == null ? null : review.getCreatedAt().toString(),
                review.isVerified(),
                review.getStatus().name().toLowerCase(Locale.ROOT),
                customer == null ? null : String.valueOf(customer.getUserId()),
                review.getModeratedAt() == null ? null : review.getModeratedAt().toString(),
                review.getUpdatedAt() == null ? null : review.getUpdatedAt().toString());
    }

    private ReviewStatus parseStatusOrNull(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return ReviewStatus.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private int statusOrder(String status) {
        return switch (status) {
            case "pending" -> 0;
            case "rejected" -> 1;
            default -> 2;
        };
    }

    private void validateCarSlug(String carSlug) {
        if (carSlug == null || !carSlug.matches("^[a-zA-Z0-9-]{1,100}$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mẫu xe không hợp lệ.");
        }
    }
}
