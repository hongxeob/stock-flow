package com.stockflow.config

import org.apache.kafka.clients.admin.NewTopic
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.kafka.config.TopicBuilder
import org.springframework.web.client.RestTemplate

@Configuration
class KafkaConfig {
    // 📌 학습 포인트: partitions=10, key=종목코드 → 같은 종목은 항상 같은 파티션
    @Bean
    fun stockPricesTopic(): NewTopic =
        TopicBuilder.name("stock-prices")
            .partitions(10)
            .replicas(1)
            .build()

    // 📌 학습 포인트: key=userId → 같은 유저 주문은 순서 보장
    @Bean
    fun ordersTopic(): NewTopic =
        TopicBuilder.name("orders")
            .partitions(5)
            .replicas(1)
            .build()

    // 📌 학습 포인트: Saga 이벤트 버스. 모든 trading 이벤트가 이 토픽을 통한다
    @Bean
    fun tradingEventsTopic(): NewTopic =
        TopicBuilder.name("trading-events")
            .partitions(5)
            .replicas(1)
            .build()

    @Bean
    fun restTemplate() = RestTemplate()
}
