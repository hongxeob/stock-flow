package com.stockflow.trading

import com.stockflow.order.OrderRepository
import com.stockflow.order.OrderStatus
import org.slf4j.LoggerFactory
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import kotlin.random.Random

@Service
class MatchingService(
    private val kafkaTemplate: KafkaTemplate<String, Any>,
    private val orderRepository: OrderRepository,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    // 학습 포인트: trading-events 토픽에서 BALANCE_DEDUCTED만 처리
    @Transactional
    @KafkaListener(topics = ["trading-events"], groupId = "matching-group")
    fun onBalanceDeducted(event: TradingEvent) {
        if (event.type != TradingEventType.BALANCE_DEDUCTED) return

        log.info("Matching order: ${event.orderId}")

        // 시뮬레이션: 10% 확률로 체결 실패 (장애 시나리오)
        val isMatchFailed = Random.nextDouble() < 0.1

        if (isMatchFailed) {
            // 학습 포인트: 체결 실패 → MATCH_FAILED 발행 → BalanceService가 보상
            log.warn("Match failed for order: ${event.orderId}")
            kafkaTemplate.send(
                "trading-events",
                event.userId,
                TradingEvent(
                    TradingEventType.MATCH_FAILED,
                    event.orderId,
                    event.userId,
                    event.symbol,
                    event.quantity,
                    price = event.price,
                    reason = "NO_COUNTERPART",
                ),
            )
            return
        }

        orderRepository.findById(event.orderId).ifPresent { order ->
            order.status = OrderStatus.MATCHED
            orderRepository.save(order)
        }

        kafkaTemplate.send(
            "trading-events",
            event.userId,
            TradingEvent(TradingEventType.ORDER_MATCHED, event.orderId, event.userId, event.symbol, event.quantity, price = event.price),
        )
        log.info("Order matched: ${event.orderId} at ${event.price}")
    }
}
