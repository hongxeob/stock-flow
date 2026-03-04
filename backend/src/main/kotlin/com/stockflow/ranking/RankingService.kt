package com.stockflow.ranking

import com.stockflow.portfolio.PortfolioRepository
import org.slf4j.LoggerFactory
import org.springframework.data.redis.core.RedisTemplate
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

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

            redisTemplate.opsForZSet().add(rankingKey, userId, totalProfitRate)
            log.debug("Ranking updated: $userId = $totalProfitRate%")
        }
    }

    fun getTopRanking(count: Long = 10): List<Map<String, Any>> {
        return redisTemplate.opsForZSet()
            .reverseRangeWithScores(rankingKey, 0, count - 1)
            ?.mapIndexed { index, tuple ->
                mapOf("rank" to index + 1, "userId" to (tuple.value ?: ""), "profitRate" to (tuple.score ?: 0.0))
            } ?: emptyList()
    }
}

@RestController
@RequestMapping("/api/ranking")
class RankingController(private val rankingService: RankingService) {
    @GetMapping
    fun getRanking() = rankingService.getTopRanking()
}
