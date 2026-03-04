package com.stockflow.price

import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Component

@Component
class PriceCacheConsumer(private val redisTemplate: RedisTemplate<String, Any>) {
    private val log = LoggerFactory.getLogger(javaClass)

    // 📌 학습 포인트: groupId = "price-cache-group"
    // price-alert-group과 독립적으로 같은 토픽을 소비
    @KafkaListener(
        topics = ["stock-prices"],
        groupId = "price-cache-group",
        containerFactory = "kafkaListenerContainerFactory",
    )
    fun consume(event: PriceEvent) {
        val priceData = mapOf(
            "price" to event.price,
            "change" to event.change,
            "timestamp" to event.timestamp,
        )

        // Redis Hash로 최신 시세 저장
        redisTemplate.opsForHash<String, Any>().putAll("price:${event.symbol}", priceData)

        // Append to history list (newest first), keep last 200 entries
        val historyKey = "price:${event.symbol}:history"
        redisTemplate.opsForList().leftPush(historyKey, priceData)
        redisTemplate.opsForList().trim(historyKey, 0, 199)

        log.debug("Cached price: ${event.symbol} = ${event.price}")
    }
}
