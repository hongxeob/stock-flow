'use client'
import { useState, useEffect } from 'react'
import { API_BASE_URL } from '../lib/constants'

interface Position {
  symbol: string
  quantity: number
  avgPrice: number
  currentPrice: number
}

interface PortfolioProps {
  userId?: string
  prices?: Record<string, { price: number }>
}

export function Portfolio({ userId = '', prices = {} }: PortfolioProps) {
  const [positions, setPositions] = useState<Position[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!userId) {
      setPositions([])
      return
    }
    setLoading(true)
    fetch(`${API_BASE_URL}/api/portfolio/${userId}`)
      .then(res => res.json())
      .then(data => {
        const mapped = data.map((p: any) => ({
          ...p,
          currentPrice: prices[p.symbol]?.price || p.avgPrice
        }))
        setPositions(mapped)
      })
      .catch(() => setPositions([]))
      .finally(() => setLoading(false))
  }, [userId, prices])

  if (!userId) {
    return (
      <div className="trading-card p-6 h-full flex flex-col gap-6">
        <div className="flex justify-between items-center border-b border-gray-800 pb-4">
          <h2 className="text-xl font-bold">My Portfolio</h2>
        </div>
        <div className="flex-grow flex items-center justify-center text-gray-500 text-sm">
          Enter User ID to view portfolio
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="trading-card p-6 h-full flex flex-col gap-6">
        <div className="flex justify-between items-center border-b border-gray-800 pb-4">
          <h2 className="text-xl font-bold">My Portfolio</h2>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[0, 1].map(i => (
            <div key={i} className="p-4 bg-white/5 rounded-2xl border border-white/5 animate-pulse">
              <div className="h-3 bg-gray-700 rounded w-1/2 mb-2" />
              <div className="h-6 bg-gray-700 rounded w-3/4" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-14 bg-white/5 rounded-xl border border-white/5 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  const totalValue = positions.reduce((sum, p) => sum + p.quantity * p.currentPrice, 0)
  const totalCost = positions.reduce((sum, p) => sum + p.quantity * p.avgPrice, 0)
  const totalPnL = totalValue - totalCost
  const pnlPercent = totalCost > 0 ? (totalPnL / totalCost) * 100 : 0

  return (
    <div className="trading-card p-6 h-full flex flex-col gap-6">
      <div className="flex justify-between items-center border-b border-gray-800 pb-4">
        <h2 className="text-xl font-bold">My Portfolio</h2>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs text-emerald-500 font-bold uppercase tracking-wider">Online</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
          <div className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">Total Balance</div>
          <div className="text-2xl font-mono font-bold">${totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
        </div>
        <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
          <div className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">Total P&L</div>
          <div className={`text-2xl font-mono font-bold ${totalPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
            {totalPnL >= 0 ? '+' : ''}${Math.abs(totalPnL).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className={`text-xs font-bold ${totalPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
            {totalPnL >= 0 ? '▲' : '▼'} {Math.abs(pnlPercent).toFixed(2)}%
          </div>
        </div>
      </div>

      <div className="flex-grow overflow-y-auto space-y-2 max-h-[300px] pr-2">
        {positions.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">No positions found</div>
        ) : positions.map((pos) => {
          const pnl = (pos.currentPrice - pos.avgPrice) * pos.quantity
          const pnlPct = ((pos.currentPrice - pos.avgPrice) / pos.avgPrice) * 100

          return (
            <div key={pos.symbol} className="flex items-center justify-between p-3 rounded-xl border border-white/5 hover:border-white/10 hover:bg-white/[0.02] transition-all">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#2a2e39] flex items-center justify-center font-bold text-xs">
                  {pos.symbol.substring(0, 2)}
                </div>
                <div>
                  <div className="font-bold text-sm">{pos.symbol}</div>
                  <div className="text-[10px] text-gray-500 font-semibold">{pos.quantity} Shares</div>
                </div>
              </div>

              <div className="text-right">
                <div className="font-mono text-sm font-bold">${(pos.quantity * pos.currentPrice).toLocaleString()}</div>
                <div className={`text-[10px] font-bold ${pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)} ({pnlPct.toFixed(2)}%)
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <button className="w-full py-3 bg-[#2a2e39] hover:bg-[#363c4e] text-white text-sm font-bold rounded-xl transition-all">
        View Full History
      </button>
    </div>
  )
}
