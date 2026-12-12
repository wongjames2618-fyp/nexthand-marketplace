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

function modelType(category: string, title: string, description = '') {
  const titleLow = title.toLowerCase()
  const value = `${category} ${title} ${description}`.toLowerCase()
  if (/high[\s-]?top/.test(titleLow)) return 'hightop_sneakers'
  if (/court/.test(titleLow) && /sneaker|shoe|trainer/.test(value)) return 'court_sneakers'
  if (/suede/.test(titleLow) && /sneaker|shoe|trainer|walking/.test(value)) return 'suede_sneakers'
  if (/sneaker|trainer|walking shoe|footwear|shoe/.test(titleLow)) return 'suede_sneakers'
  if (/denim|jacket|coat|outerwear|cardigan|hoodie/.test(titleLow)) return 'denim_jacket'
  if (/shirt|sweater|tee|apparel/.test(titleLow)) return 'apparel'
  if (/vase/.test(titleLow) && /trio|three/.test(value)) return 'vase_trio'
  if (/vase/.test(titleLow)) return 'vase_pair'
  if (/pottery|centerpiece|ceramic|bowl|stoneware/.test(titleLow)) return 'pottery_centerpiece'
  if (/pendant/.test(titleLow)) return 'pendant_lamp'
  if (/lamp|light/.test(titleLow)) return 'desk_lamp'
  if (/dining chair|chair pair/.test(titleLow)) return 'dining_chairs'
  if (/rust|accent/.test(titleLow) && /chair/.test(titleLow)) return 'accent_chair'
  if (/lounge|reading nook|plaid|mid-century|wood/.test(titleLow) && /chair/.test(titleLow)) return 'lounge_chair'
  if (/chair|stool/.test(titleLow)) return 'study_chair'
  if (/folding|bellows/.test(titleLow)) return 'folding_camera'
  if (/rangefinder/.test(titleLow)) return 'rangefinder_camera'
  if (/analog|photography kit|camera shelf|camera set/.test(titleLow)) return 'analog_photo_kit'
  if (/camera/.test(titleLow)) return 'camera'
  if (/novel|dragon raja|manga|comic|fiction/.test(titleLow)) return 'novel_book'
  if (/book|textbook/.test(value)) return 'textbook_stack'
  if (/guitar|ukulele/.test(value)) return 'acoustic_guitar'
  if (/keyboard/.test(value)) return 'mech_keyboard'
  if (/mouse/.test(value)) return 'gaming_mouse'
  if (/headphone|headset/.test(value)) return 'headphones'
  if (/speaker|marshall|jbl/.test(value)) return 'speaker'
  if (/tablet|ipad|wacom|stylus/.test(value)) return 'tablet_stylus'
  if (/phone|iphone/.test(value)) return 'smartphone'
  if (/coffee|espresso|nespresso/.test(value)) return 'coffee_maker'
  if (/kettle/.test(value)) return 'electric_kettle'
  if (/rice cooker/.test(value)) return 'rice_cooker'
  if (/fridge/.test(value)) return 'mini_fridge'
  if (/fan/.test(value)) return 'desk_fan'
  if (/bag|backpack/.test(value)) return 'backpack'
  if (/monitor|screen/.test(value)) return 'monitor'
  if (category === 'fashion') return 'denim_jacket'
  if (category === 'books') return 'novel_book'
  if (category === 'home') return 'vase_pair'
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
    const images = Array.isArray(listing.images)
      ? listing.images.flatMap((entry) =>
          entry && typeof entry === 'object' && entry.url
            ? [
                {
                  url: entry.url,
                  alt: plainText(entry.alt || listing.title, 180),
                  width: Number(entry.width) || 1200,
                  height: Number(entry.height) || 1200,
                },
              ]
            : [],
        )
      : []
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
      photoUrl: images[0]?.url ?? null,
      images,
      modelType: modelType(listing.category, listing.title, listing.description ?? ''),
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
