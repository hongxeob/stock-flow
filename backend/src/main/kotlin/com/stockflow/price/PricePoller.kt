package com.stockflow.price

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component
import org.springframework.web.client.RestTemplate

@Component
class PricePoller(
    private val priceProducer: PriceProducer,
    private val restTemplate: RestTemplate,
    @Value("\${alphavantage.api-key}") private val apiKey: String,
    @Value("\${alphavantage.base-url}") private val baseUrl: String,
    @Value("\${stockflow.tracked-symbols}") private val symbols: List<String>,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    @Scheduled(fixedDelay = 60000) // 60초마다 — Alpha Vantage 무료 분당 5회 한도 내 (4종목)
    fun poll() {
        symbols.forEach { symbol ->
            try {
                val url = "$baseUrl/query?function=GLOBAL_QUOTE&symbol=$symbol&apikey=$apiKey"
                val response = restTemplate.getForObject(url, Map::class.java)
                val quote = (response?.get("Global Quote") as? Map<*, *>) ?: return@forEach

                val event =
                    PriceEvent(
                        symbol = symbol,
                        price = (quote["05. price"] as? String)?.toDoubleOrNull() ?: 0.0,
                        change =
                            (quote["10. change percent"] as? String)
                                ?.replace("%", "")?.toDoubleOrNull() ?: 0.0,
                    )
                priceProducer.send(event)
                log.info("Polled $symbol: ${event.price}")
            } catch (e: Exception) {
                log.warn("Failed to poll $symbol: ${e.message}")
            }
        }
    }
}
