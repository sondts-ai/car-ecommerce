package vn.carsales.payment.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.TreeMap;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Ký và xác thực tham số theo chuẩn VNPay 2.1.0 (HMAC-SHA512).
 * Tài liệu: https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/
 */
@Component
public class VnpayService {
    private static final Logger log = LoggerFactory.getLogger(VnpayService.class);
    private static final DateTimeFormatter VNPAY_TIME =
            DateTimeFormatter.ofPattern("yyyyMMddHHmmss").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final String HMAC_ALGORITHM = "HmacSHA512";

    private final String tmnCode;
    private final String hashSecret;
    private final String payUrl;
    private final String returnUrl;
    private final String frontendReturnUrl;
    private final String version;
    private final String orderType;

    public VnpayService(
            @Value("${app.vnpay.tmn-code}") String tmnCode,
            @Value("${app.vnpay.hash-secret}") String hashSecret,
            @Value("${app.vnpay.pay-url}") String payUrl,
            @Value("${app.vnpay.return-url}") String returnUrl,
            @Value("${app.vnpay.frontend-return-url}") String frontendReturnUrl,
            @Value("${app.vnpay.version:2.1.0}") String version,
            @Value("${app.vnpay.order-type:other}") String orderType) {
        this.tmnCode = tmnCode;
        this.hashSecret = hashSecret;
        this.payUrl = payUrl;
        this.returnUrl = returnUrl;
        this.frontendReturnUrl = frontendReturnUrl;
        this.version = version;
        this.orderType = orderType;
    }

    public String getFrontendReturnUrl() {
        return frontendReturnUrl;
    }

    /**
     * Tạo URL thanh toán VNPay. Số tiền truyền vào là VND, VNPay nhận đơn vị nhỏ nhất (x100).
     */
    public String createPaymentUrl(String txnRef, BigDecimal amount, String orderInfo, String ipAddr) {
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        TreeMap<String, String> params = new TreeMap<>();
        params.put("vnp_Version", version);
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", tmnCode);
        params.put("vnp_Amount", amount.multiply(BigDecimal.valueOf(100))
                .setScale(0, RoundingMode.HALF_UP).toPlainString());
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_TxnRef", txnRef);
        params.put("vnp_OrderInfo", orderInfo);
        params.put("vnp_OrderType", orderType);
        params.put("vnp_Locale", "vn");
        params.put("vnp_ReturnUrl", returnUrl);
        params.put("vnp_IpAddr", ipAddr == null || ipAddr.isBlank() ? "127.0.0.1" : ipAddr);
        params.put("vnp_CreateDate", VNPAY_TIME.format(now));
        params.put("vnp_ExpireDate", VNPAY_TIME.format(now.plusMinutes(15)));

        String hashData = hashAllFields(params);
        params.put("vnp_SecureHash", hmacSha512(hashSecret, hashData));
        return payUrl + "?" + buildQuery(params);
    }

    /**
     * Xác thực chữ ký từ VNPay gửi về (Return URL hoặc IPN).
     */
    public boolean verifySignature(Map<String, String> queryParams) {
        String secureHash = queryParams.get("vnp_SecureHash");
        if (secureHash == null || secureHash.isBlank()) return false;

        TreeMap<String, String> fields = new TreeMap<>(queryParams);
        fields.remove("vnp_SecureHash");
        fields.remove("vnp_SecureHashType");

        String expected = hmacSha512(hashSecret, hashAllFields(fields));
        boolean valid = expected.equalsIgnoreCase(secureHash);
        if (!valid) {
            log.warn("VNPay signature mismatch: expected={}, received={}", expected, secureHash);
        }
        return valid;
    }

    private String hashAllFields(TreeMap<String, String> fields) {
        StringBuilder data = new StringBuilder();
        for (Map.Entry<String, String> entry : fields.entrySet()) {
            String value = entry.getValue();
            if (value == null || value.isBlank()) continue;
            if (data.length() > 0) data.append('&');
            data.append(entry.getKey()).append('=')
                    .append(URLEncoder.encode(value, StandardCharsets.UTF_8));
        }
        return data.toString();
    }

    private String buildQuery(TreeMap<String, String> fields) {
        StringBuilder query = new StringBuilder();
        for (Map.Entry<String, String> entry : fields.entrySet()) {
            if (query.length() > 0) query.append('&');
            query.append(URLEncoder.encode(entry.getKey(), StandardCharsets.UTF_8))
                    .append('=')
                    .append(URLEncoder.encode(entry.getValue(), StandardCharsets.UTF_8));
        }
        return query.toString();
    }

    private String hmacSha512(String secret, String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_ALGORITHM));
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(bytes.length * 2);
            for (byte b : bytes) hex.append(String.format("%02x", b));
            return hex.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Cannot sign VNPay request", ex);
        }
    }
}
