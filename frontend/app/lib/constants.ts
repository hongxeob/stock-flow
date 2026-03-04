export const API_BASE_URL = 'http://localhost:8080'

export const SYMBOLS = ['AAPL', 'TSLA', 'GOOGL', 'MSFT'] as const
export type StockSymbol = typeof SYMBOLS[number]
