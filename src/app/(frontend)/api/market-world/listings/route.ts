import config from '@payload-config'
import { getPayload } from 'payload'
import { appAuth } from '@/lib/app-auth'

export const dynamic = 'force-dynamic'

const categoryMap: Array<
  [RegExp, 'fashion' | 'home' | 'tech' | 'sports' | 'books' | 'collectibles' | 'kids' | 'other']
> = [
  [/fashion|apparel|clothing|shoe|bag/, 'fashion'],
  [/home|appliance|furniture|lighting|storage|kitchen/, 'home'],
  [/electronic|computer|monitor|phone|audio|photo|camera|peripheral|design/, 'tech'],
  [/sport|fitness/, 'sports'],
  [/book|textbook|stationery/, 'books'],
  [/collectible|vintage/, 'collectibles'],
  [/kid|child|baby/, 'kids'],
]

function text(data: FormData, key: string, maxLength: number) {
  const value = data.get(key)
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function listingCategory(value: string) {
  const normalized = value.toLowerCase()
  return categoryMap.find(([pattern]) => pattern.test(normalized))?.[1] ?? 'other'
}

function listingCondition(value: string): 'new' | 'like-new' | 'good' | 'fair' {
  const normalized = value.toLowerCase()
  if (normalized.includes('like new')) return 'like-new'
  if (normalized === 'new') return 'new'
  if (normalized.includes('fair')) return 'fair'
  return 'good'
}

async function sellerStatus() {
  const user = await appAuth.currentUser()
  if (!user) return { user: null, approved: false }
  if (user.studentVerificationRequired && user.verificationStatus !== 'verified') {
    return { user, approved: false }
  }

  const payload = await getPayload({ config })
  const profiles = await payload.find({
    collection: 'seller-profiles',
    overrideAccess: false,
    user,
    depth: 0,
    limit: 1,
    where: {
      and: [{ user: { equals: user.id } }, { status: { equals: 'approved' } }],
    },
  })
  return { user, approved: profiles.docs.length > 0 }
}

export async function GET() {
  const { user, approved } = await sellerStatus()
  return Response.json(
    { signedIn: Boolean(user), sellerApproved: approved },
    { headers: { 'Cache-Control': 'private, no-store, max-age=0' } },
  )
}

export async function POST(request: Request) {
  const { user, approved } = await sellerStatus()
  if (!user) {
    return Response.json({ error: 'Sign in before publishing a listing.' }, { status: 401 })
  }
  if (!approved) {
    return Response.json(
      { error: 'Complete seller identity registration before publishing.' },
      { status: 403 },
    )
  }

  let data: FormData
  try {
    data = await request.formData()
  } catch {
    return Response.json({ error: 'Add the listing details and a product image.' }, { status: 400 })
  }
  const title = text(data, 'title', 100)
  const description = text(data, 'description', 2000)
  const location = text(data, 'location', 100)
  const brand = text(data, 'brand', 80)
  const category = listingCategory(text(data, 'category', 80))
  const condition = listingCondition(text(data, 'condition', 30))
  const demand = text(data, 'demandLevel', 20).toLowerCase()
  const price = Number(data.get('price'))
  const originalPrice = Number(data.get('originalPrice')) || undefined
  const productAgeMonths = Number(data.get('productAgeMonths')) || undefined
  const images = [...data.getAll('images'), data.get('image')]
    .filter((entry): entry is File => entry instanceof File && entry.size > 0)
    .slice(0, 3)

  if (title.length < 3 || description.length < 20 || !location) {
    return Response.json(
      { error: 'Add a title, location, and description of at least 20 characters.' },
      { status: 400 },
    )
  }
  if (!Number.isFinite(price) || price < 1 || price > 1_000_000) {
    return Response.json({ error: 'Enter a valid selling price.' }, { status: 400 })
  }
  if (!images.length || images.some((image) => !image.type.startsWith('image/'))) {
    return Response.json(
      { error: 'Add at least one product image before publishing.' },
      { status: 400 },
    )
  }
  if (images.some((image) => image.size > 8 * 1024 * 1024)) {
    return Response.json(
      { error: 'Each prepared product image must be under 8 MB.' },
      { status: 400 },
    )
  }

  try {
    const payload = await getPayload({ config })
    const mediaIDs: string[] = []
    for (const [index, image] of images.entries()) {
      const media = await payload.create({
        collection: 'media',
        draft: false,
        overrideAccess: false,
        user,
        data: { alt: `${title} listing photo ${index + 1}` },
        file: {
          data: Buffer.from(await image.arrayBuffer()),
          mimetype: image.type,
          name: image.name || `market-world-listing-${index + 1}.jpg`,
          size: image.size,
        },
      })
      mediaIDs.push(String(media.id))
    }
    const listing = await payload.create({
      collection: 'listings',
      draft: false,
      overrideAccess: false,
      user,
      data: {
        title,
        slug: `${title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')}-${Date.now().toString(36)}`,
        seller: user.id,
        description,
        images: mediaIDs,
        category,
        condition,
        brand: brand || undefined,
        originalPrice,
        productAgeMonths,
        demandLevel: ['low', 'medium', 'high'].includes(demand)
          ? (demand as 'low' | 'medium' | 'high')
          : 'medium',
        aiAssisted: true,
        price,
        location,
        deliveryOptions: ['meetup'],
        status: 'active',
      },
    })

    return Response.json({ ok: true, id: String(listing.id), title: listing.title })
  } catch {
    return Response.json(
      { error: 'The listing could not be published. Review the details and try again.' },
      { status: 500 },
    )
  }
}
