package vn.carsales.customer.api;

import jakarta.validation.constraints.*;
import java.util.List;

public final class ReviewDtos {
    private ReviewDtos() {}

    public record ReviewView(
            String id,
            String carSlug,
            String carName,
            String author,
            Integer rating,
            String title,
            String content,
            String createdAt,
            boolean verified,
            String status,
            String userId,
            String moderatedAt,
            String updatedAt) {}

    public record ListView(List<ReviewView> items) {}

    public record CreateInput(
            @NotBlank @Pattern(regexp = "^[a-zA-Z0-9-]{1,100}$") String carSlug,
            @Size(max = 150) String carName,
            @NotNull @Min(1) @Max(5) Integer rating,
            @Size(max = 120) String title,
            @NotBlank @Size(min = 20, max = 800) String content) {}

    public record EligibilityView(
            boolean canReview,
            boolean hasDeposit,
            boolean hasTestDrive,
            String reason,
            String depositCode,
            String testDriveCode,
            ReviewView existingReview) {}

    public record Stats(long total, long pending, long approved, long rejected) {}

    public record AdminListView(List<ReviewView> items, Stats stats) {}

    public record UpdateInput(
            String status,
            @Min(1) @Max(5) Integer rating,
            @Size(max = 120) String title,
            @Size(min = 20, max = 800) String content) {}
}
