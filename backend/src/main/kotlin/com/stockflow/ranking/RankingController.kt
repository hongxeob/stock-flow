package com.stockflow.ranking

import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/ranking")
class RankingController(private val rankingService: RankingService) {
    @GetMapping
    fun getRanking() = rankingService.getTopRanking()
}
