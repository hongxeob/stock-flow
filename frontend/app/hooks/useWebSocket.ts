import { useEffect, useRef, useState } from 'react'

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
