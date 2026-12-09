package vn.carsales.customer.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import vn.carsales.customer.api.ApiResponse;
import java.time.Duration;

/**
 * Kiểm tra điều kiện đặt cọc qua Order Service (gọi nội bộ, không qua gateway).
 * Nếu Order Service không sẵn sàng thì trả về false để không chặn oan khách
 * vẫn còn điều kiện lái thử.
 */
@Component
public class OrderEligibilityClient {
    private static final Logger log = LoggerFactory.getLogger(OrderEligibilityClient.class);
    private static final ParameterizedTypeReference<ApiResponse<DepositEligibilityView>> TYPE =
            new ParameterizedTypeReference<>() {};

    private final RestClient client;
    private final String internalKey;

    public OrderEligibilityClient(RestClient.Builder builder,
                                  @Value("${app.order-service.base-url}") String baseUrl,
                                  @Value("${app.internal-key}") String internalKey) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(4));
        this.client = builder.baseUrl(baseUrl).requestFactory(factory).build();
        this.internalKey = internalKey;
    }

    public DepositEligibilityView deposit(Long customerId, String carSlug) {
        if (customerId == null || carSlug == null || carSlug.isBlank()) {
            return new DepositEligibilityView(false, null);
        }
        try {
            ApiResponse<DepositEligibilityView> response = client.get()
                    .uri(uri -> uri.path("/api/v1/me/internal/reviews/deposit-eligibility")
                            .queryParam("customerId", customerId)
                            .queryParam("carSlug", carSlug)
                            .build())
                    .header("X-Internal-Key", internalKey)
                    .retrieve()
                    .body(TYPE);
            if (response == null || !response.success() || response.data() == null) {
                return new DepositEligibilityView(false, null);
            }
            return response.data();
        } catch (RestClientException ex) {
            log.warn("Cannot verify deposit eligibility from order-service: {}", ex.getMessage());
            return new DepositEligibilityView(false, null);
        }
    }

    public record DepositEligibilityView(boolean eligible, String orderCode) {}
}
