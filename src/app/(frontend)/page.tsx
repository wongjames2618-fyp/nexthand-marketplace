import config from '@payload-config'
import { getPayload } from 'payload'
import { appAuth } from '@/lib/app-auth'
import MarketplaceApp, {
  type AppUser,
  type ConversationSummary,
  type ListingCard,
  type NotificationSummary,
  type TransactionSummary,
} from './MarketplaceApp'

function relationID(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (value && typeof value === 'object' && 'id' in value) return String(value.id)
  return ''
}

function displayLocation(value: unknown) {
  const location = String(value ?? '').trim()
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

function toListingCard(
  doc: Record<string, unknown>,
  sellerProfiles: Map<string, Record<string, unknown>>,
  sellers: Map<string, Record<string, unknown>>,
): ListingCard {
  const images = Array.isArray(doc.images)
    ? doc.images.flatMap((image) => {
        if (!image || typeof image !== 'object' || !('url' in image) || !image.url) return []
        return [
          {
            id: String('id' in image ? image.id : ''),
            url: String(image.url),
            alt: String('alt' in image ? image.alt : doc.title),
            width: Number('width' in image ? image.width : 900) || 900,
            height: Number('height' in image ? image.height : 1100) || 1100,
          },
        ]
      })
    : []
  const seller = sellers.get(relationID(doc.seller))
  const suggested =
    doc.suggestedPrice && typeof doc.suggestedPrice === 'object'
      ? (doc.suggestedPrice as Record<string, unknown>)
      : undefined
  const sellerProfile = sellerProfiles.get(relationID(doc.seller))

  return {
    id: String(doc.id),
    title: String(doc.title ?? ''),
    slug: String(doc.slug ?? ''),
    description: String(doc.description ?? ''),
    category: String(doc.category ?? 'other'),
    condition: String(doc.condition ?? 'good'),
    location: displayLocation(doc.location),
    price: Number(doc.price) || 0,
    originalPrice: Number(doc.originalPrice) || 0,
    productAgeMonths: Number(doc.productAgeMonths) || 0,
    demandLevel: String(doc.demandLevel ?? 'medium'),
    status: String(doc.status ?? 'active'),
    images,
    suggestedLow: Number(suggested?.low) || 0,
    suggestedHigh: Number(suggested?.high) || 0,
    seller: {
      id: relationID(doc.seller),
      displayName: String(seller?.displayName ?? 'NextHand seller'),
      username: String(seller?.username ?? 'seller'),
      location: displayLocation(seller?.location),
      rating: Number(seller?.rating) || 0,
      reviewCount: Number(seller?.reviewCount) || 0,
      verificationStatus: String(seller?.verificationStatus ?? 'unverified'),
      university: '',
      completedTransactionCount: Number(seller?.completedTransactionCount) || 0,
      sellerName: String(sellerProfile?.sellerName ?? seller?.displayName ?? 'NextHand seller'),
      experience: String(sellerProfile?.experience ?? 'legacy'),
      yearsSelling: Number(sellerProfile?.yearsSelling) || 0,
      categories: Array.isArray(sellerProfile?.categories)
        ? sellerProfile.categories.map(String)
        : [],
      sellingStory: String(sellerProfile?.sellingStory ?? ''),
      sellerSince: String(sellerProfile?.createdAt ?? seller?.createdAt ?? ''),
    },
    createdAt: String(doc.createdAt ?? ''),
  }
}

export default async function HomePage() {
  const payload = await getPayload({ config })
  let user = await appAuth.currentUser()
  if (!user) {
    const demoUsers = await payload.find({
      collection: 'users',
      overrideAccess: true,
      depth: 0,
      limit: 1,
      where: { username: { equals: 'mayastone' } },
    })
    user = demoUsers.docs[0] ?? null
  }
  const [listingResult, publicSellerResult] = await Promise.all([
    payload.find({
      collection: 'listings',
      overrideAccess: false,
      user: user ?? undefined,
      depth: 2,
      limit: 100,
      sort: '-createdAt',
    }),
    payload.find({
      collection: 'seller-profiles',
      overrideAccess: false,
      depth: 0,
      limit: 100,
      where: { status: { equals: 'approved' } },
    }),
  ])
  const sellerIDs = [...new Set(listingResult.docs.map((listing) => relationID(listing.seller)))]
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
          location: true,
          rating: true,
          reviewCount: true,
          verificationStatus: true,
          completedTransactionCount: true,
          createdAt: true,
        },
      })
    : { docs: [] }
  const sellers = new Map(
    publicUsers.docs.map((seller) => [
      String(seller.id),
      seller as unknown as Record<string, unknown>,
    ]),
  )
  const sellerProfiles = new Map(
    publicSellerResult.docs.map((profile) => [
      relationID(profile.user),
      profile as unknown as Record<string, unknown>,
    ]),
  )
  const listings = listingResult.docs.map((doc) =>
    toListingCard(doc as unknown as Record<string, unknown>, sellerProfiles, sellers),
  )

  let favoriteIds: string[] = []
  let notifications: NotificationSummary[] = []
  let transactions: TransactionSummary[] = []
  let conversations: ConversationSummary[] = []
  let sellerApproved = false

  if (user) {
    const [
      favoriteResult,
      notificationResult,
      transactionResult,
      conversationResult,
      sellerResult,
    ] = await Promise.all([
      payload.find({
        collection: 'favorites',
        overrideAccess: false,
        user,
        depth: 0,
        limit: 100,
      }),
      payload.find({
        collection: 'notifications',
        overrideAccess: false,
        user,
        depth: 0,
        limit: 30,
        sort: '-createdAt',
      }),
      payload.find({
        collection: 'transactions',
        overrideAccess: false,
        user,
        depth: 1,
        limit: 50,
        sort: '-createdAt',
      }),
      payload.find({
        collection: 'conversations',
        overrideAccess: false,
        user,
        depth: 2,
        limit: 30,
        sort: '-lastMessageAt',
      }),
      payload.find({
        collection: 'seller-profiles',
        overrideAccess: false,
        user,
        depth: 0,
        limit: 1,
        where: {
          and: [{ user: { equals: user.id } }, { status: { equals: 'approved' } }],
        },
      }),
    ])
    sellerApproved = sellerResult.docs.length > 0

    favoriteIds = favoriteResult.docs.map((favorite) => relationID(favorite.listing))
    notifications = notificationResult.docs.map((notification) => ({
      id: String(notification.id),
      title: notification.title,
      body: notification.body,
      type: notification.type,
      read: Boolean(notification.readAt),
      createdAt: notification.createdAt,
    }))
    transactions = transactionResult.docs.map((transaction) => ({
      id: String(transaction.id),
      role: relationID(transaction.seller) === String(user.id) ? 'seller' : 'buyer',
      status: transaction.status,
      price: transaction.agreedPrice,
      fulfilment: transaction.fulfilment,
      paymentStatus: transaction.paymentStatus ?? 'paid',
      courierService: transaction.courierService ?? '',
      trackingNumber: transaction.trackingNumber ?? '',
      pickupDetails: transaction.pickupDetails ?? '',
      trackingNote: transaction.trackingNote ?? '',
      buyerConfirmedReceipt: Boolean(transaction.buyerConfirmedReceipt),
      listingTitle:
        typeof transaction.listing === 'object'
          ? transaction.listing.title
          : 'Marketplace purchase',
      createdAt: transaction.createdAt,
    }))
    conversations = conversationResult.docs.map((conversation) => {
      const participants = Array.isArray(conversation.participants)
        ? conversation.participants
            .filter((participant) => relationID(participant) !== String(user.id))
            .map((participant) =>
              typeof participant === 'object' ? participant.displayName : 'NextHand user',
            )
        : []
      return {
        id: String(conversation.id),
        participant: participants[0] ?? 'NextHand user',
        listingTitle:
          typeof conversation.listing === 'object'
            ? conversation.listing.title
            : 'Marketplace listing',
        lastMessageAt: conversation.lastMessageAt ?? conversation.updatedAt,
      }
    })
  }

  const currentUser: AppUser | null = user
    ? {
        id: String(user.id),
        displayName: user.displayName,
        username: user.username,
        location: displayLocation(user.location),
        bio: user.bio ?? '',
        verificationStatus: user.verificationStatus ?? 'unverified',
        university: user.university ?? '',
        studentVerificationRequired: user.studentVerificationRequired === true,
        rating: user.rating ?? 0,
        reviewCount: user.reviewCount ?? 0,
        completedTransactionCount: user.completedTransactionCount ?? 0,
        paymentMethods: user.paymentMethods ?? ['card', 'cash'],
      }
    : null

  return (
    <MarketplaceApp
      conversations={conversations}
      currentUser={currentUser}
      favoriteIds={favoriteIds}
      listings={listings}
      notifications={notifications}
      sellerApproved={sellerApproved}
      transactions={transactions}
    />
  )
}
