import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: '3D Campus Market | NextHand',
  description:
    'Explore the NextHand 3D campus market street, interactive product previews, and AI listing prototype.',
}

export default function CampusMarketPage() {
  return (
    <main className="relative h-svh overflow-hidden bg-[#18392f]">
      <Link
        className="absolute left-3 top-3 z-50 rounded-xl border border-white/20 bg-[#18392f]/90 px-4 py-2.5 text-xs font-bold text-white shadow-xl backdrop-blur-md transition hover:bg-[#275345]"
        href="/"
      >
        ← Back to marketplace
      </Link>
      <iframe
        className="h-full w-full border-0"
        src="/nexthand-3d-campus-market.html"
        title="NextHand 3D campus market street"
        allow="autoplay; clipboard-write"
      />
    </main>
  )
}
