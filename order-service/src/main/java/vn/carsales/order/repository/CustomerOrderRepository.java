package vn.carsales.order.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.carsales.order.domain.CustomerOrder;
import vn.carsales.order.domain.OrderStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CustomerOrderRepository extends JpaRepository<CustomerOrder,Long>{
    List<CustomerOrder> findAllByCustomerIdOrderByCreatedAtDesc(Long customerId);
    List<CustomerOrder> findAllByOrderByCreatedAtDesc();
    Optional<CustomerOrder> findByIdAndCustomerId(Long id,Long customerId);

    @Query("""
            select o.orderCode from CustomerOrder o, vn.carsales.order.domain.OrderItem i
            where i.orderId = o.id and o.customerId = :customerId
              and i.carSlug = :carSlug and o.status in :statuses
            order by o.createdAt desc
            """)
    List<String> findEligibleDepositCodes(@Param("customerId") Long customerId,
                                          @Param("carSlug") String carSlug,
                                          @Param("statuses") Collection<OrderStatus> statuses);
}
