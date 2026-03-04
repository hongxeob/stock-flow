import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'StockFlow',
  description: 'Real-time mock trading platform',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
