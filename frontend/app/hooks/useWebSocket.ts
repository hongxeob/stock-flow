import { useEffect, useState } from 'react'

export interface PriceEvent {
  symbol: string
  price: number
  change: number
  timestamp: number
}

export function useWebSocket() {
  const [prices, setPrices] = useState<Record<string, PriceEvent>>({})

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8080/ws/prices')
    ws.onmessage = (e) => {
      const event: PriceEvent = JSON.parse(e.data)
      setPrices(prev => ({ ...prev, [event.symbol]: event }))
    }
    return () => ws.close()
  }, [])

  return prices
}
