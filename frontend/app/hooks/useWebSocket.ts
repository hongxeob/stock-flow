import { useEffect, useRef, useState } from 'react'
import { API_BASE_URL } from '../lib/constants'

export interface PriceEvent {
  symbol: string
  price: number
  change: number
  timestamp: number
}

export function useWebSocket() {
  const [prices, setPrices] = useState<Record<string, PriceEvent>>({})
  const retryCount = useRef(0)
  const maxRetries = 5

  // 초기 로드: Redis 캐시에서 현재 시세를 가져와 스켈레톤 즉시 해제
  useEffect(() => {
    fetch(`${API_BASE_URL}/api/prices/current`)
      .then(r => r.json())
      .then((data: Record<string, { price: number; change: number; timestamp: number }>) => {
        const initial: Record<string, PriceEvent> = {}
        Object.entries(data).forEach(([symbol, d]) => {
          if (d.price != null) {
            initial[symbol] = { symbol, price: Number(d.price), change: Number(d.change), timestamp: Number(d.timestamp) }
          }
        })
        setPrices(initial)
      })
      .catch(() => {})
  }, [])

  // WebSocket: 이후 실시간 업데이트
  useEffect(() => {
    let ws: WebSocket
    let retryTimeout: ReturnType<typeof setTimeout>

    const connect = () => {
      ws = new WebSocket('ws://localhost:8080/ws/prices')
      ws.onmessage = (e) => {
        const event: PriceEvent = JSON.parse(e.data)
        setPrices(prev => ({ ...prev, [event.symbol]: event }))
      }
      ws.onopen = () => { retryCount.current = 0 }
      ws.onclose = () => {
        if (retryCount.current < maxRetries) {
          const delay = 1000 * Math.pow(2, retryCount.current++)
          retryTimeout = setTimeout(connect, delay)
        }
      }
    }

    connect()
    return () => {
      clearTimeout(retryTimeout)
      ws?.close()
    }
  }, [])

  return prices
}
