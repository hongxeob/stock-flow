package com.stockflow.ranking

import org.springframework.web.bind.annotation.CrossOrigin
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@CrossOrigin(origins = ["http://localhost:3000"])
@RestController
@RequestMapping("/api/ranking")
class RankingController(private val rankingService: RankingService) {
    @GetMapping
    fun getRanking() = rankingService.getTopRanking()
}
