package com.stockflow.price

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.kafka.test.context.EmbeddedKafka
import org.springframework.test.context.TestPropertySource
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

@SpringBootTest
@EmbeddedKafka(partitions = 10, topics = ["stock-prices"])
@TestPropertySource(properties = [
    "spring.kafka.bootstrap-servers=\${spring.embedded.kafka.brokers}",
    "alphavantage.api-key=demo"
])
class PricePipelineTest {

    @Autowired
    lateinit var priceProducer: PriceProducer

    @Test
    fun `should send price event to correct partition by symbol key`() {
        val event = PriceEvent(symbol = "AAPL", price = 185.50, change = 1.2)

        // 같은 key(AAPL)는 항상 같은 파티션으로 가야 함
        val result1 = priceProducer.sendAndGet(event)
        val result2 = priceProducer.sendAndGet(event)

        assert(result1.recordMetadata.partition() == result2.recordMetadata.partition()) {
            "같은 symbol key는 항상 같은 파티션이어야 합니다"
        }
    }
}
