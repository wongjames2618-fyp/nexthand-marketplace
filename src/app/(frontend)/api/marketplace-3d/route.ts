import config from '@payload-config'
import { getPayload } from 'payload'
import { appAuth } from '@/lib/app-auth'

export const dynamic = 'force-dynamic'

function relationID(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (value && typeof value === 'object' && 'id' in value) return String(value.id)
  return ''
}

function plainText(value: unknown, maxLength = 300) {
  return String(value ?? '')
    .replace(/[<>&"']/g, '')
    .trim()
    .slice(0, maxLength)
}

function displayLocation(value: unknown) {
  const location = plainText(value, 100)
  const legacyCityMap: Array<[string, string]> = [
    ['astoria', 'Ipoh, Perak'],
    ['brooklyn', 'Kuala Lumpur'],
    ['bushwick', 'Subang Jaya, Selangor'],
    ['hoboken', 'Melaka City, Melaka'],
    ['jersey city', 'Johor Bahru, Johor'],
    ['manhattan', 'Petaling Jaya, Selangor'],
    ['park slope', 'Putrajaya'],
    ['queens', 'Shah Alam, Selangor'],
    ['soho', 'George Town, Penang'],
    ['williamsburg', 'Kota Kinabalu, Sabah'],
    ['san francisco', 'Kuala Lumpur'],
    ['oakland', 'Petaling Jaya, Selangor'],
    ['berkeley', 'George Town, Penang'],
    ['sacramento', 'Johor Bahru, Johor'],
  ]
  return (
    legacyCityMap.find(([legacyCity]) => location.toLowerCase().includes(legacyCity))?.[1] ??
    location
  )
}

function modelType(category: string, title: string) {
  const value = `${category} ${title}`.toLowerCase()
  if (/book|textbook/.test(value)) return 'textbook_stack'
  if (/camera/.test(value)) return 'camera'
  if (/keyboard/.test(value)) return 'mech_keyboard'
  if (/headphone|headset/.test(value)) return 'headphones'
  if (/chair/.test(value)) return 'study_chair'
  if (/lamp|light/.test(value)) return 'desk_lamp'
  if (/coffee/.test(value)) return 'coffee_maker'
  if (/bag|backpack/.test(value)) return 'backpack'
  if (/monitor|screen/.test(value)) return 'monitor'
  return category === 'tech' ? 'monitor' : 'storage_box'
}

export async function GET() {
  const payload = await getPayload({ config })
  const user = await appAuth.currentUser()
  const result = await payload.find({
    collection: 'listings',
    overrideAccess: false,
    user: user ?? undefined,
    depth: 2,
    limit: 100,
    sort: '-createdAt',
    where: { status: { equals: 'active' } },
  })
  const sellerIDs = [...new Set(result.docs.map((listing) => relationID(listing.seller)))]
  const publicUsers = sellerIDs.length
    ? await payload.find({
        collection: 'users',
        overrideAccess: true,
        depth: 0,
        limit: 100,
        where: { id: { in: sellerIDs } },
        select: {
          displayName: true,
          username: true,
          rating: true,
          reviewCount: true,
          verificationStatus: true,
        },
      })
    : { docs: [] }
  const sellers = new Map(publicUsers.docs.map((seller) => [String(seller.id), seller]))

  const listings = result.docs.map((listing) => {
    const seller = sellers.get(relationID(listing.seller))
    const image = Array.isArray(listing.images)
      ? listing.images.find((entry) => entry && typeof entry === 'object' && entry.url)
      : undefined
    const suggestedLow = listing.suggestedPrice?.low ?? Math.round(listing.price * 0.85)
    const suggestedHigh = listing.suggestedPrice?.high ?? Math.round(listing.price * 1.1)

    return {
      id: plainText(listing.id, 100),
      title: plainText(listing.title, 100),
      category: plainText(listing.category, 40),
      condition: plainText(listing.condition, 40),
      price: listing.price,
      range: `RM ${suggestedLow} – RM ${suggestedHigh}`,
      description: plainText(listing.description, 1000),
      location: displayLocation(listing.location),
      ageMonths: listing.productAgeMonths ?? null,
      photoUrl: image && typeof image === 'object' ? image.url : null,
      modelType: modelType(listing.category, listing.title),
      isOwner: Boolean(user && relationID(listing.seller) === String(user.id)),
      seller: {
        id: relationID(listing.seller),
        name: plainText(seller?.displayName || 'NextHand seller', 60),
        handle: `@${plainText(seller?.username || 'seller', 30)}`,
        rating: Number(seller?.rating) || 0,
        reviews: Number(seller?.reviewCount) || 0,
        verified: seller?.verificationStatus === 'verified',
      },
    }
  })

  return Response.json(
    { listings, signedIn: Boolean(user) },
    { headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
  )
}
