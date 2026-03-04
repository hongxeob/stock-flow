package com.stockflow.trading

import com.stockflow.order.OrderPlacedEvent
import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service

@Service
class BalanceService(
    private val kafkaTemplate: KafkaTemplate<String, Any>,
    private val redisTemplate: RedisTemplate<String, Any>,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    // 📌 학습 포인트: orders 토픽 소비 → Saga 시작점
    @KafkaListener(topics = ["orders"], groupId = "balance-group")
    fun onOrderPlaced(event: OrderPlacedEvent) {
        log.info("Processing balance deduction for order: ${event.orderId}")

        val balanceKey = "balance:${event.userId}"
        val currentBalance =
            redisTemplate
                .opsForValue()
                .get(balanceKey)
                ?.toString()
                ?.toDoubleOrNull() ?: 100_000.0 // 기본 잔고 10만

        val price =
            redisTemplate
                .opsForHash<String, Any>()
                .get("price:${event.symbol}", "price")
                ?.toString()
                ?.toDoubleOrNull()
                ?: run {
                    log.error("Price cache miss for ${event.symbol} — cannot process order ${event.orderId}")
                    kafkaTemplate.send(
                        "trading-events",
                        event.userId,
                        TradingEvent(
                            TradingEventType.BALANCE_FAILED,
                            event.orderId,
                            event.userId,
                            event.symbol,
                            event.quantity,
                            reason = "PRICE_UNAVAILABLE",
                        ),
                    )
                    return
                }

        val required = price * event.quantity

        // 📌 학습 포인트: 잔고 부족 시 BALANCE_FAILED → 보상 트랜잭션 흐름 시작
        if (currentBalance < required) {
            log.warn("Insufficient balance for ${event.orderId}: need $required, have $currentBalance")
            kafkaTemplate.send(
                "trading-events",
                event.userId,
                TradingEvent(
                    TradingEventType.BALANCE_FAILED,
                    event.orderId,
                    event.userId,
                    event.symbol,
                    event.quantity,
                    reason = "INSUFFICIENT_BALANCE",
                ),
            )
            return
        }

        redisTemplate.opsForValue().set(balanceKey, currentBalance - required)
        kafkaTemplate.send(
            "trading-events",
            event.userId,
            TradingEvent(TradingEventType.BALANCE_DEDUCTED, event.orderId, event.userId, event.symbol, event.quantity, price = price),
        )
        log.info("Balance deducted for ${event.orderId}: $required")
    }

    // 📌 학습 포인트: MATCH_FAILED → 보상 트랜잭션 (잔고 환불)
    @KafkaListener(topics = ["trading-events"], groupId = "balance-refund-group")
    fun onMatchFailed(event: TradingEvent) {
        if (event.type != TradingEventType.MATCH_FAILED) return

        val balanceKey = "balance:${event.userId}"
        val refundAmount = event.price * event.quantity
        val current =
            redisTemplate
                .opsForValue()
                .get(balanceKey)
                ?.toString()
                ?.toDoubleOrNull() ?: 0.0
        redisTemplate.opsForValue().set(balanceKey, current + refundAmount)

        kafkaTemplate.send(
            "trading-events",
            event.userId,
            TradingEvent(TradingEventType.BALANCE_REFUNDED, event.orderId, event.userId, event.symbol, event.quantity),
        )
        log.info("Balance refunded for ${event.orderId}: $refundAmount")
    }
}
