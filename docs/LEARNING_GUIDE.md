# StockFlow 학습 가이드

이 프로젝트에서 배울 수 있는 개념들을 **학습 순서**대로 정리한 문서입니다.

---

## 전체 아키텍처 한눈에 보기

```
[Alpha Vantage API]
        ↓ (15초마다 폴링)
[PricePoller]
        ↓ Kafka produce (key=symbol)
[stock-prices 토픽 — 10 파티션]
        ↓ (3개 Consumer Group이 독립 소비)
  ├── price-cache-group  → [PriceCacheConsumer]  → Redis Hash + List
  ├── price-alert-group  → [PriceAlertConsumer]  → Redis 알림 조회
  └── websocket-group    → [PriceWebSocketHandler] → 브라우저 WebSocket

[OrderController] → [OrderService]
        ↓ Redis idempotency key 체크
        ↓ Kafka produce (key=userId)
[orders 토픽 — 5 파티션]
        ↓
[BalanceService] (balance-group)
        ├── Redis에서 잔고 조회/차감
        └── → [trading-events] BALANCE_DEDUCTED
                    ↓
            [MatchingService] (matching-group)
                    ├── 성공 → ORDER_MATCHED
                    └── 실패 → MATCH_FAILED
                                  ↓
                    [BalanceService] (balance-refund-group)
                                  └── 잔고 환불 → BALANCE_REFUNDED

[RankingService] — 30초마다 Redis Sorted Set 업데이트
```

---

## 학습 로드맵

### Phase 1. 인프라 이해 (30분)

**목표:** 이 프로젝트가 왜 Kafka, Redis, PostgreSQL을 함께 쓰는지 이해한다.

**읽을 파일:**

- `docker-compose.yml` — Zookeeper, Kafka, Redis, PostgreSQL, Kafka-UI 구성
- `src/main/resources/application.yml` — 각 인프라 연결 설정

**핵심 질문:**

- PostgreSQL은 어떤 데이터를 저장하는가? (주문 이력, 포트폴리오 — 영속성 필요)
- Redis는 어떤 데이터를 저장하는가? (시세, 잔고, 랭킹 — 빠른 읽기/쓰기 필요)
- Kafka는 왜 필요한가? (서비스 간 비동기 통신, 실패 복구)

---

### Phase 2. Kafka 기초 — 토픽과 파티션 (1시간)

**목표:** Kafka 토픽 설계와 파티션 전략을 이해한다.

**읽을 파일:**

1. `config/KafkaConfig.kt` — 3개 토픽 정의

**핵심 개념:**


| 토픽             | 파티션 수 | 파티션 Key        | 이유                                           |
| ---------------- | --------- | ----------------- | ---------------------------------------------- |
| `stock-prices`   | 10        | 종목코드 (symbol) | 같은 종목 시세는 항상 같은 파티션 → 순서 보장 |
| `orders`         | 5         | 유저ID (userId)   | 같은 유저 주문은 순서대로 처리                 |
| `trading-events` | 5         | 유저ID (userId)   | Saga 이벤트가 유저 단위로 순서 보장            |

**실험:** `EXPERIMENTS.md` 실험 4 — 파티션 순서 확인

---

### Phase 3. Kafka Producer 패턴 (30분)

**목표:** 비동기 produce와 동기 produce의 차이를 이해한다.

**읽을 파일:**
2. `price/PriceProducer.kt`
3. `price/PricePoller.kt`

**핵심 포인트:**

- `kafkaTemplate.send().whenComplete { }` → 비동기: 실패해도 흐름을 막지 않음
- `kafkaTemplate.send().get()` → 동기: 테스트에서 결과를 즉시 확인할 때 사용
- `send("topic", key, value)` — **key가 파티션을 결정**한다

```kotlin
// PriceProducer.kt:13
kafkaTemplate.send("stock-prices", event.symbol, event)
//                  토픽명          key=종목코드   value
```

---

### Phase 4. Kafka Consumer Group — 독립 소비 (1시간)

©**목표:** 하나의 토픽을 여러 Consumer Group이 독립적으로 소비하는 원리를 이해한다.

**읽을 파일:**
4. `price/PriceCacheConsumer.kt` — groupId: `price-cache-group`
5. `price/PriceAlertConsumer.kt` — groupId: `price-alert-group`
6. `price/PriceWebSocketHandler.kt` — groupId: `websocket-group`

**핵심 개념:**

```
stock-prices 토픽의 메시지 1개
    ↓ (3개 그룹이 각자 독립 offset 유지)
├── price-cache-group  → Redis에 시세 저장
├── price-alert-group  → 알림 조건 체크
└── websocket-group    → 브라우저에 실시간 전송
```

> 같은 메시지를 3번 처리하는 게 아니라, 3개의 독립적인 목적으로 각자 처리한다.

**실험:** `EXPERIMENTS.md` 실험 1 — Consumer 리밸런싱

---

### Phase 5. Redis 자료구조 활용 (1시간)

**목표:** Redis의 Hash, List, Sorted Set, String을 언제 왜 쓰는지 이해한다.

**읽을 파일:**
7. `price/PriceCacheConsumer.kt` — Hash, List
8. `trading/BalanceService.kt` — String (잔고)
9. `ranking/RankingService.kt` — Sorted Set

**자료구조별 용도:**


| Redis 자료구조 | 키 패턴                  | 용도                                       |
| -------------- | ------------------------ | ------------------------------------------ |
| Hash           | `price:AAPL`             | 최신 시세 (price, change, timestamp 필드)  |
| List           | `price:AAPL:history`     | 시세 히스토리 최근 200개 (leftPush + trim) |
| String         | `balance:user1`          | 유저 잔고 (원자적 읽기/쓰기)               |
| Sorted Set     | `ranking:profit`         | 수익률 랭킹 (score=수익률, ZADD/ZREVRANGE) |
| String (SETNX) | `order:idempotency:{id}` | 중복 이벤트 방지용 idempotency key         |

```kotlin
// Hash 읽기 예시 (BalanceService.kt:32)
redisTemplate.opsForHash<String, Any>().get("price:${event.symbol}", "price")

// Sorted Set 업데이트 (RankingService.kt:33)
redisTemplate.opsForZSet().add("ranking:profit", userId, totalProfitRate)
```

---

### Phase 6. Exactly-once — 중복 방지 (30분)

**목표:** 메시지 중복 발행을 Redis로 방지하는 패턴을 이해한다.

**읽을 파일:**
10. `order/OrderService.kt`

**핵심 패턴:**

```kotlin
// OrderService.kt:34
val isNew = redisTemplate.opsForValue()
    .setIfAbsent(idempotencyKey, "1", Duration.ofHours(24))
// SETNX: 키가 없으면 SET하고 true 반환, 이미 있으면 false 반환

if (isNew == true) {
    kafkaTemplate.send("orders", ...)  // 첫 번째만 Kafka에 발행
} else {
    log.warn("Duplicate order detected")  // 중복 요청 무시
}
```

**실험:** `EXPERIMENTS.md` 실험 2

---

### Phase 7. Saga 패턴 — 분산 트랜잭션 (2시간)

**목표:** Choreography Saga로 분산 트랜잭션을 구현하는 전체 흐름을 이해한다.

**읽을 파일:**
11. `trading/TradingEvent.kt` — 이벤트 타입 enum
12. `trading/BalanceService.kt` — Saga 시작 + 보상 트랜잭션
13. `trading/MatchingService.kt` — Saga 중간 단계 + 실패 발행

**정상 흐름:**

```
1. OrderService     → orders 토픽          : OrderPlacedEvent
2. BalanceService   → trading-events 토픽  : BALANCE_DEDUCTED  (잔고 차감)
3. MatchingService  → trading-events 토픽  : ORDER_MATCHED     (체결 완료)
```

**실패/보상 흐름:**

```
1. OrderService     → orders 토픽          : OrderPlacedEvent
2. BalanceService   → trading-events 토픽  : BALANCE_DEDUCTED
3. MatchingService  → trading-events 토픽  : MATCH_FAILED      (체결 실패)
4. BalanceService   → trading-events 토픽  : BALANCE_REFUNDED  (잔고 환불 ← 보상)
```

**왜 Choreography인가?**

- 중앙 오케스트레이터 없이 각 서비스가 이벤트를 보고 스스로 판단
- `MatchingService`는 `BalanceService`를 직접 호출하지 않는다
- 느슨한 결합 (Loose Coupling)

**실험:** `EXPERIMENTS.md` 실험 3 — 보상 트랜잭션 강제 발생

---

### Phase 8. WebSocket 실시간 연동 (30분)

**목표:** Kafka Consumer가 WebSocket 브라우저 세션에 직접 Push하는 구조를 이해한다.

**읽을 파일:**
14. `price/PriceWebSocketHandler.kt`
15. `config/WebSocketConfig.kt`

**핵심 패턴:**

```kotlin
// Kafka Consumer + WebSocket Handler를 같은 클래스에 구현
@KafkaListener(topics = ["stock-prices"], groupId = "websocket-group")
fun broadcast(event: PriceEvent) {
    val message = TextMessage(objectMapper.writeValueAsString(event))
    sessions.filter { it.isOpen }.forEach { session ->
        session.sendMessage(message)
    }
}
```

- `CopyOnWriteArrayList`로 멀티스레드 안전하게 세션 관리
- Kafka 메시지가 오는 즉시 모든 연결된 브라우저에 Push

---

### Phase 9. @Transactional — 어디에 왜 붙이는가 (1시간)

**목표:** 서비스 레이어에서 트랜잭션이 필요한 이유와 한계를 이해한다.

**읽을 파일:**
16. `order/OrderService.kt` — `@Transactional` on `placeOrder()`
17. `portfolio/PortfolioService.kt` — `@Transactional` on `onOrderMatched()`
18. `trading/MatchingService.kt` — `@Transactional` on `onBalanceDeducted()`
19. `trading/BalanceService.kt` — `@Transactional` 없음 (의도적)

**서비스별 판단 근거:**

| 서비스 | DB 사용 | 문제 | @Transactional |
|--------|---------|------|----------------|
| `OrderService.placeOrder()` | O | save 후 예외 시 DB 커밋 상태로 이벤트 유실 | **필요** |
| `PortfolioService.onOrderMatched()` | O | find → save 사이 동시 이벤트로 중복 insert 가능 | **필요** |
| `MatchingService.onBalanceDeducted()` | O | order.save 실패해도 Kafka ORDER_MATCHED 발행될 수 있음 | **필요** |
| `BalanceService` | X (Redis만) | Spring @Transactional은 Redis에 적용 안 됨 | **불필요** |

**PortfolioService race condition 예시:**
```
Thread A: findByUserIdAndSymbol("user1", "AAPL") → null
Thread B: findByUserIdAndSymbol("user1", "AAPL") → null  ← A가 아직 저장 전
Thread A: portfolioRepository.save(new Portfolio)
Thread B: portfolioRepository.save(new Portfolio)  ← 중복 insert!
```
`@Transactional`이 있으면 DB 레벨 격리로 이 문제를 방어한다.

---

**@Transactional의 한계 — DB + Kafka 원자성 문제**

`@Transactional`을 붙여도 해결 안 되는 케이스:

```
1. orderRepository.save(order)    ← DB 커밋 성공
2. kafkaTemplate.send("orders")   ← 여기서 Kafka 브로커 다운 → 이벤트 유실!
```

DB는 커밋됐는데 Kafka 이벤트가 발행 안 된 상태가 될 수 있다.
이것은 `@Transactional`로 해결 불가 — Kafka는 DB 트랜잭션 범위 밖이다.

**완벽한 해결책: Outbox Pattern (이 프로젝트에 미구현, 면접 심화 질문)**
```
1. DB 트랜잭션 내에서 orders 테이블 + outbox 테이블에 동시 저장
2. 별도 프로세스(Debezium 등)가 outbox 테이블을 polling → Kafka 발행
3. DB 커밋과 이벤트 발행이 항상 일치
```

---

### Phase 10. 테스트 — EmbeddedKafka (30분)

**목표:** 실제 Kafka 없이 통합 테스트를 작성하는 방법을 이해한다.

**읽을 파일:**
20. `test/.../PricePipelineTest.kt`

**핵심 패턴:**

```kotlin
@SpringBootTest
@EmbeddedKafka(partitions = 10, topics = ["stock-prices"])
@TestPropertySource(properties = [
    "spring.kafka.bootstrap-servers=\${spring.embedded.kafka.brokers}"
])
```

- `@EmbeddedKafka`가 인메모리 Kafka 브로커를 실행
- `spring.embedded.kafka.brokers` 프로퍼티로 자동 주입된 주소 사용
- 동기 `sendAndGet()`으로 파티션 결과를 즉시 검증

---

## 개념별 빠른 참조

### Kafka 관련


| 개념                      | 구현 위치                                        |
| ------------------------- | ------------------------------------------------ |
| 토픽/파티션 설계          | `KafkaConfig.kt`                                 |
| Producer (비동기)         | `PriceProducer.kt:13`                            |
| Producer (동기, 테스트용) | `PriceProducer.kt:24`                            |
| Consumer Group 독립 소비  | `PriceCacheConsumer.kt`, `PriceAlertConsumer.kt` |
| 파티션 key 전략           | `PriceProducer.kt:14`, `OrderService.kt:46`      |
| EmbeddedKafka 테스트      | `PricePipelineTest.kt`                           |

### Redis 관련


| 개념                | 구현 위치                                      |
| ------------------- | ---------------------------------------------- |
| Hash (시세 캐시)    | `PriceCacheConsumer.kt:27`                     |
| List (히스토리)     | `PriceCacheConsumer.kt:31-32`                  |
| String (잔고)       | `BalanceService.kt:23-28`                      |
| Sorted Set (랭킹)   | `RankingService.kt:33`, `RankingService.kt:40` |
| SETNX (idempotency) | `OrderService.kt:34`                           |
| 알림 패턴 매칭      | `PriceAlertConsumer.kt:19`                     |

### Saga 패턴 관련


| 이벤트             | 발행자            | 소비자                  |
| ------------------ | ----------------- | ----------------------- |
| `OrderPlacedEvent` | `OrderService`    | `BalanceService`        |
| `BALANCE_DEDUCTED` | `BalanceService`  | `MatchingService`       |
| `BALANCE_FAILED`   | `BalanceService`  | (최종 실패)             |
| `ORDER_MATCHED`    | `MatchingService` | (최종 성공)             |
| `MATCH_FAILED`     | `MatchingService` | `BalanceService` (보상) |
| `BALANCE_REFUNDED` | `BalanceService`  | (보상 완료)             |

---

## 실험 순서 권장

1. 실험 4 (파티션 순서) → Kafka 파티션 개념 확인
2. 실험 1 (Consumer 리밸런싱) → Consumer Group 동작 확인
3. 실험 2 (Idempotency Key) → Exactly-once 확인
4. 실험 3 (보상 트랜잭션) → Saga 전체 흐름 확인

상세 실험 명령어: `docs/EXPERIMENTS.md`

---

## 면접 답변 핵심 포인트

**Q. Kafka 파티션을 왜 symbol key로 설정했나?**

> 같은 종목의 시세는 순서대로 처리되어야 하기 때문입니다. `hash(symbol) % partitionCount`로 항상 같은 파티션에 라우팅되어 순서가 보장됩니다.

**Q. Consumer Group을 왜 3개로 나눴나?**

> 시세 캐싱, 알림, WebSocket Push는 서로 독립적인 목적입니다. 각자 다른 groupId를 가지면 같은 메시지를 각자의 속도로 독립 처리할 수 있습니다.

**Q. 분산 트랜잭션을 어떻게 처리했나?**

> Choreography Saga 패턴을 사용했습니다. 각 서비스는 `trading-events` 토픽의 이벤트를 구독하고, 자신의 역할을 수행한 뒤 다음 이벤트를 발행합니다. 체결 실패 시 `MATCH_FAILED` 이벤트를 보고 `BalanceService`가 자동으로 잔고를 환불합니다.

**Q. Exactly-once를 어떻게 보장했나?**

> Redis의 `SETNX`(setIfAbsent)를 idempotency key로 사용합니다. 동일한 orderId로 중복 요청이 와도 첫 번째 요청만 Kafka에 이벤트를 발행하고 이후 요청은 무시합니다.
