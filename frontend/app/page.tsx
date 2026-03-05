'use client'
import { useState, useEffect, useRef } from 'react'
import { useWebSocket, PriceEvent } from './hooks/useWebSocket'
import { SYMBOLS } from './lib/constants'
import { OrderForm } from './components/OrderForm'
import { Leaderboard } from './components/Leaderboard'
import { PriceChart } from './components/PriceChart'
import { Portfolio } from './components/Portfolio'
import { CardSkeleton } from './components/LoadingSkeleton'
import { ToastContainer } from './components/Toast'

export default function Dashboard() {
  const prices = useWebSocket()
  const [activeTab, setActiveTab] = useState('Dashboard')
  const [activeSymbol, setActiveSymbol] = useState('AAPL')
  const [userId, setUserId] = useState('')
  const [historicalData, setHistoricalData] = useState<Record<string, PriceEvent[]>>({})
  const [sidebarOpen, setSidebarOpen] = useState(true)
  // Stable mock volumes — initialized once, never re-roll on render
  const [volumes] = useState<Record<string, number>>(() =>
    Object.fromEntries(SYMBOLS.map(s => [s, Math.random() * 5 + 1]))
  )

  const prevPricesRef = useRef<Record<string, number>>({})
  const [priceFlash, setPriceFlash] = useState<Record<string, 'up' | 'down' | null>>({})

  useEffect(() => {
    Object.entries(prices).forEach(([symbol, data]) => {
      // Only accumulate live history for the active symbol — others load from API on demand
      if (symbol === activeSymbol) {
        setHistoricalData(prev => {
          const symbolHistory = prev[symbol] || []
          return { ...prev, [symbol]: [...symbolHistory, data].slice(-100) }
        })
      }

      // Flash animation applies to all price cards
      const prevPrice = prevPricesRef.current[symbol]
      if (prevPrice !== undefined && prevPrice !== data.price) {
        const direction = data.price > prevPrice ? 'up' : 'down'
        setPriceFlash(prev => ({ ...prev, [symbol]: direction }))
        setTimeout(() => {
          setPriceFlash(prev => ({ ...prev, [symbol]: null }))
        }, 1000)
      }
      prevPricesRef.current[symbol] = data.price
    })
  }, [prices, activeSymbol])

  const renderContent = () => {
    switch (activeTab) {
      case 'Dashboard':
      case 'Trading':
        return (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
            <div className="xl:col-span-2 space-y-8">
              {/* Main Chart */}
              <PriceChart symbol={activeSymbol} events={historicalData[activeSymbol] || []} />
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Order Form */}
                <OrderForm prices={prices} onUserIdChange={setUserId} />

                {/* Portfolio Summary */}
                <Portfolio userId={userId} prices={prices} />
              </div>
            </div>
            
            <div className="xl:col-span-1">
              {/* Leaderboard */}
              <Leaderboard />
            </div>
          </div>
        )
      case 'Analytics':
        return (
          <div className="flex flex-col items-center justify-center h-[60vh] text-gray-500">
             <div className="w-20 h-20 rounded-full bg-blue-600/10 flex items-center justify-center mb-6">
               <svg className="w-10 h-10 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
             </div>
             <h3 className="text-xl font-bold text-white mb-2">Advanced Analytics</h3>
             <p className="max-w-md text-center">In-depth market analysis and predictive modeling tools are coming soon to Pro Tier accounts.</p>
          </div>
        )
      case 'Wallet':
        return (
           <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
             <Portfolio userId={userId} prices={prices} />
             <div className="trading-card p-8 flex flex-col justify-center gap-6">
                <h2 className="text-2xl font-bold">Fiat Balance</h2>
                <div className="text-5xl font-mono font-black">$240,582.00</div>
                <div className="flex gap-4">
                  <button className="flex-grow py-4 rounded-2xl bg-blue-600 font-bold hover:bg-blue-500 transition-all">Deposit</button>
                  <button className="flex-grow py-4 rounded-2xl bg-[#1e222d] font-bold border border-gray-800 hover:bg-white/5 transition-all">Withdraw</button>
                </div>
             </div>
           </div>
        )
      default:
        return (
          <div className="flex items-center justify-center h-[60vh] text-gray-500">
            Select a tab to view content
          </div>
        )
    }
  }

  return (
    <ToastContainer>
      <div className="flex h-screen overflow-hidden bg-[#0f1117] text-gray-100">
        {/* Sidebar */}
        <aside className={`${sidebarOpen ? 'w-64' : 'w-20'} border-r border-gray-800 flex flex-col transition-all duration-300 bg-[#0f1117] z-20`}>
          <div className="p-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center font-black italic shadow-lg shadow-blue-600/20">SF</div>
            {sidebarOpen && <h1 className="text-xl font-bold tracking-tight">StockFlow</h1>}
          </div>
          
          <nav className="flex-grow p-4 space-y-2">
            {['Dashboard', 'Trading', 'Analytics', 'Wallet', 'Settings'].map((item, idx) => (
              <button 
                key={item} 
                onClick={() => setActiveTab(item)}
                className={`w-full flex items-center gap-4 p-3 rounded-xl transition-all ${activeTab === item ? 'bg-blue-600/10 text-blue-500 font-bold' : 'text-gray-500 hover:bg-white/5 hover:text-white'}`}
              >
                <div className="w-5 h-5 flex items-center justify-center">
                  {idx === 0 && <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>}
                  {idx === 1 && <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>}
                  {idx === 2 && <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>}
                  {idx === 3 && <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"></path></svg>}
                  {idx === 4 && <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>}
                </div>
                {sidebarOpen && <span>{item}</span>}
              </button>
            ))}
          </nav>

          <div className="p-4 mt-auto border-t border-gray-800">
             <button 
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="w-full flex items-center justify-center p-2 rounded-lg bg-white/5 hover:bg-white/10"
            >
              <svg className={`w-5 h-5 transition-transform ${sidebarOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path></svg>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-grow flex flex-col h-screen overflow-hidden">
          {/* Header */}
          <header className="h-16 border-b border-gray-800 flex items-center justify-between px-8 bg-[#0f1117] z-10">
            <div className="flex items-center gap-6">
              <div className="relative group">
                <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                <input 
                  className="bg-[#1e222d] border-none rounded-full pl-10 pr-4 py-2 w-64 text-sm focus:ring-1 focus:ring-blue-500 focus:w-80 transition-all outline-none" 
                  placeholder="Search stocks, indices, portfolios..."
                />
              </div>
              <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-widest border-l border-gray-800 pl-6">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/50" />
                  <span className="text-emerald-500">Market Open</span>
                </div>
                <div className="text-gray-500">NYSE: 14:24:05</div>
              </div>
            </div>

            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                <span className="text-xs font-bold text-blue-500 uppercase tracking-widest">WS Connected</span>
              </div>
              <div className="flex items-center gap-3 border-l border-gray-800 pl-6">
                <div className="text-right hidden sm:block">
                  <div className="text-sm font-bold">Trading Desk #1</div>
                  <div className="text-[10px] text-gray-500 uppercase tracking-widest">Pro Tier</div>
                </div>
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 flex items-center justify-center font-bold border-2 border-[#1e222d] shadow-lg">JD</div>
              </div>
            </div>
          </header>

          {/* Dashboard Grid */}
          <main className="flex-grow overflow-y-auto p-8 space-y-8 scroll-smooth">
            {/* Price Cards Horizontal Scroll */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {SYMBOLS.map((symbol) => {
                const data = prices[symbol]
                if (!data) return <CardSkeleton key={symbol} />
                
                const isUp = data.change >= 0
                const flash = priceFlash[symbol]
                
                return (
                  <div 
                    key={symbol} 
                    onClick={() => setActiveSymbol(symbol)}
                    className={`trading-card p-5 cursor-pointer transition-all hover:scale-[1.02] hover:shadow-2xl hover:border-white/20 relative overflow-hidden group ${activeSymbol === symbol ? 'ring-2 ring-blue-600/50 border-blue-600/50' : ''} ${flash === 'up' ? 'animate-price-up' : flash === 'down' ? 'animate-price-down' : ''}`}
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${isUp ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}`}>
                          {symbol.substring(0, 2)}
                        </div>
                        <div>
                          <h3 className="font-bold">{symbol}</h3>
                          <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">{isUp ? 'Bullish' : 'Bearish'}</p>
                        </div>
                      </div>
                      <div className="h-6 w-12 flex items-end">
                         <svg viewBox="0 0 100 40" className={`w-full h-full fill-none stroke-2 ${isUp ? 'stroke-emerald-500' : 'stroke-rose-500'}`}>
                           <path d={isUp ? "M0 35 L20 30 L40 32 L60 15 L80 18 L100 5" : "M0 5 L20 15 L40 12 L60 30 L80 28 L100 35"} />
                         </svg>
                      </div>
                    </div>
                    
                    <div className="flex items-baseline gap-2 mb-1">
                      <span className="text-3xl font-mono font-black tracking-tight">${data.price.toFixed(2)}</span>
                      <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${isUp ? 'bg-emerald-500/20 text-emerald-500' : 'bg-rose-500/20 text-rose-500'}`}>
                        {isUp ? '+' : ''}{data.change.toFixed(2)}%
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-gray-800/50 text-[10px] uppercase font-bold tracking-widest text-gray-500">
                      <div>
                        <p>Volume</p>
                        <p className="text-gray-300 font-mono">{volumes[symbol]?.toFixed(1)}M</p>
                      </div>
                      <div>
                        <p>Bid/Ask</p>
                        <p className="text-gray-300 font-mono">{(data.price - 0.02).toFixed(2)} / {(data.price + 0.01).toFixed(2)}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {renderContent()}
          </main>
        </div>
      </div>
    </ToastContainer>
  )
}
