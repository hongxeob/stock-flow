import { useEffect, useState } from 'react'
import { PriceEvent } from './useWebSocket'

export function usePriceHistory(symbol: string) {
  const [history, setHistory] = useState<PriceEvent[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!symbol) return
    setLoading(true)
    fetch(`http://localhost:8080/api/prices/history/${symbol}?limit=100`)
      .then(r => r.json())
      .then((data: Array<{price: number, change: number, timestamp: number}>) => {
        const events: PriceEvent[] = data.map(d => ({
          symbol,
          price: Number(d.price),
          change: Number(d.change),
          timestamp: Number(d.timestamp)
        }))
        setHistory(events.reverse()) // reverse so oldest first
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [symbol])

  return { history, loading }
}
