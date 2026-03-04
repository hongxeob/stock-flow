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
