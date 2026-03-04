package com.stockflow.price

data class PriceEvent(
    val symbol: String,
    val price: Double,
    val change: Double,
    val timestamp: Long = System.currentTimeMillis(),
)
