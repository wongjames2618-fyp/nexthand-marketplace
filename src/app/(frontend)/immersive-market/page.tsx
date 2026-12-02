import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Market World | NextHand Malaysia',
  description:
    'Explore NextHand Market World across Malaysia with interactive product previews and live marketplace listings.',
}

export default function ImmersiveMarketPage() {
  return (
    <main className="relative h-svh overflow-hidden bg-[#18392f]">
      <Link
        className="absolute left-3 top-20 z-50 rounded-xl border border-white/20 bg-[#18392f]/90 px-4 py-2.5 text-xs font-bold text-white shadow-xl backdrop-blur-md transition hover:bg-[#275345]"
        href="/"
      >
        ← Back to marketplace
      </Link>
      <iframe
        className="h-full w-full border-0"
        src="/nexthand-market-world.html"
        title="NextHand Market World Malaysia"
        allow="autoplay; clipboard-write"
      />
    </main>
  )
}
