'use client'
import { useEffect, useRef } from 'react'
import { createChart } from 'lightweight-charts'
import { PriceEvent } from '../hooks/useWebSocket'

export function PriceChart({ symbol, events }: { symbol: string, events: PriceEvent[] }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current) return
    const chart = createChart(ref.current, { width: 600, height: 300 })
    const lineSeries = chart.addLineSeries()

    const data = events.map(e => ({
      time: Math.floor(e.timestamp / 1000) as any,
      value: e.price
    }))
    lineSeries.setData(data)

    return () => chart.remove()
  }, [events])

  return <div ref={ref} />
}
