package com.stockflow.order

import jakarta.persistence.Entity
import jakarta.persistence.EnumType
import jakarta.persistence.Enumerated
import jakarta.persistence.Id
import jakarta.persistence.Table

@Entity
@Table(name = "orders")
data class Order(
    @Id val id: String = java.util.UUID.randomUUID().toString(),
    val userId: String,
    val symbol: String,
    val quantity: Int,
    val orderType: OrderType,
    @Enumerated(EnumType.STRING)
    var status: OrderStatus = OrderStatus.PLACED,
    val createdAt: Long = System.currentTimeMillis(),
)

enum class OrderType { BUY, SELL }

enum class OrderStatus { PLACED, BALANCE_DEDUCTED, MATCHED, CANCELLED, FAILED }

data class OrderRequest(val userId: String, val symbol: String, val quantity: Int, val orderType: OrderType)

data class OrderPlacedEvent(val orderId: String, val userId: String, val symbol: String, val quantity: Int, val orderType: OrderType)
