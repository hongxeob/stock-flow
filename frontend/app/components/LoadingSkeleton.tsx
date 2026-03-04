'use client'
export function CardSkeleton() {
  return (
    <div className="trading-card p-5 animate-pulse">
      <div className="flex justify-between items-start mb-4">
        <div className="flex gap-3">
          <div className="w-10 h-10 rounded-xl bg-gray-800" />
          <div className="space-y-2">
            <div className="h-4 w-16 bg-gray-800 rounded" />
            <div className="h-2 w-12 bg-gray-800 rounded" />
          </div>
        </div>
      </div>
      <div className="h-8 w-24 bg-gray-800 rounded mb-4" />
      <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-800">
        <div className="h-6 bg-gray-800 rounded" />
        <div className="h-6 bg-gray-800 rounded" />
      </div>
    </div>
  )
}

export function RowSkeleton() {
  return (
    <div className="flex items-center justify-between p-3 rounded-xl border border-white/5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-gray-800" />
        <div className="space-y-1">
          <div className="h-3 w-16 bg-gray-800 rounded" />
          <div className="h-2 w-12 bg-gray-800 rounded" />
        </div>
      </div>
      <div className="text-right space-y-1">
        <div className="h-3 w-20 bg-gray-800 rounded" />
        <div className="h-2 w-14 bg-gray-800 rounded" />
      </div>
    </div>
  )
}
