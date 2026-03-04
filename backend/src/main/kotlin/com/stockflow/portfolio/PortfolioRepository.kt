package com.stockflow.portfolio

import org.springframework.data.jpa.repository.JpaRepository

interface PortfolioRepository : JpaRepository<Portfolio, Long> {
    fun findByUserId(userId: String): List<Portfolio>

    fun findByUserIdAndSymbol(
        userId: String,
        symbol: String,
    ): Portfolio?
}
