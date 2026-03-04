package com.stockflow.price

import org.springframework.data.redis.core.RedisTemplate
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@CrossOrigin(origins = ["http://localhost:3000"])
@RestController
@RequestMapping("/api/prices")
class PriceController(private val redisTemplate: RedisTemplate<String, Any>) {

    @GetMapping("/current")
    fun getCurrentPrices(
        @RequestParam(defaultValue = "AAPL,TSLA,GOOGL,MSFT") symbols: String
    ): ResponseEntity<Map<String, Map<String, Any?>>> {
        val result = symbols.split(",").map { it.trim() }.filter { it.isNotEmpty() }.associate { symbol ->
            val key = "price:$symbol"
            val hash = redisTemplate.opsForHash<String, Any>().entries(key)
            symbol to hash
        }
        return ResponseEntity.ok(result)
    }

    @GetMapping("/history/{symbol}")
    fun getPriceHistory(
        @PathVariable symbol: String,
        @RequestParam(defaultValue = "100") limit: Long
    ): ResponseEntity<List<Any>> {
        val key = "price:$symbol:history"
        val history = redisTemplate.opsForList().range(key, 0, limit - 1) ?: emptyList()
        return ResponseEntity.ok(history)
    }
}
