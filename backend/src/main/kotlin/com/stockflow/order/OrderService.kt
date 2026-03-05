package com.stockflow.order

import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Duration

@Service
class OrderService(
    private val orderRepository: OrderRepository,
    private val kafkaTemplate: KafkaTemplate<String, Any>,
    private val redisTemplate: RedisTemplate<String, Any>,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    fun getOrder(id: String): Order? = orderRepository.findById(id).orElse(null)

    fun getOrdersByUser(userId: String): List<Order> = orderRepository.findByUserId(userId)

    @Transactional
    fun placeOrder(request: OrderRequest): Order {
        val order =
            orderRepository.save(
                Order(
                    userId = request.userId,
                    symbol = request.symbol,
                    quantity = request.quantity,
                    orderType = request.orderType,
                ),
            )

        // 📌 학습 포인트: Exactly-once — Redis idempotency key로 중복 발행 방지
        val idempotencyKey = "order:idempotency:${order.id}"
        val isNew = redisTemplate.opsForValue().setIfAbsent(idempotencyKey, "1", Duration.ofHours(24))

        if (isNew == true) {
            val event =
                OrderPlacedEvent(
                    orderId = order.id,
                    userId = order.userId,
                    symbol = order.symbol,
                    quantity = order.quantity,
                    orderType = order.orderType,
                )
            // 📌 학습 포인트: key=userId → 같은 유저 주문은 순서 보장
            kafkaTemplate.send("orders", order.userId, event)
            log.info("Order placed: ${order.id}")
        } else {
            log.warn("Duplicate order detected: ${order.id}")
        }

        return order
    }
}
