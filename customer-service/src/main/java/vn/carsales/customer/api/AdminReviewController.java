package vn.carsales.customer.api;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import vn.carsales.customer.service.ReviewService;

@RestController
@RequestMapping("/api/v1/admin/reviews")
public class AdminReviewController {
    private final ReviewService reviews;

    public AdminReviewController(ReviewService reviews) {
        this.reviews = reviews;
    }

    @GetMapping
    public ApiResponse<ReviewDtos.AdminListView> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String q) {
        return ApiResponse.ok("Review moderation list", reviews.adminList(status, q));
    }

    @PutMapping("/{id}")
    public ApiResponse<ReviewDtos.ReviewView> update(@PathVariable Long id,
                                                     @Valid @RequestBody ReviewDtos.UpdateInput input) {
        return ApiResponse.ok("Review updated", reviews.adminUpdate(id, input));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable Long id) {
        reviews.adminDelete(id);
        return ApiResponse.ok("Review deleted", null);
    }
}
