package com.stockflow.price

import com.fasterxml.jackson.databind.ObjectMapper
import org.slf4j.LoggerFactory
import org.springframework.kafka.annotation.KafkaListener
import org.springframework.stereotype.Component
import org.springframework.web.socket.TextMessage
import org.springframework.web.socket.WebSocketSession
import org.springframework.web.socket.handler.TextWebSocketHandler
import java.util.concurrent.CopyOnWriteArrayList

@Component
class PriceWebSocketHandler(private val objectMapper: ObjectMapper) : TextWebSocketHandler() {
    private val log = LoggerFactory.getLogger(javaClass)
    private val sessions = CopyOnWriteArrayList<WebSocketSession>()

    override fun afterConnectionEstablished(session: WebSocketSession) {
        sessions.add(session)
    }

    override fun afterConnectionClosed(
        session: WebSocketSession,
        status: org.springframework.web.socket.CloseStatus,
    ) {
        sessions.remove(session)
    }

    @KafkaListener(topics = ["stock-prices"], groupId = "websocket-group")
    fun broadcast(event: PriceEvent) {
        val message = TextMessage(objectMapper.writeValueAsString(event))
        sessions.filter { it.isOpen }.forEach { session ->
            try {
                session.sendMessage(message)
            } catch (e: Exception) {
                log.warn("Failed to send to session ${session.id}, removing", e)
                sessions.remove(session)
            }
        }
    }
}
