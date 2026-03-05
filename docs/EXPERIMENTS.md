# StockFlow 장애 시나리오 실험 가이드

Kafka + Redis 핵심 개념을 직접 체험하는 실험 모음.

## 사전 준비

```bash
# 인프라 시작
cd /path/to/stock-flow
docker-compose up -d

# 백엔드 시작
cd backend
./gradlew bootRun

# 프론트엔드 시작 (별도 터미널)
cd frontend
npm install && npm run dev
```

---

## 실험 1: Consumer 리밸런싱

**목적:** 인스턴스 추가/제거 시 파티션이 어떻게 재배정되는지 확인

```bash
# 두 번째 인스턴스 실행 (별도 터미널)
cd backend
./gradlew bootRun --args='--server.port=8081'
```

**관찰:** Kafka UI (http://localhost:8989) → Consumer Groups → `price-cache-group`

- 인스턴스 2개일 때: 10개 파티션이 2개 인스턴스에 분배됨
- 8081 프로세스 종료 후: 파티션이 다시 8080으로 재배정됨 (리밸런싱 발생)

**면접 답변 포인트:**

> "Consumer가 죽으면 group coordinator가 리밸런싱을 트리거합니다. 파티션은 살아있는 Consumer에 재분배되며, 이 과정에서 일시적인 처리 지연이 발생할 수 있습니다."

---

## 실험 2: Exactly-once — Idempotency Key

**목적:** Redis idempotency key로 중복 이벤트 발행을 방지하는지 확인

```bash
# 주문 생성
ORDER_ID=$(curl -s -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"user1","symbol":"AAPL","quantity":1,"orderType":"BUY"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")

echo "Order ID: $ORDER_ID"
```

**관찰:** 백엔드 로그에서 두 번째 동일 주문 시 `"Duplicate order detected: $ORDER_ID"` 확인

**면접 답변 포인트:**

> "Redis의 `setIfAbsent` (SETNX)를 idempotency key로 활용합니다. 같은 orderId로 중복 요청이 오면 Kafka 이벤트를 발행하지 않아 exactly-once 의미론을 구현합니다."

---

## 실험 3: Saga 보상 트랜잭션 강제 발생

**목적:** MatchingService 실패 시 자동으로 잔고가 환불되는지 확인

```bash
# MatchingService.kt 에서 실패 확률을 100%로 임시 변경:
# val isMatchFailed = Random.nextDouble() < 1.0  (0.1 → 1.0)
# 재시작 후 주문 생성

curl -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"user1","symbol":"AAPL","quantity":1,"orderType":"BUY"}'
```

**관찰:** Kafka UI → `trading-events` 토픽에서 이벤트 시퀀스 확인:

```
BALANCE_DEDUCTED → MATCH_FAILED → BALANCE_REFUNDED
```

**면접 답변 포인트:**

> "Choreography Saga에서 각 서비스는 이벤트를 구독하고 자신의 역할을 수행합니다. 실패 시 보상 이벤트를 발행하여 이전 단계를 롤백합니다. 중앙 오케스트레이터 없이 분산 트랜잭션을 처리합니다."

---

## 실험 4: 파티션별 순서 보장 확인

**목적:** 같은 symbol의 시세가 항상 같은 파티션으로 라우팅되는지 확인

**관찰:** Kafka UI → `stock-prices` 토픽 → Messages 탭

- AAPL 메시지는 항상 동일한 파티션 번호
- TSLA 메시지는 항상 동일한 파티션 번호 (AAPL과 다를 수 있음)

```bash
# 파티션 분포 확인 (kafka-console-consumer 활용)
docker exec -it stock-flow-kafka-1 \
  kafka-console-consumer --bootstrap-server localhost:9092 \
  --topic stock-prices --from-beginning \
  --property print.partition=true --property print.key=true \
  --max-messages 20
```

**면접 답변 포인트:**

> "Kafka는 동일한 key에 대해 hash(key) % partitionCount 로 파티션을 결정합니다. **종목코드를 key로 사용하면 같은 종목의 시세는 항상 같은 파티션에 저장되어 순서가 보장**됩니다."

---

## 면접 답변 체크리스트

- [ ]  **Consumer Group이란?** → `price-cache-group` vs `price-alert-group` 예시로 설명
- [ ]  **파티션 전략을 어떻게 결정했나?** → 종목코드 key로 순서 보장한 이유
- [ ]  **Exactly-once를 어떻게 구현했나?** → Redis idempotency key 로직
- [ ]  **Saga 패턴이란?** → ORDER_PLACED → BALANCE_DEDUCTED → ORDER_MATCHED 흐름
- [ ]  **보상 트랜잭션이란?** → MATCH_FAILED → BALANCE_REFUNDED 흐름
- [ ]  **이벤트 경계를 어디까지 묶었나?** → 잔고 차감과 체결을 왜 분리했는가
- [ ]  **다른 도메인 실패 시 처리?** → Kafka 이벤트로 비동기 보상, DB 트랜잭션과 분리
