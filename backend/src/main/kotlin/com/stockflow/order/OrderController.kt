package com.stockflow.order

import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.*

@RestController
@RequestMapping("/api/orders")
class OrderController(private val orderService: OrderService) {

    @PostMapping
    fun placeOrder(@RequestBody request: OrderRequest): ResponseEntity<Order> {
        return ResponseEntity.ok(orderService.placeOrder(request))
    }

    @GetMapping("/{id}")
    fun getOrder(@PathVariable id: String): ResponseEntity<Order> {
        return ResponseEntity.notFound().build()
    }
}
