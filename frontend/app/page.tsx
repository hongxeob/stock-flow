'use client'
import { useWebSocket } from './hooks/useWebSocket'
import { OrderForm } from './components/OrderForm'
import { Leaderboard } from './components/Leaderboard'

export default function Dashboard() {
  const prices = useWebSocket()

  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold mb-6">StockFlow Dashboard</h1>
      <div className="grid grid-cols-2 gap-4 mb-6">
        {Object.entries(prices).map(([symbol, data]) => (
          <div key={symbol} className="border rounded p-4">
            <h2 className="text-xl font-semibold">{symbol}</h2>
            <p className="text-3xl">${data.price.toFixed(2)}</p>
            <p className={data.change >= 0 ? 'text-green-500' : 'text-red-500'}>
              {data.change >= 0 ? '+' : ''}{data.change.toFixed(2)}%
            </p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <OrderForm />
        <Leaderboard />
      </div>
    </main>
  )
}
