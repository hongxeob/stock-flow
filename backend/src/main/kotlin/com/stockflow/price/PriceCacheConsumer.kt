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
        // Redis Hash로 최신 시세 저장
        // key: price:AAPL, field: price/change/timestamp
        val key = "price:${event.symbol}"
        redisTemplate.opsForHash<String, Any>().putAll(
            key,
            mapOf(
                "price" to event.price,
                "change" to event.change,
                "timestamp" to event.timestamp,
            ),
        )
        log.debug("Cached price: ${event.symbol} = ${event.price}")

        // Append to history list (newest first)
        val historyKey = "price:${event.symbol}:history"
        redisTemplate.opsForList().leftPush(historyKey, mapOf(
            "price" to event.price,
            "change" to event.change,
            "timestamp" to event.timestamp
        ))
        // Keep only last 200 entries
        redisTemplate.opsForList().trim(historyKey, 0, 199)
    }
}
