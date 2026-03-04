package com.stockflow.order

import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.CrossOrigin
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

@CrossOrigin(origins = ["http://localhost:3000"])
@RestController
@RequestMapping("/api/orders")
class OrderController(private val orderService: OrderService) {
    @PostMapping
    fun placeOrder(
        @RequestBody request: OrderRequest,
    ): ResponseEntity<Order> {
        return ResponseEntity.ok(orderService.placeOrder(request))
    }

    @GetMapping("/{id}")
    fun getOrder(
        @PathVariable id: String,
    ): ResponseEntity<Order> {
        val order = orderService.getOrder(id)
        return if (order != null) ResponseEntity.ok(order) else ResponseEntity.notFound().build()
    }

    @GetMapping
    fun getOrdersByUser(
        @RequestParam userId: String,
    ): ResponseEntity<List<Order>> {
        return ResponseEntity.ok(orderService.getOrdersByUser(userId))
    }
}
