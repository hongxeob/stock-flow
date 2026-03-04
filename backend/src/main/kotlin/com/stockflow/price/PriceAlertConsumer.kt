package com.stockflow.price

import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Component

@Component
class PriceAlertConsumer(private val redisTemplate: RedisTemplate<String, Any>) {
    private val log = LoggerFactory.getLogger(javaClass)

    // 📌 학습 포인트: 다른 groupId → 같은 메시지를 독립적으로 다시 소비
    @KafkaListener(
        topics = ["stock-prices"],
        groupId = "price-alert-group",
    )
    fun consume(event: PriceEvent) {
        // Redis에서 알림 설정값 조회
        val alertKeys = redisTemplate.keys("alert:*:${event.symbol}")
        alertKeys.forEach { key ->
            val target =
                redisTemplate.opsForHash<String, Any>().get(key, "targetPrice")
                    ?.toString()?.toDoubleOrNull() ?: return@forEach
            if (event.price >= target) {
                log.info("🔔 ALERT! ${event.symbol} reached $target (current: ${event.price})")
            }
        }
    }
}
