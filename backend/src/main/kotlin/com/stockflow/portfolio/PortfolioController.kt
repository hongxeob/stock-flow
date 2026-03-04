package com.stockflow.portfolio

import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@CrossOrigin(origins = ["http://localhost:3000"])
@RestController
@RequestMapping("/api/portfolio")
class PortfolioController(private val portfolioRepository: PortfolioRepository) {
    @GetMapping("/{userId}")
    fun getPortfolio(@PathVariable userId: String): ResponseEntity<List<Portfolio>> {
        return ResponseEntity.ok(portfolioRepository.findByUserId(userId))
    }
}
