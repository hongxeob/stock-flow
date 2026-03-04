'use client'
import { useEffect, useState } from 'react'

interface RankEntry { rank: number; userId: string; profitRate: number }

export function Leaderboard() {
  const [ranking, setRanking] = useState<RankEntry[]>([])

  useEffect(() => {
    const fetch_ = () => fetch('http://localhost:8080/api/ranking')
      .then(r => r.json()).then(setRanking).catch(() => {})
    fetch_()
    const id = setInterval(fetch_, 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="border rounded p-4">
      <h2 className="text-lg font-semibold mb-2">Leaderboard</h2>
      {ranking.map(r => (
        <div key={r.rank} className="flex justify-between py-1 border-b">
          <span>#{r.rank} {r.userId}</span>
          <span className={r.profitRate >= 0 ? 'text-green-500' : 'text-red-500'}>
            {r.profitRate >= 0 ? '+' : ''}{r.profitRate.toFixed(2)}%
          </span>
        </div>
      ))}
    </div>
  )
}
