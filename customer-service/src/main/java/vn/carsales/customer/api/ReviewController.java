package vn.carsales.customer.api;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.carsales.customer.security.CustomerPrincipal;
import vn.carsales.customer.service.ReviewService;

@RestController
@RequestMapping("/api/v1/reviews")
public class ReviewController {
    private final ReviewService reviews;

    public ReviewController(ReviewService reviews) {
        this.reviews = reviews;
    }

    /** Đánh giá đã duyệt của một mẫu xe — công khai. */
    @GetMapping
    public ApiResponse<ReviewDtos.ListView> list(@RequestParam String carSlug) {
        return ApiResponse.ok("Approved reviews", reviews.listApproved(carSlug));
    }

    /** User hiện tại có đủ điều kiện đánh giá mẫu xe này không. */
    @GetMapping("/eligibility")
    public ApiResponse<ReviewDtos.EligibilityView> eligibility(Authentication authentication,
                                                               @RequestParam String carSlug) {
        return ApiResponse.ok("Review eligibility",
                reviews.eligibility(principal(authentication).userId(), carSlug));
    }

    /** Gửi đánh giá mới; review vào trạng thái chờ admin duyệt. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<ReviewDtos.ReviewView> create(Authentication authentication,
                                                     @Valid @RequestBody ReviewDtos.CreateInput input) {
        return ApiResponse.ok("Review submitted for moderation",
                reviews.create(principal(authentication).userId(), input));
    }

    private CustomerPrincipal principal(Authentication authentication) {
        return (CustomerPrincipal) authentication.getPrincipal();
    }
}
