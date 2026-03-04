'use client'
import { useEffect, useRef } from 'react'
import { createChart, ColorType, IChartApi, ISeriesApi, LineData } from 'lightweight-charts'
import { PriceEvent } from '../hooks/useWebSocket'
import { usePriceHistory } from '../hooks/usePriceHistory'

interface PriceChartProps {
  symbol: string
  events: PriceEvent[]
}

export function PriceChart({ symbol, events }: PriceChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Line'> | null>(null)
  const { history } = usePriceHistory(symbol)

  useEffect(() => {
    if (!chartContainerRef.current) return

    const handleResize = () => {
      chartRef.current?.applyOptions({ width: chartContainerRef.current?.clientWidth })
    }

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#0f1117' },
        textColor: '#9ca3af',
      },
      grid: {
        vertLines: { color: '#1e222d' },
        horzLines: { color: '#1e222d' },
      },
      width: chartContainerRef.current.clientWidth,
      height: 300,
      timeScale: {
        borderColor: 'rgba(197, 203, 206, 0.4)',
        timeVisible: true,
        secondsVisible: false,
      },
    })

    const series = chart.addLineSeries({
      color: '#2962FF',
      lineWidth: 2,
    })

    chartRef.current = chart
    seriesRef.current = series

    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      chart.remove()
    }
  }, [])

  useEffect(() => {
    if (!seriesRef.current) return

    // Merge history + live events, deduplicate by timestamp
    const liveForSymbol = events.filter(e => e.symbol === symbol)
    const allEvents = [...history, ...liveForSymbol]

    const seen = new Set<number>()
    const data: LineData[] = allEvents
      .map(e => ({
        time: (Math.floor(e.timestamp / 1000)) as any,
        value: e.price,
        _ts: e.timestamp,
      }))
      .sort((a, b) => a._ts - b._ts)
      .filter(e => {
        if (seen.has(e.time as number)) return false
        seen.add(e.time as number)
        return true
      })
      .map(({ time, value }) => ({ time, value }))

    if (data.length > 0) {
      seriesRef.current.setData(data)
    }
  }, [events, history, symbol])

  const latest = events.filter(e => e.symbol === symbol).at(-1) ?? history.at(-1)
  const currentPrice = latest?.price
  const currentChange = latest?.change ?? 0
  const isPositive = currentChange >= 0

  return (
    <div className="trading-card p-6 flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-500 font-bold">
            {symbol[0]}
          </div>
          <div>
            <h2 className="text-xl font-bold">{symbol}</h2>
            <span className="text-sm text-gray-400">Real-time Performance</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {currentPrice != null && (
            <div className="text-right">
              <div className="text-lg font-bold">${currentPrice.toFixed(2)}</div>
              <div className={`text-sm ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                {isPositive ? '+' : ''}{currentChange.toFixed(2)}%
              </div>
            </div>
          )}
          <div className="flex gap-2">
            {['1D', '1W', '1M', '1Y'].map(t => (
              <button key={t} className="px-3 py-1 rounded text-xs bg-[#2a2e39] hover:bg-[#363c4e] transition-colors">
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div ref={chartContainerRef} className="w-full" />
    </div>
  )
}
