'use client'
import { useState } from 'react'

export function OrderForm() {
  const [userId, setUserId] = useState('')
  const [symbol, setSymbol] = useState('AAPL')
  const [quantity, setQuantity] = useState(1)
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>('BUY')
  const [status, setStatus] = useState('')

  const submit = async () => {
    const res = await fetch('http://localhost:8080/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, symbol, quantity, orderType })
    })
    const data = await res.json()
    setStatus(`Order placed: ${data.id}`)
  }

  return (
    <div className="border rounded p-4">
      <h2 className="text-lg font-semibold mb-2">Place Order</h2>
      <input className="border p-1 mr-2" placeholder="User ID" value={userId} onChange={e => setUserId(e.target.value)} />
      <select className="border p-1 mr-2" value={symbol} onChange={e => setSymbol(e.target.value)}>
        {['AAPL','TSLA','GOOGL','MSFT'].map(s => <option key={s}>{s}</option>)}
      </select>
      <input className="border p-1 mr-2 w-16" type="number" value={quantity} onChange={e => setQuantity(+e.target.value)} />
      <select className="border p-1 mr-2" value={orderType} onChange={e => setOrderType(e.target.value as 'BUY' | 'SELL')}>
        <option>BUY</option><option>SELL</option>
      </select>
      <button className="bg-blue-500 text-white px-3 py-1 rounded" onClick={submit}>Submit</button>
      {status && <p className="mt-2 text-sm text-gray-600">{status}</p>}
    </div>
  )
}
