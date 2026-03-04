package com.stockflow.order

import org.springframework.data.jpa.repository.JpaRepository

interface OrderRepository : JpaRepository<Order, String> {
    fun findByUserId(userId: String): List<Order>
}
