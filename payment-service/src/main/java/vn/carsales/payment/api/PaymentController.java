package vn.carsales.payment.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import vn.carsales.payment.security.PaymentPrincipal;
import vn.carsales.payment.api.PaymentDtos.*;
import vn.carsales.payment.service.PaymentService;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {
    private final PaymentService payments;

    public PaymentController(PaymentService payments) {
        this.payments = payments;
    }

    @PostMapping("/intent")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<PaymentView> createDepositIntent(
            Authentication auth,
            @RequestHeader("Authorization") String token,
            @Valid @RequestBody DepositIntentRequest request) {
        return ApiResponse.ok("Deposit payment intent created",
                payments.createDepositIntent(principal(auth).userId(), token, request));
    }

    @PostMapping("/{paymentId}/confirm")
    public ApiResponse<PaymentView> confirmDeposit(
            Authentication auth,
            @RequestHeader("Authorization") String token,
            @PathVariable Long paymentId,
            @Valid @RequestBody(required = false) ConfirmRequest request) {
        return ApiResponse.ok("Deposit payment confirmed",
                payments.confirmDeposit(principal(auth).userId(), token, paymentId, request));
    }

    /** Tạo URL thanh toán VNPay cho đơn cọc. */
    @PostMapping("/vnpay/create")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<VnpayUrlView> createVnpayUrl(
            Authentication auth,
            @RequestHeader("Authorization") String token,
            @Valid @RequestBody DepositIntentRequest request,
            HttpServletRequest httpRequest) {
        return ApiResponse.ok("VNPay payment URL created",
                payments.createVnpayUrl(principal(auth).userId(), token, request,
                        clientIp(httpRequest)));
    }

    /** VNPay redirect trình duyệt về đây sau khi khách thanh toán. */
    @GetMapping("/vnpay/return")
    public ResponseEntity<Void> vnpayReturn(@RequestParam Map<String, String> params) {
        VnpayCallbackView result = payments.handleVnpayCallback(params);
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(payments.vnpayFrontendRedirect(result)))
                .build();
    }

    /** IPN: VNPay gọi server-to-server để xác nhận giao dịch. */
    @GetMapping("/vnpay/ipn")
    public Map<String, String> vnpayIpn(@RequestParam Map<String, String> params) {
        VnpayCallbackView result = payments.handleVnpayCallback(params);
        String code = result.success() ? "00" : "99";
        if (!result.success() && result.message() != null) {
            if (result.message().contains("chữ ký")) code = "97";
            else if (result.message().contains("Số tiền")) code = "04";
            else if (result.message().contains("Không tìm thấy")) code = "01";
        }
        return Map.of("RspCode", code, "Message", result.message());
    }

    @PostMapping("/{paymentId}/refunds")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<RefundView> requestDepositRefund(
            Authentication auth,
            @RequestHeader("Authorization") String token,
            @PathVariable Long paymentId,
            @Valid @RequestBody RefundRequest request) {
        return ApiResponse.ok("Deposit refund requested",
                payments.requestDepositRefund(principal(auth).userId(), token, paymentId, request));
    }
    private PaymentPrincipal principal(Authentication auth) {
        return (PaymentPrincipal) auth.getPrincipal();
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            int comma = forwarded.indexOf(',');
            return (comma > 0 ? forwarded.substring(0, comma) : forwarded).trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) return realIp.trim();
        return request.getRemoteAddr();
    }
}
