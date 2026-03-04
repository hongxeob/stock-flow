# StockFlow Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Kafka + Redis 핵심 개념(Consumer Group, 파티션 전략, Saga, 보상 트랜잭션, Exactly-once)을 직접 체험하는 모의 주식 트레이딩 플랫폼을 구축한다.

**Architecture:** 싱글 Spring Boot 앱에서 패키지로 도메인을 분리하고, Kafka 토픽 3개(stock-prices, orders, trading-events)를 중심으로 Choreography Saga를 구현한다. Redis는 시세 캐시, Sorted Set 랭킹, idempotency key 세 가지 용도로 사용한다.

**Tech Stack:** Kotlin 1.9, Spring Boot 3.x, Spring Kafka, Spring Data Redis, PostgreSQL, Alpha Vantage API, Docker Compose

---

## 프로젝트 구조

```
stock-flow/
├── docker-compose.yml
├── backend/
│   ├── build.gradle.kts
│   ├── settings.gradle.kts
│   └── src/
│       ├── main/kotlin/com/stockflow/
│       │   ├── StockFlowApplication.kt
│       │   ├── config/
│       │   │   ├── KafkaConfig.kt
│       │   │   ├── RedisConfig.kt
│       │   │   └── WebSocketConfig.kt
│       │   ├── price/
│       │   │   ├── PricePoller.kt
│       │   │   ├── PriceProducer.kt
│       │   │   ├── PriceCacheConsumer.kt
│       │   │   └── PriceAlertConsumer.kt
│       │   ├── order/
│       │   │   ├── OrderController.kt
│       │   │   ├── OrderService.kt
│       │   │   └── OrderRepository.kt
│       │   ├── trading/
│       │   │   ├── BalanceService.kt
│       │   │   ├── MatchingService.kt
│       │   │   └── TradingEvent.kt
│       │   ├── portfolio/
│       │   │   ├── PortfolioService.kt
│       │   │   └── PortfolioRepository.kt
│       │   └── ranking/
│       │       └── RankingService.kt
│       ├── main/resources/application.yml
│       └── test/kotlin/com/stockflow/
│           ├── price/PricePipelineTest.kt
│           ├── order/OrderSagaTest.kt
│           └── ranking/RankingServiceTest.kt
├── frontend/
│   ├── package.json
│   └── app/
│       ├── page.tsx
│       ├── components/
│       │   ├── PriceChart.tsx
│       │   ├── OrderForm.tsx
│       │   ├── Portfolio.tsx
│       │   └── Leaderboard.tsx
│       └── hooks/
│           └── useWebSocket.ts
└── docs/plans/
```

---

## Task 1: Docker Compose 인프라 셋업

**Files:**
- Create: `docker-compose.yml`

**Step 1: docker-compose.yml 작성**

```yaml
version: '3.8'
services:
  zookeeper:
    image: confluentinc/cp-zookeeper:7.5.0
    environment:
      ZOOKEEPER_CLIENT_PORT: 2181
    ports:
      - "2181:2181"

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    depends_on: [zookeeper]
    ports:
      - "9092:9092"
    environment:
      KAFKA_BROKER_ID: 1
      KAFKA_ZOOKEEPER_CONNECT: zookeeper:2181
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://localhost:9092
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: 'false'
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: stockflow
      POSTGRES_USER: stockflow
      POSTGRES_PASSWORD: stockflow
    ports:
      - "5432:5432"

  kafka-ui:
    image: provectuslabs/kafka-ui:latest
    depends_on: [kafka]
    ports:
      - "8989:8080"
    environment:
      KAFKA_CLUSTERS_0_NAME: local
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: kafka:9092
```

**Step 2: 인프라 시작 확인**

```bash
cd stock-flow
docker-compose up -d
docker-compose ps
```

Expected: zookeeper, kafka, redis, postgres, kafka-ui 모두 Up

**Step 3: Kafka UI 확인**

브라우저에서 http://localhost:8989 접속 → Kafka 클러스터 보임

**Step 4: Commit**

```bash
git init
git add docker-compose.yml
git commit -m "feat: add docker-compose infra (kafka, redis, postgres)"
```

---

## Task 2: Spring Boot 백엔드 프로젝트 셋업

**Files:**
- Create: `backend/build.gradle.kts`
- Create: `backend/settings.gradle.kts`
- Create: `backend/src/main/resources/application.yml`
- Create: `backend/src/main/kotlin/com/stockflow/StockFlowApplication.kt`

**Step 1: settings.gradle.kts 작성**

```kotlin
rootProject.name = "stock-flow-backend"
```

**Step 2: build.gradle.kts 작성**

```kotlin
import org.jetbrains.kotlin.gradle.tasks.KotlinCompile

plugins {
    id("org.springframework.boot") version "3.2.3"
    id("io.spring.dependency-management") version "1.1.4"
    kotlin("jvm") version "1.9.22"
    kotlin("plugin.spring") version "1.9.22"
    kotlin("plugin.jpa") version "1.9.22"
}

group = "com.stockflow"
version = "0.0.1-SNAPSHOT"
java.sourceCompatibility = JavaVersion.VERSION_21

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-data-redis")
    implementation("org.springframework.kafka:spring-kafka")
    implementation("org.jetbrains.kotlin:kotlin-reflect")
    implementation("com.fasterxml.jackson.module:jackson-module-kotlin")
    runtimeOnly("org.postgresql:postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.kafka:spring-kafka-test")
    testImplementation("io.mockk:mockk:1.13.9")
    testImplementation("com.ninja-squad:springmockk:4.0.2")
    testImplementation("org.testcontainers:testcontainers:1.19.6")
    testImplementation("org.testcontainers:postgresql:1.19.6")
}

tasks.withType<KotlinCompile> {
    kotlinOptions {
        freeCompilerArgs = listOf("-Xjsr305=strict")
        jvmTarget = "21"
    }
}

tasks.withType<Test> {
    useJUnitPlatform()
}
```

**Step 3: application.yml 작성**

```yaml
spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/stockflow
    username: stockflow
    password: stockflow
  jpa:
    hibernate:
      ddl-auto: create-drop
    show-sql: true
  kafka:
    bootstrap-servers: localhost:9092
    producer:
      key-serializer: org.apache.kafka.common.serialization.StringSerializer
      value-serializer: org.springframework.kafka.support.serializer.JsonSerializer
    consumer:
      group-id: default-group
      auto-offset-reset: earliest
      key-deserializer: org.apache.kafka.common.serialization.StringDeserializer
      value-deserializer: org.springframework.kafka.support.serializer.JsonDeserializer
      properties:
        spring.json.trusted.packages: "com.stockflow.*"
  data:
    redis:
      host: localhost
      port: 6379

alphavantage:
  api-key: ${ALPHA_VANTAGE_API_KEY:demo}
  base-url: https://www.alphavantage.co

stockflow:
  tracked-symbols:
    - AAPL
    - TSLA
    - GOOGL
    - MSFT
```

**Step 4: StockFlowApplication.kt 작성**

```kotlin
package com.stockflow

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication
import org.springframework.scheduling.annotation.EnableScheduling

@SpringBootApplication
@EnableScheduling
class StockFlowApplication

fun main(args: Array<String>) {
    runApplication<StockFlowApplication>(*args)
}
```

**Step 5: 빌드 확인**

```bash
cd backend
./gradlew build -x test
```

Expected: BUILD SUCCESSFUL

**Step 6: Commit**

```bash
git add backend/
git commit -m "feat: spring boot project skeleton setup"
```

---

## Task 3: Kafka 토픽 + 설정

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/config/KafkaConfig.kt`

**Step 1: KafkaConfig.kt 작성**

```kotlin
package com.stockflow.config

import org.apache.kafka.clients.admin.NewTopic
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.kafka.config.TopicBuilder

@Configuration
class KafkaConfig {

    // 📌 학습 포인트: partitions=10, key=종목코드 → 같은 종목은 항상 같은 파티션
    @Bean
    fun stockPricesTopic(): NewTopic = TopicBuilder.name("stock-prices")
        .partitions(10)
        .replicas(1)
        .build()

    // 📌 학습 포인트: key=userId → 같은 유저 주문은 순서 보장
    @Bean
    fun ordersTopic(): NewTopic = TopicBuilder.name("orders")
        .partitions(5)
        .replicas(1)
        .build()

    // 📌 학습 포인트: Saga 이벤트 버스. 모든 trading 이벤트가 이 토픽을 통한다
    @Bean
    fun tradingEventsTopic(): NewTopic = TopicBuilder.name("trading-events")
        .partitions(5)
        .replicas(1)
        .build()
}
```

**Step 2: Kafka UI에서 토픽 확인**

```bash
cd backend
./gradlew bootRun
```

http://localhost:8989 → Topics → stock-prices(10p), orders(5p), trading-events(5p) 생성 확인

**Step 3: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/config/KafkaConfig.kt
git commit -m "feat: create kafka topics (stock-prices/orders/trading-events)"
```

---

## Task 4: Redis 설정 + 시세 캐시 구조

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/config/RedisConfig.kt`

**Step 1: RedisConfig.kt 작성**

```kotlin
package com.stockflow.config

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.data.redis.connection.RedisConnectionFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer
import org.springframework.data.redis.serializer.StringRedisSerializer

@Configuration
class RedisConfig {

    @Bean
    fun redisTemplate(connectionFactory: RedisConnectionFactory): RedisTemplate<String, Any> {
        return RedisTemplate<String, Any>().apply {
            setConnectionFactory(connectionFactory)
            keySerializer = StringRedisSerializer()
            valueSerializer = Jackson2JsonRedisSerializer(Any::class.java)
            hashKeySerializer = StringRedisSerializer()
            hashValueSerializer = Jackson2JsonRedisSerializer(Any::class.java)
        }
    }
}
```

**Step 2: Redis 연결 확인**

```bash
docker exec -it stock-flow-redis-1 redis-cli ping
```

Expected: PONG

**Step 3: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/config/RedisConfig.kt
git commit -m "feat: configure redis template"
```

---

## Task 5: 시세 파이프라인 — Alpha Vantage → Kafka Producer

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/price/PriceEvent.kt`
- Create: `backend/src/main/kotlin/com/stockflow/price/PriceProducer.kt`
- Create: `backend/src/main/kotlin/com/stockflow/price/PricePoller.kt`
- Create: `backend/src/test/kotlin/com/stockflow/price/PricePipelineTest.kt`

**Step 1: 실패 테스트 작성**

```kotlin
// PricePipelineTest.kt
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
        val latch = CountDownLatch(1)
        val event = PriceEvent(symbol = "AAPL", price = 185.50, change = 1.2)

        priceProducer.send(event)

        // 같은 key(AAPL)는 항상 같은 파티션으로 가야 함
        // 두 번 보내서 같은 파티션인지 확인
        val result1 = priceProducer.sendAndGet(event)
        val result2 = priceProducer.sendAndGet(event)

        assert(result1.partition == result2.partition) {
            "같은 symbol key는 항상 같은 파티션이어야 합니다"
        }
    }
}
```

**Step 2: 테스트 실패 확인**

```bash
./gradlew test --tests "com.stockflow.price.PricePipelineTest" 2>&1 | tail -20
```

Expected: FAIL — PriceProducer not found

**Step 3: PriceEvent.kt 작성**

```kotlin
package com.stockflow.price

data class PriceEvent(
    val symbol: String,
    val price: Double,
    val change: Double,
    val timestamp: Long = System.currentTimeMillis()
)
```

**Step 4: PriceProducer.kt 작성**

```kotlin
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
```

**Step 5: PricePoller.kt 작성**

```kotlin
package com.stockflow.price

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component
import org.springframework.web.client.RestTemplate

@Component
class PricePoller(
    private val priceProducer: PriceProducer,
    private val restTemplate: RestTemplate = RestTemplate(),
    @Value("\${alphavantage.api-key}") private val apiKey: String,
    @Value("\${alphavantage.base-url}") private val baseUrl: String,
    @Value("\${stockflow.tracked-symbols}") private val symbols: List<String>
) {

    private val log = LoggerFactory.getLogger(javaClass)

    @Scheduled(fixedDelay = 15000) // 15초마다 (무료 API 한도 고려)
    fun poll() {
        symbols.forEach { symbol ->
            try {
                val url = "$baseUrl/query?function=GLOBAL_QUOTE&symbol=$symbol&apikey=$apiKey"
                val response = restTemplate.getForObject(url, Map::class.java)
                val quote = (response?.get("Global Quote") as? Map<*, *>) ?: return@forEach

                val event = PriceEvent(
                    symbol = symbol,
                    price = (quote["05. price"] as? String)?.toDoubleOrNull() ?: 0.0,
                    change = (quote["10. change percent"] as? String)
                        ?.replace("%", "")?.toDoubleOrNull() ?: 0.0
                )
                priceProducer.send(event)
                log.info("Polled $symbol: ${event.price}")
            } catch (e: Exception) {
                log.warn("Failed to poll $symbol: ${e.message}")
            }
        }
    }
}
```

**Step 6: 테스트 통과 확인**

```bash
./gradlew test --tests "com.stockflow.price.PricePipelineTest"
```

Expected: PASS

**Step 7: Commit**

```bash
git add backend/src/
git commit -m "feat: price pipeline - alpha vantage polling to kafka"
```

---

## Task 6: Consumer Group 체험 — 시세 캐시 vs 알림

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/price/PriceCacheConsumer.kt`
- Create: `backend/src/main/kotlin/com/stockflow/price/PriceAlertConsumer.kt`

**Step 1: PriceCacheConsumer.kt 작성**

```kotlin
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
        containerFactory = "kafkaListenerContainerFactory"
    )
    fun consume(event: PriceEvent) {
        // Redis Hash로 최신 시세 저장
        // key: price:AAPL, field: price/change/timestamp
        val key = "price:${event.symbol}"
        redisTemplate.opsForHash<String, Any>().putAll(key, mapOf(
            "price" to event.price,
            "change" to event.change,
            "timestamp" to event.timestamp
        ))
        log.debug("Cached price: ${event.symbol} = ${event.price}")
    }
}
```

**Step 2: PriceAlertConsumer.kt 작성**

```kotlin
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
        groupId = "price-alert-group"
    )
    fun consume(event: PriceEvent) {
        // Redis에서 알림 설정값 조회
        val alertKeys = redisTemplate.keys("alert:*:${event.symbol}")
        alertKeys.forEach { key ->
            val target = redisTemplate.opsForHash<String, Any>().get(key, "targetPrice")
                ?.toString()?.toDoubleOrNull() ?: return@forEach
            if (event.price >= target) {
                log.info("🔔 ALERT! ${event.symbol} reached $target (current: ${event.price})")
                // 실제 알림 발송 로직 추가 가능
            }
        }
    }
}
```

**Step 3: 두 Consumer Group 동작 확인**

```bash
./gradlew bootRun
```

Kafka UI (http://localhost:8989) → Consumer Groups 탭에서
- `price-cache-group` 확인
- `price-alert-group` 확인
- 두 그룹이 독립적으로 offset을 관리함을 확인

**Step 4: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/price/
git commit -m "feat: dual consumer groups for price cache and alert"
```

---

## Task 7: 주문 API + Kafka Producer

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/order/Order.kt`
- Create: `backend/src/main/kotlin/com/stockflow/order/OrderRepository.kt`
- Create: `backend/src/main/kotlin/com/stockflow/order/OrderController.kt`
- Create: `backend/src/main/kotlin/com/stockflow/order/OrderService.kt`

**Step 1: Order.kt 작성**

```kotlin
package com.stockflow.order

import jakarta.persistence.*

@Entity
@Table(name = "orders")
data class Order(
    @Id val id: String = java.util.UUID.randomUUID().toString(),
    val userId: String,
    val symbol: String,
    val quantity: Int,
    val orderType: OrderType,
    @Enumerated(EnumType.STRING)
    var status: OrderStatus = OrderStatus.PLACED,
    val createdAt: Long = System.currentTimeMillis()
)

enum class OrderType { BUY, SELL }
enum class OrderStatus { PLACED, BALANCE_DEDUCTED, MATCHED, CANCELLED, FAILED }

data class OrderRequest(val userId: String, val symbol: String, val quantity: Int, val orderType: OrderType)
data class OrderPlacedEvent(val orderId: String, val userId: String, val symbol: String, val quantity: Int, val orderType: OrderType)
```

**Step 2: OrderRepository.kt 작성**

```kotlin
package com.stockflow.order

import org.springframework.data.jpa.repository.JpaRepository

interface OrderRepository : JpaRepository<Order, String>
```

**Step 3: OrderService.kt 작성**

```kotlin
package com.stockflow.order

import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service
import java.time.Duration

@Service
class OrderService(
    private val orderRepository: OrderRepository,
    private val kafkaTemplate: KafkaTemplate<String, Any>,
    private val redisTemplate: RedisTemplate<String, Any>
) {
    private val log = LoggerFactory.getLogger(javaClass)

    fun placeOrder(request: OrderRequest): Order {
        val order = orderRepository.save(Order(
            userId = request.userId,
            symbol = request.symbol,
            quantity = request.quantity,
            orderType = request.orderType
        ))

        // 📌 학습 포인트: Exactly-once — Redis idempotency key로 중복 발행 방지
        val idempotencyKey = "order:idempotency:${order.id}"
        val isNew = redisTemplate.opsForValue().setIfAbsent(idempotencyKey, "1", Duration.ofHours(24))

        if (isNew == true) {
            val event = OrderPlacedEvent(
                orderId = order.id,
                userId = order.userId,
                symbol = order.symbol,
                quantity = order.quantity,
                orderType = order.orderType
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
```

**Step 4: OrderController.kt 작성**

```kotlin
package com.stockflow.order

import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/api/orders")
class OrderController(private val orderService: OrderService) {

    @PostMapping
    fun placeOrder(@RequestBody request: OrderRequest): ResponseEntity<Order> {
        return ResponseEntity.ok(orderService.placeOrder(request))
    }

    @GetMapping("/{id}")
    fun getOrder(@PathVariable id: String): ResponseEntity<Order> {
        // TODO: OrderRepository.findById 구현
        return ResponseEntity.notFound().build()
    }
}
```

**Step 5: API 테스트**

```bash
curl -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"user1","symbol":"AAPL","quantity":10,"orderType":"BUY"}'
```

Expected: 주문 생성 JSON 응답

Kafka UI → orders 토픽 → 메시지 확인

**Step 6: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/order/
git commit -m "feat: order API with kafka producer and idempotency key"
```

---

## Task 8: Saga — BalanceService (잔고 차감)

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/trading/TradingEvent.kt`
- Create: `backend/src/main/kotlin/com/stockflow/trading/BalanceService.kt`

**Step 1: TradingEvent.kt 작성**

```kotlin
package com.stockflow.trading

// 📌 학습 포인트: Choreography Saga — 이벤트 타입으로 흐름을 제어
enum class TradingEventType {
    ORDER_PLACED,
    BALANCE_DEDUCTED,
    BALANCE_FAILED,    // 보상: 주문 취소
    ORDER_MATCHED,
    MATCH_FAILED,      // 보상: 잔고 환불
    BALANCE_REFUNDED,
    PORTFOLIO_UPDATED
}

data class TradingEvent(
    val type: TradingEventType,
    val orderId: String,
    val userId: String,
    val symbol: String,
    val quantity: Int,
    val price: Double = 0.0,
    val reason: String = "",
    val timestamp: Long = System.currentTimeMillis()
)
```

**Step 2: BalanceService.kt 작성**

```kotlin
package com.stockflow.trading

import com.stockflow.order.OrderRepository
import com.stockflow.order.OrderStatus
import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service

@Service
class BalanceService(
    private val kafkaTemplate: KafkaTemplate<String, Any>,
    private val redisTemplate: RedisTemplate<String, Any>,
    private val orderRepository: OrderRepository
) {
    private val log = LoggerFactory.getLogger(javaClass)

    // 📌 학습 포인트: orders 토픽 소비 → Saga 시작점
    @KafkaListener(topics = ["orders"], groupId = "balance-group")
    fun onOrderPlaced(event: com.stockflow.order.OrderPlacedEvent) {
        log.info("Processing balance deduction for order: ${event.orderId}")

        val balanceKey = "balance:${event.userId}"
        val currentBalance = redisTemplate.opsForValue().get(balanceKey)
            ?.toString()?.toDoubleOrNull() ?: 100_000.0  // 기본 잔고 10만

        val price = redisTemplate.opsForHash<String, Any>()
            .get("price:${event.symbol}", "price")?.toString()?.toDoubleOrNull() ?: 0.0

        val required = price * event.quantity

        // 📌 학습 포인트: 잔고 부족 시 BALANCE_FAILED → 보상 트랜잭션 흐름 시작
        if (currentBalance < required) {
            log.warn("Insufficient balance for ${event.orderId}: need $required, have $currentBalance")
            kafkaTemplate.send("trading-events", event.userId,
                TradingEvent(TradingEventType.BALANCE_FAILED, event.orderId, event.userId, event.symbol, event.quantity, reason = "INSUFFICIENT_BALANCE")
            )
            return
        }

        redisTemplate.opsForValue().set(balanceKey, currentBalance - required)
        kafkaTemplate.send("trading-events", event.userId,
            TradingEvent(TradingEventType.BALANCE_DEDUCTED, event.orderId, event.userId, event.symbol, event.quantity, price = price)
        )
        log.info("Balance deducted for ${event.orderId}: $required")
    }

    // 📌 학습 포인트: MATCH_FAILED → 보상 트랜잭션 (잔고 환불)
    @KafkaListener(topics = ["trading-events"], groupId = "balance-refund-group",
        containerFactory = "tradingEventListenerContainerFactory")
    fun onMatchFailed(event: TradingEvent) {
        if (event.type != TradingEventType.MATCH_FAILED) return

        val balanceKey = "balance:${event.userId}"
        val refundAmount = event.price * event.quantity
        val current = redisTemplate.opsForValue().get(balanceKey)?.toString()?.toDoubleOrNull() ?: 0.0
        redisTemplate.opsForValue().set(balanceKey, current + refundAmount)

        kafkaTemplate.send("trading-events", event.userId,
            TradingEvent(TradingEventType.BALANCE_REFUNDED, event.orderId, event.userId, event.symbol, event.quantity)
        )
        log.info("Balance refunded for ${event.orderId}: $refundAmount")
    }
}
```

**Step 3: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/trading/
git commit -m "feat: balance service - saga step1 + compensation transaction"
```

---

## Task 9: Saga — MatchingService (체결 처리)

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/trading/MatchingService.kt`
- Modify: `backend/src/main/kotlin/com/stockflow/order/OrderRepository.kt`

**Step 1: MatchingService.kt 작성**

```kotlin
package com.stockflow.trading

import com.stockflow.order.OrderRepository
import com.stockflow.order.OrderStatus
import org.slf4j.LoggerFactory
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.kafka.core.KafkaTemplate
import org.springframework.stereotype.Service
import kotlin.random.Random

@Service
class MatchingService(
    private val kafkaTemplate: KafkaTemplate<String, Any>,
    private val orderRepository: OrderRepository
) {
    private val log = LoggerFactory.getLogger(javaClass)

    // 📌 학습 포인트: trading-events 토픽에서 BALANCE_DEDUCTED만 처리
    @KafkaListener(topics = ["trading-events"], groupId = "matching-group")
    fun onBalanceDeducted(event: TradingEvent) {
        if (event.type != TradingEventType.BALANCE_DEDUCTED) return

        log.info("Matching order: ${event.orderId}")

        // 시뮬레이션: 10% 확률로 체결 실패 (장애 시나리오)
        val isMatchFailed = Random.nextDouble() < 0.1

        if (isMatchFailed) {
            // 📌 학습 포인트: 체결 실패 → MATCH_FAILED 발행 → BalanceService가 보상
            log.warn("Match failed for order: ${event.orderId}")
            kafkaTemplate.send("trading-events", event.userId,
                TradingEvent(TradingEventType.MATCH_FAILED, event.orderId, event.userId, event.symbol, event.quantity, price = event.price, reason = "NO_COUNTERPART")
            )
            return
        }

        orderRepository.findById(event.orderId).ifPresent { order ->
            order.status = OrderStatus.MATCHED
            orderRepository.save(order)
        }

        kafkaTemplate.send("trading-events", event.userId,
            TradingEvent(TradingEventType.ORDER_MATCHED, event.orderId, event.userId, event.symbol, event.quantity, price = event.price)
        )
        log.info("Order matched: ${event.orderId} at ${event.price}")
    }
}
```

**Step 2: Saga 흐름 E2E 확인**

```bash
# 주문 여러 개 발행 후 Kafka UI에서 trading-events 토픽 메시지 흐름 확인
for i in {1..10}; do
  curl -s -X POST http://localhost:8080/api/orders \
    -H "Content-Type: application/json" \
    -d "{\"userId\":\"user$i\",\"symbol\":\"AAPL\",\"quantity\":5,\"orderType\":\"BUY\"}" | jq .status
done
```

Kafka UI → trading-events → 이벤트 타입 시퀀스 확인:
- ORDER_PLACED → BALANCE_DEDUCTED → ORDER_MATCHED (정상 흐름)
- ORDER_PLACED → BALANCE_DEDUCTED → MATCH_FAILED → BALANCE_REFUNDED (보상 흐름)

**Step 3: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/trading/MatchingService.kt
git commit -m "feat: matching service - saga step2 with failure simulation"
```

---

## Task 10: PortfolioService + Redis Sorted Set 랭킹

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/portfolio/Portfolio.kt`
- Create: `backend/src/main/kotlin/com/stockflow/portfolio/PortfolioService.kt`
- Create: `backend/src/main/kotlin/com/stockflow/ranking/RankingService.kt`

**Step 1: Portfolio.kt 작성**

```kotlin
package com.stockflow.portfolio

import jakarta.persistence.*

@Entity
data class Portfolio(
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long = 0,
    val userId: String,
    val symbol: String,
    var quantity: Int,
    var avgPrice: Double
)
```

**Step 2: PortfolioService.kt 작성**

```kotlin
package com.stockflow.portfolio

import com.stockflow.trading.TradingEvent
import com.stockflow.trading.TradingEventType
import org.slf4j.LoggerFactory
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Service

@Service
class PortfolioService(private val portfolioRepository: PortfolioRepository) {

    private val log = LoggerFactory.getLogger(javaClass)

    @KafkaListener(topics = ["trading-events"], groupId = "portfolio-group")
    fun onOrderMatched(event: TradingEvent) {
        if (event.type != TradingEventType.ORDER_MATCHED) return

        val existing = portfolioRepository.findByUserIdAndSymbol(event.userId, event.symbol)
        if (existing != null) {
            val totalQty = existing.quantity + event.quantity
            existing.avgPrice = (existing.avgPrice * existing.quantity + event.price * event.quantity) / totalQty
            existing.quantity = totalQty
            portfolioRepository.save(existing)
        } else {
            portfolioRepository.save(Portfolio(
                userId = event.userId,
                symbol = event.symbol,
                quantity = event.quantity,
                avgPrice = event.price
            ))
        }
        log.info("Portfolio updated for ${event.userId}: ${event.symbol} x${event.quantity}")
    }
}
```

**Step 3: RankingService.kt 작성 (Redis Sorted Set)**

```kotlin
package com.stockflow.ranking

import com.stockflow.portfolio.PortfolioRepository
import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service

@Service
class RankingService(
    private val portfolioRepository: PortfolioRepository,
    private val redisTemplate: RedisTemplate<String, Any>
) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val rankingKey = "ranking:profit"

    // 📌 학습 포인트: Redis Sorted Set — ZADD로 점수 업데이트, ZREVRANGE로 랭킹 조회
    @Scheduled(fixedDelay = 30000)
    fun updateRanking() {
        val users = portfolioRepository.findAll()
            .groupBy { it.userId }

        users.forEach { (userId, holdings) ->
            val totalProfitRate = holdings.sumOf { holding ->
                val currentPrice = redisTemplate.opsForHash<String, Any>()
                    .get("price:${holding.symbol}", "price")?.toString()?.toDoubleOrNull() ?: holding.avgPrice
                ((currentPrice - holding.avgPrice) / holding.avgPrice) * 100
            } / holdings.size

            // ZADD ranking:profit {수익률} {userId}
            redisTemplate.opsForZSet().add(rankingKey, userId, totalProfitRate)
            log.debug("Ranking updated: $userId = $totalProfitRate%")
        }
    }

    fun getTopRanking(count: Long = 10): List<Map<String, Any>> {
        // ZREVRANGE ranking:profit 0 9 WITHSCORES
        return redisTemplate.opsForZSet()
            .reverseRangeWithScores(rankingKey, 0, count - 1)
            ?.mapIndexed { index, tuple ->
                mapOf("rank" to index + 1, "userId" to (tuple.value ?: ""), "profitRate" to (tuple.score ?: 0.0))
            } ?: emptyList()
    }
}
```

**Step 4: 랭킹 API 확인**

```bash
curl http://localhost:8080/api/ranking
```

**Step 5: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/portfolio/ backend/src/main/kotlin/com/stockflow/ranking/
git commit -m "feat: portfolio service + redis sorted set ranking"
```

---

## Task 11: WebSocket 실시간 시세 Push

**Files:**
- Create: `backend/src/main/kotlin/com/stockflow/config/WebSocketConfig.kt`
- Create: `backend/src/main/kotlin/com/stockflow/price/PriceWebSocketHandler.kt`

**Step 1: WebSocketConfig.kt 작성**

```kotlin
package com.stockflow.config

import com.stockflow.price.PriceWebSocketHandler
import org.springframework.context.annotation.Configuration
import org.springframework.web.socket.config.annotation.EnableWebSocket
import org.springframework.web.socket.config.annotation.WebSocketConfigurer
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry

@Configuration
@EnableWebSocket
class WebSocketConfig(private val handler: PriceWebSocketHandler) : WebSocketConfigurer {
    override fun registerWebSocketHandlers(registry: WebSocketHandlerRegistry) {
        registry.addHandler(handler, "/ws/prices").setAllowedOrigins("*")
    }
}
```

**Step 2: PriceWebSocketHandler.kt 작성**

```kotlin
package com.stockflow.price

import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Component
import org.springframework.web.socket.TextMessage
import org.springframework.web.socket.WebSocketSession
import org.springframework.web.socket.handler.TextWebSocketHandler
import java.util.concurrent.CopyOnWriteArrayList

@Component
class PriceWebSocketHandler(private val objectMapper: ObjectMapper) : TextWebSocketHandler() {

    private val sessions = CopyOnWriteArrayList<WebSocketSession>()

    override fun afterConnectionEstablished(session: WebSocketSession) {
        sessions.add(session)
    }

    override fun afterConnectionClosed(session: WebSocketSession, status: org.springframework.web.socket.CloseStatus) {
        sessions.remove(session)
    }

    @KafkaListener(topics = ["stock-prices"], groupId = "websocket-group")
    fun broadcast(event: PriceEvent) {
        val message = TextMessage(objectMapper.writeValueAsString(event))
        sessions.filter { it.isOpen }.forEach { it.sendMessage(message) }
    }
}
```

**Step 3: WebSocket 연결 테스트**

```bash
# wscat 설치 후
npx wscat -c ws://localhost:8080/ws/prices
```

Expected: 실시간 시세 이벤트 JSON 수신

**Step 4: Commit**

```bash
git add backend/src/main/kotlin/com/stockflow/config/WebSocketConfig.kt backend/src/main/kotlin/com/stockflow/price/PriceWebSocketHandler.kt
git commit -m "feat: websocket real-time price broadcasting"
```

---

## Task 12: Next.js 프론트엔드 셋업 + 실시간 차트

**Files:**
- Create: `frontend/` (Next.js 프로젝트)

**Step 1: Next.js 프로젝트 생성**

```bash
cd stock-flow
npx create-next-app@latest frontend --typescript --tailwind --app --no-src-dir
cd frontend
npm install lightweight-charts
```

**Step 2: useWebSocket.ts 작성**

```typescript
// frontend/app/hooks/useWebSocket.ts
import { useEffect, useState } from 'react'

export interface PriceEvent {
  symbol: string
  price: number
  change: number
  timestamp: number
}

export function useWebSocket() {
  const [prices, setPrices] = useState<Record<string, PriceEvent>>({})

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8080/ws/prices')
    ws.onmessage = (e) => {
      const event: PriceEvent = JSON.parse(e.data)
      setPrices(prev => ({ ...prev, [event.symbol]: event }))
    }
    return () => ws.close()
  }, [])

  return prices
}
```

**Step 3: PriceChart.tsx 작성**

```typescript
// frontend/app/components/PriceChart.tsx
'use client'
import { useEffect, useRef } from 'react'
import { createChart } from 'lightweight-charts'
import { PriceEvent } from '../hooks/useWebSocket'

export function PriceChart({ symbol, events }: { symbol: string, events: PriceEvent[] }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current) return
    const chart = createChart(ref.current, { width: 600, height: 300 })
    const lineSeries = chart.addLineSeries()

    const data = events.map(e => ({
      time: Math.floor(e.timestamp / 1000) as any,
      value: e.price
    }))
    lineSeries.setData(data)

    return () => chart.remove()
  }, [events])

  return <div ref={ref} />
}
```

**Step 4: 메인 대시보드 page.tsx 작성**

```typescript
// frontend/app/page.tsx
'use client'
import { useWebSocket } from './hooks/useWebSocket'

export default function Dashboard() {
  const prices = useWebSocket()

  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold mb-6">StockFlow Dashboard</h1>
      <div className="grid grid-cols-2 gap-4">
        {Object.entries(prices).map(([symbol, data]) => (
          <div key={symbol} className="border rounded p-4">
            <h2 className="text-xl font-semibold">{symbol}</h2>
            <p className="text-3xl">${data.price.toFixed(2)}</p>
            <p className={data.change >= 0 ? 'text-green-500' : 'text-red-500'}>
              {data.change >= 0 ? '+' : ''}{data.change.toFixed(2)}%
            </p>
          </div>
        ))}
      </div>
    </main>
  )
}
```

**Step 5: 프론트 실행 확인**

```bash
cd frontend
npm run dev
```

http://localhost:3000 접속 → 실시간 시세 업데이트 확인

**Step 6: Commit**

```bash
git add frontend/
git commit -m "feat: nextjs dashboard with real-time price updates"
```

---

## Task 13: 장애 시나리오 실험 (학습 마무리)

**각 실험 후 관찰 포인트:**

### 실험 1: Consumer 리밸런싱
```bash
# 앱 2개 인스턴스 실행 후 1개 종료
# Kafka UI에서 파티션 재배정 확인
./gradlew bootRun --args='--server.port=8081' &
# 8081 프로세스 종료 → Kafka UI에서 리밸런싱 확인
```

### 실험 2: 중복 메시지 처리
```bash
# 같은 orderId로 2번 POST → 두 번째는 idempotency key로 차단 확인
ORDER_ID=$(curl -s -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"user1","symbol":"AAPL","quantity":1,"orderType":"BUY"}' | jq -r .id)
echo "첫 번째: $ORDER_ID"
# 로그에서 "Duplicate order detected" 확인
```

### 실험 3: Saga 보상 트랜잭션 강제 발생
```bash
# MatchingService의 실패 확률을 100%로 임시 변경
# POST 주문 → Kafka UI에서 MATCH_FAILED → BALANCE_REFUNDED 이벤트 확인
```

### 실험 4: 파티션별 순서 보장 확인
```bash
# Kafka UI → stock-prices 토픽 → AAPL 메시지가 항상 같은 파티션 번호인지 확인
```

---

## 면접 답변 준비 체크리스트

- [ ] Consumer Group이란? → price-cache-group vs price-alert-group 예시로 설명
- [ ] 파티션 전략을 어떻게 결정했나? → 종목코드 key로 순서 보장한 이유 설명
- [ ] Exactly-once를 어떻게 구현했나? → Redis idempotency key 로직 설명
- [ ] Saga 패턴이란? → ORDER_PLACED → BALANCE_DEDUCTED → ORDER_MATCHED 흐름 설명
- [ ] 보상 트랜잭션이란? → MATCH_FAILED → BALANCE_REFUNDED 흐름 설명
- [ ] 이벤트 경계를 어디까지 묶었나? → "잔고 차감과 체결을 왜 분리했는가" 설명
- [ ] 다른 도메인 실패 시 처리? → Kafka 이벤트로 비동기 보상, DB 트랜잭션과 분리
