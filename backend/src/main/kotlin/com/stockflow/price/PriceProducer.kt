package com.stockflow.price

import org.apache.kafka.clients.producer.ProducerRecord
import org.slf4j.LoggerFactory
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.kafka.support.SendResult
import org.springframework.stereotype.Component

@Component
class PriceProducer(private val kafkaTemplate: KafkaTemplate<String, Any>) {

    private val log = LoggerFactory.getLogger(javaClass)

    // 📌 학습 포인트: key=symbol → 같은 종목은 항상 같은 파티션
    fun send(event: PriceEvent) {
        kafkaTemplate.send("stock-prices", event.symbol, event)
            .whenComplete { result, ex ->
                if (ex != null) {
                    log.error("Failed to send price event: ${event.symbol}", ex)
                } else {
                    log.debug("Sent ${event.symbol} → partition ${result.recordMetadata.partition()}")
                }
            }
    }

    fun sendAndGet(event: PriceEvent): SendResult<String, Any> {
        return kafkaTemplate.send("stock-prices", event.symbol, event).get()
    }
}
