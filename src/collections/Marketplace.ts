import type {
  Access,
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
  FieldAccess,
  Where,
} from 'payload'
import { appUserOnly, isAppUser, ownDocument, participantDocument } from '@/access/appUsers'

const ownerFieldAccess: FieldAccess = ({ req }) => req.user?.collection === 'admins'

const setOwner =
  (field: string): CollectionBeforeChangeHook =>
  ({ data, operation, req }) => {
    if (operation === 'create' && isAppUser(req.user)) data[field] = req.user!.id
    return data
  }

const relatedToUser =
  (fields: string[]): Access =>
  ({ req }) => {
    if (!isAppUser(req.user)) return false
    return { or: fields.map((field) => ({ [field]: { equals: req.user!.id } })) }
  }

function relationID(value: unknown) {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (value && typeof value === 'object' && 'id' in value) return String(value.id)
  return ''
}

const conditionOptions = [
  { label: 'New with tags', value: 'new' },
  { label: 'Like new', value: 'like-new' },
  { label: 'Good', value: 'good' },
  { label: 'Fair', value: 'fair' },
]

const categoryOptions = [
  'fashion',
  'home',
  'tech',
  'sports',
  'books',
  'collectibles',
  'kids',
  'other',
]

const ownDocumentOrAdmin =
  (field: string): Access =>
  ({ req }) => {
    if (req.user?.collection === 'admins') return true
    if (!isAppUser(req.user)) return false
    return { [field]: { equals: req.user!.id } }
  }

const readVisibleListings: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  const visible: Where[] = [{ status: { in: ['active', 'reserved', 'sold'] } }]
  if (isAppUser(req.user)) visible.push({ seller: { equals: req.user!.id } })
  return { or: visible }
}

const syncListingSaleStatus: CollectionAfterChangeHook = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  const listingID = relationID(doc.listing)
  if (!listingID) return doc

  let status: 'active' | 'reserved' | 'sold' | undefined
  if (operation === 'create') status = 'reserved'
  if (operation === 'update' && doc.status === 'completed' && previousDoc?.status !== 'completed') {
    status = 'sold'
  }
  if (operation === 'update' && doc.status === 'cancelled' && previousDoc?.status !== 'cancelled') {
    status = 'active'
  }
  if (!status) return doc

  await req.payload.update({
    collection: 'listings',
    id: listingID,
    overrideAccess: true,
    req,
    data: { status },
  })
  return doc
}

const syncCompletedTransactionCounts: CollectionAfterChangeHook = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  if (
    operation !== 'update' ||
    (doc.status === 'completed') === (previousDoc?.status === 'completed')
  ) {
    return doc
  }

  const userIDs = [...new Set([relationID(doc.buyer), relationID(doc.seller)].filter(Boolean))]
  await Promise.all(
    userIDs.map(async (userID) => {
      const { totalDocs } = await req.payload.count({
        collection: 'transactions',
        overrideAccess: true,
        req,
        where: {
          and: [
            { status: { equals: 'completed' } },
            {
              or: [{ buyer: { equals: userID } }, { seller: { equals: userID } }],
            },
          ],
        },
      })
      await req.payload.update({
        collection: 'users',
        id: userID,
        overrideAccess: true,
        req,
        data: { completedTransactionCount: totalDocs },
      })
    }),
  )
  return doc
}

const approvedSeller: Access = async ({ req }) => {
  if (!isAppUser(req.user)) return false
  const profile = await req.payload.find({
    collection: 'seller-profiles',
    overrideAccess: true,
    depth: 0,
    limit: 1,
    where: {
      and: [{ user: { equals: req.user!.id } }, { status: { equals: 'approved' } }],
    },
    req,
  })
  return profile.docs.length > 0
}

const readPublicSellerProfile: Access = ({ req }) => {
  if (req.user?.collection === 'admins') return true
  if (isAppUser(req.user)) {
    const visible: Where[] = [
      { status: { equals: 'approved' } },
      { user: { equals: req.user!.id } },
    ]
    return { or: visible } as Where
  }
  return { status: { equals: 'approved' } } as Where
}

export const SellerProfiles: CollectionConfig = {
  slug: 'seller-profiles',
  admin: {
    group: 'Marketplace',
    useAsTitle: 'sellerName',
    defaultColumns: ['sellerName', 'user', 'experience', 'status', 'createdAt'],
  },
  access: {
    create: appUserOnly,
    read: readPublicSellerProfile,
    update: ownDocument('user'),
    delete: ownDocument('user'),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'create' && isAppUser(req.user)) {
          data.user = req.user!.id
          data.status = 'approved'
          data.reviewNote = 'Prototype review completed automatically.'
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'sellerName', type: 'text', required: true, maxLength: 80 },
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      unique: true,
      index: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    {
      name: 'experience',
      type: 'select',
      required: true,
      options: [
        { label: 'First-time seller', value: 'first-time' },
        { label: 'Occasional seller', value: 'occasional' },
        { label: 'Experienced seller', value: 'experienced' },
        { label: 'Small business', value: 'business' },
      ],
    },
    { name: 'yearsSelling', type: 'number', min: 0, max: 80 },
    {
      name: 'categories',
      type: 'select',
      hasMany: true,
      required: true,
      options: categoryOptions,
    },
    {
      name: 'sellingStory',
      type: 'textarea',
      required: true,
      maxLength: 1200,
      label: 'Selling experience and motivation',
    },
    {
      name: 'proofDescription',
      type: 'textarea',
      required: true,
      maxLength: 600,
      label: 'Proof of previous selling or item ownership',
      access: {
        read: ({ req, doc }) =>
          req.user?.collection === 'admins' ||
          (isAppUser(req.user) && relationID(doc?.user) === String(req.user!.id)),
      },
    },
    {
      name: 'proofImage',
      type: 'upload',
      relationTo: 'media',
      access: {
        read: ({ req, doc }) =>
          req.user?.collection === 'admins' ||
          (isAppUser(req.user) && relationID(doc?.user) === String(req.user!.id)),
      },
    },
    {
      name: 'policiesAccepted',
      type: 'checkbox',
      required: true,
      access: {
        read: ({ req, doc }) =>
          req.user?.collection === 'admins' ||
          (isAppUser(req.user) && relationID(doc?.user) === String(req.user!.id)),
      },
    },
    {
      name: 'status',
      type: 'select',
      options: ['pending', 'approved', 'rejected'],
      defaultValue: 'pending',
      required: true,
      access: { create: () => false, update: () => false },
    },
    {
      name: 'reviewNote',
      type: 'text',
      access: {
        create: () => false,
        read: ({ req, doc }) =>
          req.user?.collection === 'admins' ||
          (isAppUser(req.user) && relationID(doc?.user) === String(req.user!.id)),
        update: () => false,
      },
    },
  ],
  timestamps: true,
}

export const Listings: CollectionConfig = {
  slug: 'listings',
  admin: {
    group: 'Marketplace',
    useAsTitle: 'title',
    defaultColumns: ['title', 'seller', 'price', 'condition', 'status', 'createdAt'],
  },
  access: {
    create: approvedSeller,
    read: readVisibleListings,
    update: ownDocumentOrAdmin('seller'),
    delete: ownDocumentOrAdmin('seller'),
  },
  hooks: {
    beforeChange: [
      setOwner('seller'),
      ({ context, data }) => {
        const aiSuggestedPrice =
          context.aiSuggestedPrice &&
          typeof context.aiSuggestedPrice === 'object' &&
          'low' in context.aiSuggestedPrice &&
          'high' in context.aiSuggestedPrice
            ? {
                low: Number(context.aiSuggestedPrice.low),
                high: Number(context.aiSuggestedPrice.high),
              }
            : null
        if (
          data.aiAssisted &&
          aiSuggestedPrice &&
          Number.isFinite(aiSuggestedPrice.low) &&
          Number.isFinite(aiSuggestedPrice.high) &&
          aiSuggestedPrice.low >= 1 &&
          aiSuggestedPrice.high >= aiSuggestedPrice.low &&
          aiSuggestedPrice.high <= 1_000_000
        ) {
          data.suggestedPrice = {
            low: Math.round(aiSuggestedPrice.low),
            high: Math.round(aiSuggestedPrice.high),
          }
          return data
        }
        const categoryBase: Record<string, number> = {
          fashion: 55,
          home: 90,
          tech: 140,
          sports: 75,
          books: 18,
          collectibles: 110,
          kids: 35,
          other: 45,
        }
        const conditionFactor: Record<string, number> = {
          new: 1.25,
          'like-new': 1,
          good: 0.78,
          fair: 0.52,
        }
        const demandFactor: Record<string, number> = {
          low: 0.82,
          medium: 1,
          high: 1.18,
        }
        const marketMidpoint =
          (categoryBase[String(data.category)] ?? 45) *
          (conditionFactor[String(data.condition)] ?? 0.78) *
          (demandFactor[String(data.demandLevel)] ?? 1)
        const ageMonths = Number(data.productAgeMonths) || 0
        const ageFactor = Math.max(0.35, 1 - ageMonths * 0.012)
        const originalPrice = Number(data.originalPrice) || 0
        const originalPriceEstimate =
          originalPrice > 0
            ? originalPrice * (conditionFactor[String(data.condition)] ?? 0.78) * ageFactor
            : 0
        const midpoint = originalPriceEstimate
          ? marketMidpoint * 0.45 + originalPriceEstimate * 0.55
          : marketMidpoint
        data.suggestedPrice = {
          low: Math.max(5, Math.round(midpoint * 0.82)),
          high: Math.round(midpoint * 1.18),
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true, index: true, maxLength: 100 },
    { name: 'slug', type: 'slug', useAsSlug: 'title' },
    {
      name: 'seller',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
      admin: { position: 'sidebar' },
    },
    { name: 'description', type: 'textarea', required: true, maxLength: 2000 },
    {
      name: 'images',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      required: true,
      minRows: 1,
      maxRows: 8,
    },
    {
      name: 'category',
      type: 'select',
      options: categoryOptions,
      required: true,
      index: true,
      admin: { position: 'sidebar' },
    },
    {
      name: 'condition',
      type: 'select',
      options: conditionOptions,
      required: true,
      index: true,
      admin: { position: 'sidebar' },
    },
    { name: 'brand', type: 'text', maxLength: 80 },
    { name: 'size', type: 'text', maxLength: 40 },
    { name: 'originalPrice', type: 'number', min: 0, max: 1000000 },
    { name: 'productAgeMonths', type: 'number', min: 0, max: 1200 },
    {
      name: 'demandLevel',
      type: 'select',
      options: ['low', 'medium', 'high'],
      defaultValue: 'medium',
      index: true,
    },
    {
      name: 'aiAssisted',
      type: 'checkbox',
      defaultValue: false,
    },
    { name: 'price', type: 'number', required: true, min: 1, max: 1000000, index: true },
    {
      name: 'suggestedPrice',
      type: 'group',
      access: { update: () => false },
      fields: [
        { name: 'low', type: 'number', min: 0, access: { update: () => false } },
        { name: 'high', type: 'number', min: 0, access: { update: () => false } },
      ],
    },
    { name: 'location', type: 'text', required: true, index: true, maxLength: 100 },
    {
      name: 'deliveryOptions',
      type: 'select',
      hasMany: true,
      required: true,
      options: [
        { label: 'Meet-up', value: 'meetup' },
        { label: 'Delivery', value: 'delivery' },
        { label: 'Shipping', value: 'shipping' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      options: ['active', 'paused', 'reserved', 'sold'],
      defaultValue: 'active',
      required: true,
      index: true,
      admin: { position: 'sidebar' },
    },
  ],
  defaultSort: '-createdAt',
  timestamps: true,
}

export const Favorites: CollectionConfig = {
  slug: 'favorites',
  admin: { group: 'Marketplace' },
  access: {
    create: appUserOnly,
    read: ownDocument('user'),
    update: () => false,
    delete: ownDocument('user'),
  },
  hooks: {
    beforeChange: [setOwner('user')],
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (!data || operation !== 'create' || !isAppUser(req.user)) return data
        data.user = req.user!.id
        const existing = await req.payload.find({
          collection: 'favorites',
          overrideAccess: true,
          depth: 0,
          limit: 1,
          where: {
            and: [
              { user: { equals: req.user!.id } },
              { listing: { equals: relationID(data.listing) } },
            ],
          },
          req,
        })
        if (existing.docs.length) throw new Error('This listing is already saved.')
        return data
      },
    ],
  },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    { name: 'listing', type: 'relationship', relationTo: 'listings', required: true, index: true },
  ],
  timestamps: true,
}

export const Conversations: CollectionConfig = {
  slug: 'conversations',
  admin: { group: 'Communication' },
  access: {
    create: appUserOnly,
    read: participantDocument(),
    update: participantDocument(),
    delete: participantDocument(),
  },
  hooks: {
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (!data || operation !== 'create' || !isAppUser(req.user)) return data
        const listing = await req.payload.findByID({
          collection: 'listings',
          id: relationID(data.listing),
          overrideAccess: true,
          depth: 0,
          req,
        })
        const seller = relationID(listing.seller)
        if (!seller || seller === String(req.user!.id)) {
          throw new Error('A seller cannot open a buyer conversation with themselves.')
        }
        data.participants = [req.user!.id, seller]
        return data
      },
    ],
  },
  fields: [
    {
      name: 'participants',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      required: true,
      minRows: 2,
      maxRows: 2,
      index: true,
    },
    {
      name: 'listing',
      type: 'relationship',
      relationTo: 'listings',
      required: true,
      access: { update: () => false },
    },
    { name: 'lastMessageAt', type: 'date', index: true },
  ],
  timestamps: true,
}

export const Messages: CollectionConfig = {
  slug: 'messages',
  admin: { group: 'Communication', useAsTitle: 'text' },
  access: {
    create: appUserOnly,
    read: ({ req }) => {
      if (!isAppUser(req.user)) return false
      return { 'conversation.participants': { contains: req.user!.id } }
    },
    update: ownDocument('sender'),
    delete: ownDocument('sender'),
  },
  hooks: {
    beforeChange: [setOwner('sender')],
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (!data || operation !== 'create' || !isAppUser(req.user)) return data
        const conversation = await req.payload.findByID({
          collection: 'conversations',
          id: relationID(data.conversation),
          overrideAccess: true,
          depth: 0,
          req,
        })
        const participants = (conversation.participants ?? []).map(relationID)
        if (!participants.includes(String(req.user!.id))) {
          throw new Error('Only conversation participants can send messages.')
        }
        data.sender = req.user!.id
        return data
      },
    ],
  },
  fields: [
    {
      name: 'conversation',
      type: 'relationship',
      relationTo: 'conversations',
      required: true,
      index: true,
    },
    {
      name: 'sender',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    { name: 'text', type: 'textarea', required: true, maxLength: 2000 },
    { name: 'readAt', type: 'date' },
  ],
  defaultSort: 'createdAt',
  timestamps: true,
}

export const Offers: CollectionConfig = {
  slug: 'offers',
  admin: { group: 'Marketplace' },
  access: {
    create: appUserOnly,
    read: relatedToUser(['buyer', 'seller']),
    update: relatedToUser(['buyer', 'seller']),
    delete: ownDocument('buyer'),
  },
  hooks: {
    beforeChange: [setOwner('buyer')],
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (!data || operation !== 'create' || !isAppUser(req.user)) return data
        const listing = await req.payload.findByID({
          collection: 'listings',
          id: relationID(data.listing),
          overrideAccess: true,
          depth: 0,
          req,
        })
        const seller = relationID(listing.seller)
        if (listing.status !== 'active') throw new Error('Offers require an active listing.')
        if (seller === String(req.user!.id))
          throw new Error('Sellers cannot offer on their own listing.')
        data.buyer = req.user!.id
        data.seller = seller
        data.status = 'pending'
        return data
      },
    ],
  },
  fields: [
    { name: 'listing', type: 'relationship', relationTo: 'listings', required: true, index: true },
    {
      name: 'buyer',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    { name: 'seller', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'amount', type: 'number', required: true, min: 1 },
    {
      name: 'status',
      type: 'select',
      options: ['pending', 'accepted', 'declined', 'withdrawn'],
      defaultValue: 'pending',
      required: true,
      index: true,
    },
    { name: 'message', type: 'textarea', maxLength: 500 },
  ],
  timestamps: true,
}

export const Transactions: CollectionConfig = {
  slug: 'transactions',
  admin: { group: 'Operations' },
  access: {
    create: appUserOnly,
    read: relatedToUser(['buyer', 'seller']),
    update: relatedToUser(['buyer', 'seller']),
    delete: () => false,
  },
  hooks: {
    afterChange: [syncListingSaleStatus, syncCompletedTransactionCounts],
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (!data || operation !== 'create' || !isAppUser(req.user)) return data
        const listing = await req.payload.findByID({
          collection: 'listings',
          id: relationID(data.listing),
          overrideAccess: true,
          depth: 0,
          req,
        })
        const seller = relationID(listing.seller)
        if (seller === String(req.user!.id)) {
          throw new Error('Sellers cannot purchase their own listing.')
        }
        if (listing.status !== 'active' && listing.status !== 'reserved') {
          throw new Error('Transactions require an available listing.')
        }
        data.buyer = req.user!.id
        data.seller = seller
        if (!data.offer) data.agreedPrice = listing.price
        data.paymentStatus = 'paid'
        if (
          !['online-banking', 'card', 'cash', 'tng-ewallet', 'prototype-card'].includes(
            String(data.paymentMethod),
          )
        ) {
          data.paymentMethod = 'prototype-card'
        }
        data.status = 'agreed'
        return data
      },
    ],
  },
  fields: [
    { name: 'listing', type: 'relationship', relationTo: 'listings', required: true },
    { name: 'offer', type: 'relationship', relationTo: 'offers' },
    {
      name: 'buyer',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { update: () => false },
    },
    {
      name: 'seller',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { update: () => false },
    },
    {
      name: 'agreedPrice',
      type: 'number',
      required: true,
      min: 1,
      access: { update: () => false },
    },
    {
      name: 'paymentStatus',
      type: 'select',
      options: ['pending', 'paid', 'refunded'],
      defaultValue: 'paid',
      access: { update: () => false },
    },
    {
      name: 'paymentMethod',
      type: 'select',
      options: ['prototype-card', 'online-banking', 'card', 'cash', 'tng-ewallet'],
      defaultValue: 'prototype-card',
      access: { update: () => false },
    },
    {
      name: 'fulfilment',
      type: 'select',
      options: ['meetup', 'delivery', 'shipping'],
      required: true,
    },
    {
      name: 'status',
      type: 'select',
      options: ['agreed', 'scheduled', 'in-transit', 'completed', 'cancelled'],
      defaultValue: 'agreed',
      required: true,
      index: true,
    },
    { name: 'scheduledFor', type: 'date' },
    { name: 'courierService', type: 'text', maxLength: 100 },
    { name: 'trackingNumber', type: 'text', maxLength: 120 },
    { name: 'pickupDetails', type: 'textarea', maxLength: 500 },
    { name: 'trackingNote', type: 'textarea', maxLength: 500 },
    { name: 'buyerConfirmedReceipt', type: 'checkbox', defaultValue: false },
    { name: 'receiptConfirmedAt', type: 'date' },
    { name: 'completedAt', type: 'date' },
  ],
  timestamps: true,
}

export const Reviews: CollectionConfig = {
  slug: 'reviews',
  admin: { group: 'Trust & Safety' },
  access: {
    create: appUserOnly,
    read: () => true,
    update: ownDocument('reviewer'),
    delete: ownDocument('reviewer'),
  },
  hooks: {
    beforeChange: [setOwner('reviewer')],
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (!data || operation !== 'create' || !isAppUser(req.user)) return data
        const transaction = await req.payload.findByID({
          collection: 'transactions',
          id: relationID(data.transaction),
          overrideAccess: true,
          depth: 0,
          req,
        })
        if (transaction.status !== 'completed') {
          throw new Error('Reviews are available after a completed transaction.')
        }
        const buyer = relationID(transaction.buyer)
        const seller = relationID(transaction.seller)
        const reviewer = String(req.user!.id)
        if (![buyer, seller].includes(reviewer))
          throw new Error('Only transaction participants can review.')
        data.reviewer = reviewer
        data.reviewee = reviewer === buyer ? seller : buyer
        return data
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        const reviewee = relationID(doc.reviewee)
        const reviews = await req.payload.find({
          collection: 'reviews',
          overrideAccess: true,
          depth: 0,
          limit: 1000,
          where: { reviewee: { equals: reviewee } },
          req,
        })
        const ratings = reviews.docs.map((review) => review.rating).filter(Number.isFinite)
        const rating = ratings.length
          ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10
          : 0
        await req.payload.update({
          collection: 'users',
          id: reviewee,
          overrideAccess: true,
          data: { rating, reviewCount: ratings.length },
          req,
        })
      },
    ],
  },
  fields: [
    {
      name: 'transaction',
      type: 'relationship',
      relationTo: 'transactions',
      required: true,
      index: true,
    },
    {
      name: 'reviewer',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    { name: 'reviewee', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'rating', type: 'number', required: true, min: 1, max: 5 },
    { name: 'comment', type: 'textarea', maxLength: 1000 },
  ],
  timestamps: true,
}

export const Reports: CollectionConfig = {
  slug: 'reports',
  admin: { group: 'Trust & Safety' },
  access: {
    create: appUserOnly,
    read: ownDocument('reporter'),
    update: () => false,
    delete: () => false,
  },
  hooks: { beforeChange: [setOwner('reporter')] },
  fields: [
    {
      name: 'reporter',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    { name: 'listing', type: 'relationship', relationTo: 'listings' },
    { name: 'reportedUser', type: 'relationship', relationTo: 'users' },
    {
      name: 'reason',
      type: 'select',
      required: true,
      options: ['scam', 'counterfeit', 'harassment', 'prohibited', 'spam', 'other'],
    },
    { name: 'details', type: 'textarea', maxLength: 1000 },
    {
      name: 'status',
      type: 'select',
      options: ['open', 'reviewing', 'resolved'],
      defaultValue: 'open',
      required: true,
      access: { create: () => false, update: () => false },
    },
  ],
  timestamps: true,
}

export const Blocks: CollectionConfig = {
  slug: 'blocks',
  admin: { group: 'Trust & Safety' },
  access: {
    create: appUserOnly,
    read: ownDocument('blocker'),
    update: () => false,
    delete: ownDocument('blocker'),
  },
  hooks: {
    beforeChange: [setOwner('blocker')],
    beforeValidate: [
      ({ data, operation, req }) => {
        if (data && operation === 'create' && isAppUser(req.user)) {
          data.blocker = req.user!.id
          if (relationID(data.blocked) === String(req.user!.id)) {
            throw new Error('Users cannot block themselves.')
          }
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'blocker',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      access: { create: ownerFieldAccess, update: ownerFieldAccess },
    },
    { name: 'blocked', type: 'relationship', relationTo: 'users', required: true, index: true },
  ],
  timestamps: true,
}

export const Notifications: CollectionConfig = {
  slug: 'notifications',
  admin: { group: 'Communication' },
  access: {
    create: () => false,
    read: ownDocument('recipient'),
    update: ownDocument('recipient'),
    delete: ownDocument('recipient'),
  },
  fields: [
    { name: 'recipient', type: 'relationship', relationTo: 'users', required: true, index: true },
    {
      name: 'type',
      type: 'select',
      options: ['message', 'offer', 'transaction', 'review', 'system'],
      required: true,
    },
    { name: 'title', type: 'text', required: true, maxLength: 120 },
    { name: 'body', type: 'textarea', required: true, maxLength: 500 },
    { name: 'listing', type: 'relationship', relationTo: 'listings' },
    { name: 'readAt', type: 'date' },
  ],
  defaultSort: '-createdAt',
  timestamps: true,
}
