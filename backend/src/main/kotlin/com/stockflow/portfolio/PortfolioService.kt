package com.stockflow.portfolio

import com.stockflow.trading.TradingEvent
import com.stockflow.trading.TradingEventType
import org.slf4j.LoggerFactory
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class PortfolioService(private val portfolioRepository: PortfolioRepository) {
    private val log = LoggerFactory.getLogger(javaClass)

    @Transactional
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
            portfolioRepository.save(
                Portfolio(
                    userId = event.userId,
                    symbol = event.symbol,
                    quantity = event.quantity,
                    avgPrice = event.price,
                ),
            )
        }
        log.info("Portfolio updated for ${event.userId}: ${event.symbol} x${event.quantity}")
    }
}
