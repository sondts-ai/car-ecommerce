package vn.carsales.payment.service;

import jakarta.transaction.Transactional;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;
import vn.carsales.payment.api.PaymentDtos.*;
import vn.carsales.payment.domain.*;
import vn.carsales.payment.repository.*;

@Service
public class PaymentService {
    /** Mức đặt cọc tối thiểu theo quy định của AutoWeb. */
    public static final BigDecimal MIN_DEPOSIT = new BigDecimal("20000000");

    private final PaymentRepository payments;
    private final PaymentTransactionRepository transactions;
    private final RefundRepository refunds;
    private final OrderStatusClient orderStatusClient;
    private final CustomerIdentityClient customerIdentity;
    private final OrderOwnershipClient orderOwnership;
    private final VnpayService vnpay;

    public PaymentService(
            PaymentRepository payments,
            PaymentTransactionRepository transactions,
            RefundRepository refunds, OrderStatusClient orderStatusClient,
            CustomerIdentityClient customerIdentity,
            OrderOwnershipClient orderOwnership,
            VnpayService vnpay) {
        this.payments = payments;
        this.transactions = transactions;
        this.refunds = refunds;
        this.orderStatusClient = orderStatusClient;
        this.customerIdentity = customerIdentity;
        this.orderOwnership = orderOwnership;
        this.vnpay = vnpay;
    }

    @Transactional
    public PaymentView createDepositIntent(Long userId, String token, DepositIntentRequest request) {
        Long customerId = customerIdentity.customerId(userId, token);
        var order = orderOwnership.verify(request.orderId(), customerId);
        if (request.amount().compareTo(order.depositAmount()) != 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Payment amount must equal the order deposit amount");
        }
        if (request.amount().compareTo(MIN_DEPOSIT) < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Số tiền đặt cọc tối thiểu là 20.000.000 ₫.");
        }
        var existingPayment = payments.findFirstByOrderIdAndPaymentTypeOrderByCreatedAtDesc(
                request.orderId(), PaymentType.DEPOSIT);
        if (existingPayment.isPresent()) {
            Payment payment = existingPayment.get();
            if (payment.getAmount().compareTo(request.amount()) != 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Payment amount must equal the existing deposit payment amount");
            }
            if (payment.getStatus() != PaymentStatus.PENDING && payment.getStatus() != PaymentStatus.PAID) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "The existing deposit payment is no longer payable");
            }
            TransactionStatus transactionStatus = payment.getStatus() == PaymentStatus.PAID
                    ? TransactionStatus.SUCCESS : TransactionStatus.PENDING;
            var existingTransaction = transactions
                    .findFirstByPaymentIdAndTransactionStatusOrderByCreatedAtDesc(
                            payment.getId(), transactionStatus);
            if (existingTransaction.isPresent()) {
                return view(payment, existingTransaction.get());
            }
            if (payment.getStatus() == PaymentStatus.PAID) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "The existing payment transaction is missing");
            }
            // Lần thanh toán trước thất bại: tạo mã giao dịch mới để khách thử lại.
            return view(payment, newTransaction(payment, request.gateway()));
        }
        Payment payment = new Payment();
        payment.setOrderId(request.orderId());
        payment.setAmount(request.amount());
        Payment saved = payments.save(payment);
        return view(saved, newTransaction(saved, request.gateway()));
    }

    /**
     * Tạo URL thanh toán VNPay cho đơn cọc. Nếu khách bấm thanh toán lại,
     * giao dịch PENDING hiện có được tái sử dụng để tránh tạo giao dịch trùng.
     */
    @Transactional
    public VnpayUrlView createVnpayUrl(Long userId, String token,
                                       DepositIntentRequest request, String ipAddress) {
        if (request.gateway() != Gateway.VNPAY) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phương thức thanh toán không phải VNPAY.");
        }
        PaymentView intent = createDepositIntent(userId, token, request);
        if (intent.status() == PaymentStatus.PAID) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Đơn đặt cọc này đã được thanh toán.");
        }
        Payment payment = payment(intent.id());
        PaymentTransaction transaction = transactions.findById(intent.transactionId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT, "Không tìm thấy giao dịch thanh toán."));
        if (transaction.getGateway() != Gateway.VNPAY) {
            transaction.setGateway(Gateway.VNPAY);
            transactions.save(transaction);
        }
        String orderInfo = "Thanh toan dat coc don hang " + payment.getOrderId();
        String paymentUrl = vnpay.createPaymentUrl(
                transaction.getTransactionCode(), payment.getAmount(), orderInfo, ipAddress);
        return new VnpayUrlView(payment.getId(), payment.getOrderId(),
                transaction.getTransactionCode(), paymentUrl);
    }

    /**
     * Xử lý kết quả VNPay trả về (Return URL và IPN dùng chung).
     * Idempotent: gọi lại nhiều lần cũng không cộng tiền hai lần.
     */
    @Transactional
    public VnpayCallbackView handleVnpayCallback(Map<String, String> params) {
        if (!vnpay.verifySignature(params)) {
            return vnpayFailure("Chữ ký VNPay không hợp lệ.", params);
        }
        String txnRef = params.get("vnp_TxnRef");
        if (txnRef == null || txnRef.isBlank()) {
            return vnpayFailure("Thiếu mã giao dịch VNPay.", params);
        }
        PaymentTransaction transaction = transactions.findByTransactionCode(txnRef).orElse(null);
        if (transaction == null) {
            return new VnpayCallbackView(false, null, null, txnRef,
                    params.get("vnp_ResponseCode"), "Không tìm thấy giao dịch thanh toán.");
        }
        Payment payment = transaction.getPayment();

        String amountText = params.get("vnp_Amount");
        try {
            BigDecimal paidAmount = new BigDecimal(amountText).movePointLeft(2);
            if (paidAmount.compareTo(payment.getAmount()) != 0) {
                return new VnpayCallbackView(false, payment.getId(), payment.getOrderId(),
                        txnRef, params.get("vnp_ResponseCode"),
                        "Số tiền VNPay trả về không khớp với đơn đặt cọc.");
            }
        } catch (RuntimeException ex) {
            return new VnpayCallbackView(false, payment.getId(), payment.getOrderId(),
                    txnRef, params.get("vnp_ResponseCode"),
                    "Không đọc được số tiền từ VNPay.");
        }

        String responseCode = params.get("vnp_ResponseCode");
        String transactionStatus = params.get("vnp_TransactionStatus");
        boolean success = "00".equals(responseCode)
                && (transactionStatus == null || "00".equals(transactionStatus));

        if (success) {
            if (transaction.getTransactionStatus() != TransactionStatus.SUCCESS) {
                transaction.setTransactionStatus(TransactionStatus.SUCCESS);
                transaction.setResponseCode(responseCode);
                transaction.setPaidAt(LocalDateTime.now());
                payment.setStatus(PaymentStatus.PAID);
                transactions.save(transaction);
                payments.save(payment);
                orderStatusClient.markDepositPaid(payment.getOrderId(), txnRef);
            }
            return new VnpayCallbackView(true, payment.getId(), payment.getOrderId(),
                    txnRef, responseCode, "Thanh toán VNPay thành công.");
        }

        transaction.setTransactionStatus(TransactionStatus.FAILED);
        transaction.setResponseCode(responseCode);
        transactions.save(transaction);
        return new VnpayCallbackView(false, payment.getId(), payment.getOrderId(),
                txnRef, responseCode, "Giao dịch VNPay không thành công.");
    }

    public String vnpayFrontendRedirect(VnpayCallbackView result) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(vnpay.getFrontendReturnUrl())
                .queryParam("status", result.success() ? "success" : "failed")
                .queryParam("message", result.message());
        if (result.paymentId() != null) builder.queryParam("paymentId", result.paymentId());
        if (result.orderId() != null) builder.queryParam("orderId", result.orderId());
        if (result.transactionCode() != null) builder.queryParam("transactionCode", result.transactionCode());
        if (result.responseCode() != null) builder.queryParam("responseCode", result.responseCode());
        return builder.build().encode().toUriString();
    }

    private PaymentTransaction newTransaction(Payment payment, Gateway gateway) {
        PaymentTransaction transaction = new PaymentTransaction();
        transaction.setPayment(payment);
        transaction.setTransactionCode("DEP-" + UUID.randomUUID().toString().replace("-", ""));
        transaction.setGateway(gateway);
        transaction.setAmount(payment.getAmount());
        return transactions.save(transaction);
    }

    private VnpayCallbackView vnpayFailure(String message, Map<String, String> params) {
        return new VnpayCallbackView(false, null, null,
                params.get("vnp_TxnRef"), params.get("vnp_ResponseCode"), message);
    }

    @Transactional
    public PaymentView confirmDeposit(Long userId, String token, Long paymentId, ConfirmRequest request) {
        Payment payment = payment(paymentId);
        verifyOwnedOrder(userId, token, payment);
        if (payment.getStatus() == PaymentStatus.REFUNDED
                || payment.getStatus() == PaymentStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Deposit payment is no longer payable");
        }
        if (payment.getStatus() == PaymentStatus.PAID) {
            PaymentTransaction transaction = transactions
                    .findFirstByPaymentIdAndTransactionStatusOrderByCreatedAtDesc(
                            paymentId, TransactionStatus.SUCCESS)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.CONFLICT, "Successful payment transaction not found"));
            return view(payment, transaction);
        }

        PaymentTransaction transaction = transactions
                .findFirstByPaymentIdAndTransactionStatusOrderByCreatedAtDesc(
                        paymentId, TransactionStatus.PENDING)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT, "Pending payment transaction not found"));
        transaction.setTransactionStatus(TransactionStatus.SUCCESS);
        transaction.setResponseCode(request == null ? null : request.responseCode());
        transaction.setPaidAt(LocalDateTime.now());
        payment.setStatus(PaymentStatus.PAID);
        orderStatusClient.markDepositPaid(payment.getOrderId(), transaction.getTransactionCode());
        return view(payment, transactions.save(transaction));
    }

    @Transactional
    public RefundView requestDepositRefund(Long userId, String token, Long paymentId, RefundRequest request) {
        Payment payment = payment(paymentId);
        verifyOwnedOrder(userId, token, payment);
        if (payment.getStatus() != PaymentStatus.PAID) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Only a paid deposit can be refunded");
        }
        if (request.amount().compareTo(payment.getAmount()) > 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Refund amount cannot exceed deposit amount");
        }
        Refund refund = new Refund();
        refund.setPayment(payment);
        refund.setAmount(request.amount());
        refund.setReason(request.reason());
        return refundView(refunds.save(refund));
    }

    private Payment payment(Long paymentId) {
        return payments.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found"));
    }

    private void verifyOwnedOrder(Long userId, String token, Payment payment) {
        Long customerId = customerIdentity.customerId(userId, token);
        orderOwnership.verify(payment.getOrderId(), customerId);
    }

    private PaymentView view(Payment payment, PaymentTransaction transaction) {
        return new PaymentView(
                payment.getId(),
                String.valueOf(payment.getOrderId()),
                payment.getAmount(),
                transaction.getGateway(),
                payment.getStatus(),
                transaction.getId(),
                transaction.getTransactionCode(),
                payment.getCreatedAt());
    }

    private RefundView refundView(Refund refund) {
        return new RefundView(
                refund.getId(),
                refund.getPayment().getId(),
                refund.getAmount(),
                refund.getReason(),
                refund.getStatus(),
                refund.getCreatedAt());
    }
}
