'use client'
import { useState, useMemo } from 'react'
import { API_BASE_URL, SYMBOLS } from '../lib/constants'

interface OrderFormProps {
  prices?: Record<string, { price: number }>
  onUserIdChange?: (id: string) => void
}

export function OrderForm({ prices = {}, onUserIdChange }: OrderFormProps) {
  const [userId, setUserId] = useState('')
  const [symbol, setSymbol] = useState('AAPL')
  const [quantity, setQuantity] = useState(1)
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>('BUY')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)

  const currentPrice = useMemo(() => prices[symbol]?.price || 0, [prices, symbol])
  const estimation = useMemo(() => currentPrice * quantity, [currentPrice, quantity])

  const submit = async () => {
    if (!userId) {
      setStatus('User ID is required')
      return
    }
    
    setLoading(true)
    setStatus('')
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, symbol, quantity, orderType })
      })
      const data = await res.json()
      setStatus(`Order #${data.id.substring(0, 8)} successfully placed!`)
    } catch (e) {
      setStatus('Failed to place order. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="trading-card p-6 h-full flex flex-col gap-6">
      <h2 className="text-xl font-bold border-b border-gray-800 pb-4">Place Order</h2>
      
      <div className="grid grid-cols-2 gap-2 p-1 bg-[#1e222d] rounded-xl">
        <button 
          onClick={() => setOrderType('BUY')}
          className={`py-2 rounded-lg font-bold transition-all ${orderType === 'BUY' ? 'bg-emerald-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'}`}
        >
          BUY
        </button>
        <button 
          onClick={() => setOrderType('SELL')}
          className={`py-2 rounded-lg font-bold transition-all ${orderType === 'SELL' ? 'bg-rose-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'}`}
        >
          SELL
        </button>
      </div>

      <div className="flex flex-col gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">User ID</label>
          <input 
            className="input-dark w-full" 
            placeholder="e.g. USER_123" 
            value={userId} 
            onChange={e => { setUserId(e.target.value); onUserIdChange?.(e.target.value) }}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Asset</label>
            <select 
              className="input-dark w-full appearance-none" 
              value={symbol} 
              onChange={e => setSymbol(e.target.value)}
            >
              {SYMBOLS.map(s => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Quantity</label>
            <input 
              className="input-dark w-full" 
              type="number" 
              min="1"
              value={quantity} 
              onChange={e => setQuantity(Math.max(1, +e.target.value))} 
            />
          </div>
        </div>
      </div>

      <div className="bg-[#1e222d] p-4 rounded-xl space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Market Price</span>
          <span className="font-mono font-bold">${currentPrice.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Est. Total</span>
          <span className="font-mono font-bold text-blue-400">${estimation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        </div>
      </div>

      <button 
        className={`w-full py-3 rounded-xl font-bold transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:scale-100 ${
          orderType === 'BUY' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
        }`}
        onClick={submit}
        disabled={loading}
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2">
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <span>Processing...</span>
          </div>
        ) : (
          <span>Place {orderType} Order</span>
        )}
      </button>

      {status && (
        <div className={`p-3 rounded-lg text-sm flex items-start gap-2 ${status.includes('success') ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
          <div className="mt-0.5">
            {status.includes('success') ? (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
            ) : (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd"></path></svg>
            )}
          </div>
          <span>{status}</span>
        </div>
      )}
    </div>
  )
}
