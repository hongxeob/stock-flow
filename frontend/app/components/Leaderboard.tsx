'use client'
import { useEffect, useState, useCallback } from 'react'
import { RowSkeleton } from './LoadingSkeleton'

interface RankEntry { 
  rank: number; 
  userId: string; 
  profitRate: number;
}

export function Leaderboard() {
  const [ranking, setRanking] = useState<RankEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchRanking = useCallback((isInitial = false) => {
    if (isInitial) setLoading(true)
    else setRefreshing(true)

    fetch('http://localhost:8080/api/ranking')
      .then(r => r.json())
      .then(data => {
        setRanking(data.slice(0, 10))
        setLoading(false)
        setRefreshing(false)
      })
      .catch(() => {
        setLoading(false)
        setRefreshing(false)
      })
  }, [])

  useEffect(() => {
    fetchRanking(true)
    const id = setInterval(() => fetchRanking(), 30000)
    return () => clearInterval(id)
  }, [fetchRanking])

  const getRankBadgeStyle = (rank: number) => {
    switch(rank) {
      case 1: return 'bg-gradient-to-br from-[#FFD700] to-[#B8860B] text-black shadow-[0_0_15px_rgba(255,215,0,0.3)]'
      case 2: return 'bg-gradient-to-br from-[#C0C0C0] to-[#808080] text-black shadow-[0_0_15px_rgba(192,192,192,0.3)]'
      case 3: return 'bg-gradient-to-br from-[#CD7F32] to-[#8B4513] text-black shadow-[0_0_15px_rgba(205,127,50,0.3)]'
      default: return 'bg-gray-800 text-gray-400'
    }
  }

  const getTrophy = (rank: number) => {
    if (rank !== 1) return null
    return (
      <svg className="w-5 h-5 text-[#FFD700] drop-shadow-[0_0_8px_rgba(255,215,0,0.5)]" fill="currentColor" viewBox="0 0 24 24">
        <path d="M5 16L3 5H21L19 16H5Z" opacity="0.3" />
        <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
      </svg>
    )
  }

  return (
    <div className="trading-card p-6 h-full flex flex-col gap-6">
      <div className="flex justify-between items-center border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold">Top Traders</h2>
          <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mt-0.5">Global Profit Ranking</p>
        </div>
        <div className="flex items-center gap-3">
          {refreshing && (
            <div className="w-4 h-4 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
          )}
          <span className="text-[10px] bg-blue-500/10 text-blue-500 px-2 py-1 rounded font-bold uppercase tracking-wider">Live</span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map(i => <RowSkeleton key={i} />)}
        </div>
      ) : ranking.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-gray-500 gap-4">
          <div className="w-16 h-16 rounded-full bg-gray-800/50 flex items-center justify-center">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <p className="font-medium">No data yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {ranking.map((r, index) => (
            <div 
              key={r.userId} 
              className="group flex items-center justify-between p-3 rounded-xl hover:bg-white/5 transition-all animate-fade-in-up border border-transparent hover:border-white/5"
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm relative ${getRankBadgeStyle(r.rank)}`}>
                  {r.rank}
                  {r.rank === 1 && (
                    <div className="absolute -top-1 -right-1">
                      {getTrophy(1)}
                    </div>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{r.userId}</span>
                    {r.rank === 1 && <span className="text-[#FFD700] text-[10px] font-black uppercase tracking-tighter">#1</span>}
                  </div>
                  <div className="text-[10px] text-gray-500 font-bold uppercase tracking-tight">
                    {r.rank === 1 ? 'Top Trader' : 'Portfolio Growth'}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className={`font-mono font-black text-lg ${r.profitRate >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {r.profitRate >= 0 ? '+' : ''}{r.profitRate.toFixed(2)}%
                </div>
                <div className="text-[10px] text-gray-500 uppercase font-bold">Net P&L</div>
              </div>
            </div>
          ))}
        </div>
      )}
      
      <div className="mt-auto p-4 bg-blue-500/5 rounded-xl border border-blue-500/10">
        <div className="flex gap-3">
          <div className="w-1 h-auto bg-blue-500 rounded-full" />
          <p className="text-[10px] text-blue-400 font-bold leading-relaxed"> 
            Rankings are updated every 30 seconds based on realized and unrealized profit rates across all assets. 
          </p>
        </div>
      </div>
    </div>
  )
}
