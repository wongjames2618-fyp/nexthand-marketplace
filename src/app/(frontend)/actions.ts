'use server'

import config from '@payload-config'
import { getPayload } from 'payload'
import { appAuth } from '@/lib/app-auth'

export type ActionResult = {
  ok: boolean
  message: string
  fieldErrors?: Record<string, string>
  sellerApproved?: boolean
  verificationRequired?: boolean
  user?: {
    id: string
    displayName: string
    username: string
    location: string
    bio: string
    verificationStatus: string
    university: string
    studentVerificationRequired: boolean
    rating: number
    reviewCount: number
    completedTransactionCount: number
    paymentMethods: string[]
  }
}

function actionUser(user: {
  id: string | number
  displayName: string
  username: string
  location?: string | null
  bio?: string | null
  verificationStatus?: string | null
  university?: string | null
  studentVerificationRequired?: boolean | null
  rating?: number | null
  reviewCount?: number | null
  completedTransactionCount?: number | null
  paymentMethods?: Array<string> | null
}) {
  return {
    id: String(user.id),
    displayName: user.displayName,
    username: user.username,
    location: user.location ?? '',
    bio: user.bio ?? '',
    verificationStatus: user.verificationStatus ?? 'unverified',
    university: user.university ?? '',
    studentVerificationRequired: user.studentVerificationRequired === true,
    rating: user.rating ?? 0,
    reviewCount: user.reviewCount ?? 0,
    completedTransactionCount: user.completedTransactionCount ?? 0,
    paymentMethods: user.paymentMethods ?? ['card', 'cash'],
  }
}

async function prototypeUser() {
  return (await appAuth.currentUser()) ?? appAuth.login('maya@nexthand.demo', 'NextHand2026!')
}

const categories = new Set([
  'fashion',
  'home',
  'tech',
  'sports',
  'books',
  'collectibles',
  'kids',
  'other',
])
const conditions = new Set(['new', 'like-new', 'good', 'fair'])

function text(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key)
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function friendlyError(error: unknown, fallback: string) {
  if (error instanceof Error && /email|password|login|credentials/i.test(error.message)) {
    return 'Check your email and password, then try again.'
  }
  return fallback
}

export async function loginAction(formData: FormData): Promise<ActionResult> {
  const email = text(formData, 'email', 160).toLowerCase()
  const password = text(formData, 'password', 128)
  const fieldErrors: Record<string, string> = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = 'Enter a valid email address, such as name@example.com.'
  }
  if (!password) fieldErrors.password = 'Enter your password.'
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: 'Check the fields below.', fieldErrors }
  }
  try {
    const user = await appAuth.login(email, password)
    return { ok: true, message: 'Welcome back.', user: actionUser(user) }
  } catch {
    return {
      ok: false,
      message: 'The email or password is incorrect.',
      fieldErrors: {
        email: 'Check that this is the email used for your account.',
        password: 'Check your password and try again.',
      },
    }
  }
}

export async function signupAction(formData: FormData): Promise<ActionResult> {
  const displayName = text(formData, 'displayName', 60)
  const username = text(formData, 'username', 30)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
  const email = text(formData, 'email', 160).toLowerCase()
  const password = text(formData, 'password', 128)
  const fieldErrors: Record<string, string> = {}

  if (displayName.length < 2) fieldErrors.displayName = 'Enter your name.'
  if (username.length < 3) fieldErrors.username = 'Use at least 3 letters or numbers.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = 'Enter a valid email address, such as name@example.com.'
  }
  if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    fieldErrors.password = 'Use at least 8 characters with a letter and a number.'
  }
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: 'Check the fields below.', fieldErrors }
  }

  try {
    const payload = await getPayload({ config })
    await payload.create({
      collection: 'users',
      draft: false,
      overrideAccess: false,
      data: {
        displayName,
        username,
        email,
        password,
        accountStatus: 'active',
      },
    })
    const user = await appAuth.login(email, password)
    return {
      ok: true,
      message: 'Account created. Complete the private student check to continue.',
      verificationRequired: true,
      user: actionUser(user),
    }
  } catch (error) {
    return {
      ok: false,
      message: friendlyError(error, 'That email or username may already be in use.'),
      fieldErrors: {
        email: 'This email may already be registered.',
        username: 'This username may already be taken.',
      },
    }
  }
}

export async function continueAsDemoAction(): Promise<ActionResult> {
  try {
    const current = await appAuth.currentUser()
    if (current) {
      return { ok: true, message: 'Marketplace session ready.', user: actionUser(current) }
    }
    const user = await appAuth.login('maya@nexthand.demo', 'NextHand2026!')
    return {
      ok: true,
      message: 'Prototype demo session connected.',
      user: actionUser(user),
    }
  } catch {
    return {
      ok: false,
      message: 'The demo session could not start. Use the prefilled marketplace login.',
    }
  }
}

export async function logoutAction(): Promise<ActionResult> {
  await appAuth.logout()
  return { ok: true, message: 'Signed out.' }
}

export async function checkSellerIdentityAction(): Promise<ActionResult> {
  const user = await appAuth.currentUser()
  if (!user) {
    return { ok: false, message: 'Sign in before applying to sell.', sellerApproved: false }
  }
  if (user.studentVerificationRequired && user.verificationStatus !== 'verified') {
    return {
      ok: false,
      message: 'Complete the private student verification before registering to sell.',
      sellerApproved: false,
      verificationRequired: true,
    }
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

  return {
    ok: true,
    message: profiles.docs.length
      ? 'Seller identity confirmed.'
      : 'Complete seller identity before publishing a listing.',
    sellerApproved: profiles.docs.length > 0,
  }
}

export async function createListingAction(formData: FormData): Promise<ActionResult> {
  const user = await appAuth.currentUser()
  if (!user) {
    return { ok: false, message: 'Sign in before publishing a listing.' }
  }
  if (user.studentVerificationRequired && user.verificationStatus !== 'verified') {
    return {
      ok: false,
      message: 'Complete the private student verification before publishing.',
      verificationRequired: true,
    }
  }

  const title = text(formData, 'title', 100)
  const description = text(formData, 'description', 2000)
  const location = text(formData, 'location', 100)
  const category = text(formData, 'category', 30)
  const condition = text(formData, 'condition', 30)
  const brand = text(formData, 'brand', 80)
  const price = Number(formData.get('price'))
  const originalPrice = Number(formData.get('originalPrice')) || undefined
  const productAgeMonths = Number(formData.get('productAgeMonths')) || undefined
  const demandLevel = text(formData, 'demandLevel', 20)
  const aiAssisted = formData.get('aiAssisted') === 'true'
  const aiSuggestedLow = Number(formData.get('aiSuggestedLow'))
  const aiSuggestedHigh = Number(formData.get('aiSuggestedHigh'))
  const aiSuggestedPrice =
    aiAssisted &&
    Number.isFinite(aiSuggestedLow) &&
    Number.isFinite(aiSuggestedHigh) &&
    aiSuggestedLow >= 1 &&
    aiSuggestedHigh >= aiSuggestedLow &&
    aiSuggestedHigh <= 1_000_000
      ? { low: Math.round(aiSuggestedLow), high: Math.round(aiSuggestedHigh) }
      : undefined
  const files = formData
    .getAll('images')
    .filter((entry): entry is File => entry instanceof File && entry.size > 0)
    .slice(0, 8)

  const fieldErrors: Record<string, string> = {}
  if (title.length < 3) fieldErrors.title = 'Add a clear item title.'
  if (description.length < 20) fieldErrors.description = 'Add at least 20 characters.'
  if (!location) fieldErrors.location = 'Add a location.'
  if (!categories.has(category)) fieldErrors.category = 'Choose a category.'
  if (!conditions.has(condition)) fieldErrors.condition = 'Choose a condition.'
  if (!Number.isFinite(price) || price < 1) fieldErrors.price = 'Enter a valid price.'
  if (!files.length) fieldErrors.images = 'Add at least one photo.'
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: 'Review the listing details.', fieldErrors }
  }

  try {
    const payload = await getPayload({ config })
    const sellerProfile = await payload.find({
      collection: 'seller-profiles',
      overrideAccess: false,
      user,
      depth: 0,
      limit: 1,
      where: {
        and: [{ user: { equals: user.id } }, { status: { equals: 'approved' } }],
      },
    })
    if (!sellerProfile.docs.length) {
      return {
        ok: false,
        message: 'Complete seller registration before publishing your first listing.',
      }
    }

    const imageIds: string[] = []

    for (const file of files) {
      if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
        return { ok: false, message: 'Photos must be images under 10 MB each.' }
      }
      const bytes = Buffer.from(await file.arrayBuffer())
      const media = await payload.create({
        collection: 'media',
        draft: false,
        overrideAccess: false,
        user,
        data: { alt: `${title} listing photo` },
        file: { data: bytes, mimetype: file.type, name: file.name, size: file.size },
      })
      imageIds.push(String(media.id))
    }

    await payload.create({
      collection: 'listings',
      draft: false,
      overrideAccess: false,
      user,
      context: { aiSuggestedPrice },
      data: {
        title,
        slug: `${title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')}-${Date.now().toString(36)}`,
        seller: user.id,
        description,
        location,
        category: category as
          | 'fashion'
          | 'home'
          | 'tech'
          | 'sports'
          | 'books'
          | 'collectibles'
          | 'kids'
          | 'other',
        condition: condition as 'new' | 'like-new' | 'good' | 'fair',
        brand: brand || undefined,
        price,
        originalPrice,
        productAgeMonths,
        demandLevel: ['low', 'medium', 'high'].includes(demandLevel)
          ? (demandLevel as 'low' | 'medium' | 'high')
          : 'medium',
        aiAssisted,
        images: imageIds,
        deliveryOptions: ['meetup'],
        status: 'active',
      },
    })

    return { ok: true, message: 'Your listing is live.' }
  } catch {
    return { ok: false, message: 'We could not publish this listing. Please try again.' }
  }
}

export async function toggleFavoriteAction(listingId: string): Promise<ActionResult> {
  const user = await prototypeUser()
  if (!listingId || listingId.length > 100) return { ok: false, message: 'Invalid listing.' }

  const payload = await getPayload({ config })
  const existing = await payload.find({
    collection: 'favorites',
    overrideAccess: false,
    user,
    where: { listing: { equals: listingId } },
    limit: 1,
    depth: 0,
  })

  if (existing.docs[0]) {
    await payload.delete({
      collection: 'favorites',
      overrideAccess: false,
      user,
      id: existing.docs[0].id,
    })
    return { ok: true, message: 'Removed from saved items.' }
  }

  await payload.create({
    collection: 'favorites',
    draft: false,
    overrideAccess: false,
    user,
    data: { listing: listingId, user: user.id },
  })
  return { ok: true, message: 'Saved for later.' }
}

export async function createOfferAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const listingId = text(formData, 'listingId', 100)
  const amount = Number(formData.get('amount'))
  const message = text(formData, 'message', 500)
  if (!listingId || !Number.isFinite(amount) || amount < 1) {
    return { ok: false, message: 'Enter a valid offer amount.' }
  }

  try {
    const payload = await getPayload({ config })
    const listing = await payload.findByID({
      collection: 'listings',
      id: listingId,
      overrideAccess: false,
      user,
      depth: 0,
    })
    const sellerId =
      typeof listing.seller === 'object' ? String(listing.seller.id) : String(listing.seller)
    if (sellerId === String(user.id)) {
      return { ok: false, message: 'You cannot make an offer on your own listing.' }
    }
    await payload.create({
      collection: 'offers',
      draft: false,
      overrideAccess: false,
      user,
      data: {
        listing: listingId,
        buyer: user.id,
        seller: sellerId,
        amount,
        message,
        status: 'pending',
      },
    })
    await payload.create({
      collection: 'notifications',
      draft: false,
      overrideAccess: true,
      data: {
        recipient: sellerId,
        type: 'offer',
        title: 'New offer received',
        body: `Someone offered RM ${Math.round(amount)} for ${listing.title}.`,
        listing: listingId,
      },
    })
    return { ok: true, message: 'Offer sent to the seller.' }
  } catch {
    return { ok: false, message: 'Unable to send this offer.' }
  }
}

export async function startConversationAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const listingId = text(formData, 'listingId', 100)
  const message = text(formData, 'message', 1000)
  if (!listingId || message.length < 2) return { ok: false, message: 'Write a short message.' }

  try {
    const payload = await getPayload({ config })
    const listing = await payload.findByID({
      collection: 'listings',
      id: listingId,
      overrideAccess: false,
      user,
      depth: 0,
    })
    const sellerId =
      typeof listing.seller === 'object' ? String(listing.seller.id) : String(listing.seller)
    if (sellerId === String(user.id)) {
      return { ok: false, message: 'This is your own listing.' }
    }
    const conversation = await payload.create({
      collection: 'conversations',
      draft: false,
      overrideAccess: false,
      user,
      data: {
        participants: [String(user.id), sellerId],
        listing: listingId,
        lastMessageAt: new Date().toISOString(),
      },
    })
    await payload.create({
      collection: 'messages',
      draft: false,
      overrideAccess: false,
      user,
      data: { conversation: conversation.id, sender: user.id, text: message },
    })
    await payload.create({
      collection: 'notifications',
      draft: false,
      overrideAccess: true,
      data: {
        recipient: sellerId,
        type: 'message',
        title: 'New message',
        body: `A buyer asked about ${listing.title}.`,
        listing: listingId,
      },
    })
    return { ok: true, message: 'Message sent.' }
  } catch {
    return { ok: false, message: 'Unable to start this conversation.' }
  }
}

export async function reportListingAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const listingId = text(formData, 'listingId', 100)
  const reason = text(formData, 'reason', 30)
  const allowed = new Set(['scam', 'counterfeit', 'harassment', 'prohibited', 'spam', 'other'])
  if (!listingId || !allowed.has(reason)) return { ok: false, message: 'Choose a report reason.' }
  const payload = await getPayload({ config })
  await payload.create({
    collection: 'reports',
    draft: false,
    overrideAccess: false,
    user,
    data: {
      listing: listingId,
      reporter: user.id,
      reason: reason as 'scam' | 'counterfeit' | 'harassment' | 'prohibited' | 'spam' | 'other',
      details: text(formData, 'details', 1000),
      status: 'open',
    },
  })
  return { ok: true, message: 'Thanks. Our safety team will review this listing.' }
}

export async function manageListingAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const listingId = text(formData, 'listingId', 100)
  const intent = text(formData, 'intent', 20)
  if (!listingId || !['pause', 'resume', 'delete', 'edit'].includes(intent)) {
    return { ok: false, message: 'Invalid listing action.' }
  }

  try {
    const payload = await getPayload({ config })
    if (intent === 'delete') {
      await payload.delete({
        collection: 'listings',
        id: listingId,
        overrideAccess: false,
        user,
      })
      return { ok: true, message: 'Listing deleted.' }
    }

    if (intent === 'edit') {
      const title = text(formData, 'title', 100)
      const description = text(formData, 'description', 2000)
      const price = Number(formData.get('price'))
      if (title.length < 3 || description.length < 20 || !Number.isFinite(price) || price < 1) {
        return { ok: false, message: 'Add a valid title, description, and price.' }
      }
      await payload.update({
        collection: 'listings',
        id: listingId,
        overrideAccess: false,
        user,
        data: { title, description, price },
      })
      return { ok: true, message: 'Listing updated.' }
    }

    await payload.update({
      collection: 'listings',
      id: listingId,
      overrideAccess: false,
      user,
      data: { status: intent === 'pause' ? 'paused' : 'active' },
    })
    return { ok: true, message: intent === 'pause' ? 'Listing paused.' : 'Listing is live again.' }
  } catch {
    return { ok: false, message: 'Unable to update this listing.' }
  }
}

export async function updateTransactionAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const transactionId = text(formData, 'transactionId', 100)
  const status = text(formData, 'status', 30)
  const confirmReceipt = formData.get('confirmReceipt') === 'true'

  if (!transactionId) {
    return { ok: false, message: 'Invalid transaction.' }
  }

  try {
    const payload = await getPayload({ config })
    const transaction = await payload.findByID({
      collection: 'transactions',
      id: transactionId,
      overrideAccess: false,
      user,
      depth: 0,
    })

    if (transaction.status === 'completed') {
      return { ok: false, message: 'This transaction is already completed.' }
    }

    const buyerId =
      transaction.buyer && typeof transaction.buyer === 'object'
        ? String(transaction.buyer.id)
        : String(transaction.buyer ?? '')
    const sellerId =
      transaction.seller && typeof transaction.seller === 'object'
        ? String(transaction.seller.id)
        : String(transaction.seller ?? '')

    const isBuyer = buyerId === String(user.id)
    const isSeller = sellerId === String(user.id)

    if (!isBuyer && !isSeller) {
      return { ok: false, message: 'You are not authorized to update this transaction.' }
    }

    // Buyer can only confirm receipt, which completes the transaction
    if (isBuyer && !isSeller) {
      if (!confirmReceipt) {
        return {
          ok: false,
          message: 'Only the seller can update delivery or pickup details.',
        }
      }

      const now = new Date().toISOString()
      await payload.update({
        collection: 'transactions',
        id: transactionId,
        overrideAccess: false,
        user,
        data: {
          status: 'completed',
          completedAt: now,
          buyerConfirmedReceipt: true,
          receiptConfirmedAt: now,
        },
      })
      return { ok: true, message: 'Receipt confirmed. Transaction completed.' }
    }

    // Seller can only update shipping/handover details (cannot force completion)
    const sellerAllowed = new Set(['scheduled', 'in-transit', 'cancelled'])
    if (!sellerAllowed.has(status)) {
      return {
        ok: false,
        message: 'Sellers can set status to scheduled, in transit, or cancelled.',
      }
    }

    await payload.update({
      collection: 'transactions',
      id: transactionId,
      overrideAccess: false,
      user,
      data: {
        status: status as 'scheduled' | 'in-transit' | 'cancelled',
        courierService: text(formData, 'courierService', 100) || undefined,
        trackingNumber: text(formData, 'trackingNumber', 120) || undefined,
        pickupDetails: text(formData, 'pickupDetails', 500) || undefined,
        trackingNote: text(formData, 'trackingNote', 500) || undefined,
      },
    })
    return { ok: true, message: 'Handover details updated.' }
  } catch {
    return { ok: false, message: 'Unable to update this transaction.' }
  }
}

export async function createPrototypePaymentAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const listingId = text(formData, 'listingId', 100)
  const fulfilment = text(formData, 'fulfilment', 20)
  const paymentMethod = text(formData, 'paymentMethod', 30)
  const paymentMethods = new Set(['online-banking', 'card', 'cash', 'tng-ewallet'])
  if (!listingId || !['meetup', 'delivery', 'shipping'].includes(fulfilment)) {
    return { ok: false, message: 'Choose a delivery or pickup method.' }
  }
  if (!paymentMethods.has(paymentMethod)) {
    return { ok: false, message: 'Choose a prototype payment method.' }
  }

  try {
    const payload = await getPayload({ config })
    const listing = await payload.findByID({
      collection: 'listings',
      id: listingId,
      overrideAccess: false,
      user,
      depth: 0,
    })
    const seller =
      typeof listing.seller === 'object' ? String(listing.seller.id) : String(listing.seller)
    const transaction = await payload.create({
      collection: 'transactions',
      draft: false,
      overrideAccess: false,
      user,
      data: {
        listing: listingId,
        buyer: user.id,
        seller,
        agreedPrice: listing.price,
        paymentStatus: 'paid',
        paymentMethod: paymentMethod as 'online-banking' | 'card' | 'cash' | 'tng-ewallet',
        fulfilment: fulfilment as 'meetup' | 'delivery' | 'shipping',
        status: 'agreed',
        pickupDetails: text(formData, 'pickupDetails', 500) || undefined,
      },
    })
    await payload.create({
      collection: 'notifications',
      draft: false,
      overrideAccess: true,
      data: {
        recipient: seller,
        type: 'transaction',
        title: 'Prototype payment completed',
        body: `${listing.title} has a new prototype transaction.`,
        listing: listingId,
      },
    })
    return {
      ok: true,
      message: `Prototype payment successful. Transaction ${String(transaction.id).slice(0, 8)} created.`,
    }
  } catch {
    return { ok: false, message: 'Unable to complete the prototype checkout.' }
  }
}

export async function submitSellerIdentityAction(formData: FormData): Promise<ActionResult> {
  const user = await appAuth.currentUser()
  if (!user) {
    return { ok: false, message: 'Sign in before applying to sell.' }
  }
  if (user.studentVerificationRequired && user.verificationStatus !== 'verified') {
    return {
      ok: false,
      message: 'Complete the private student verification before registering to sell.',
      verificationRequired: true,
    }
  }
  const sellerName = text(formData, 'sellerName', 80)
  const experience = text(formData, 'experience', 30)
  const sellingStory = text(formData, 'sellingStory', 1200)
  const proofDescription = text(formData, 'proofDescription', 600)
  const categoriesSelected = formData
    .getAll('categories')
    .filter((value): value is string => typeof value === 'string' && categories.has(value))
  const policiesAccepted = formData.get('policiesAccepted') === 'true'
  if (
    sellerName.length < 2 ||
    sellingStory.length < 20 ||
    proofDescription.length < 10 ||
    !categoriesSelected.length ||
    !policiesAccepted
  ) {
    return {
      ok: false,
      message: 'Complete the seller experience, proof, categories, and policy agreement.',
    }
  }

  try {
    const payload = await getPayload({ config })
    let proofImage: string | undefined
    const file = formData.get('proofImage')
    if (file instanceof File && file.size > 0) {
      if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
        return { ok: false, message: 'Seller proof must be an image under 10 MB.' }
      }
      const media = await payload.create({
        collection: 'media',
        draft: false,
        overrideAccess: false,
        user,
        data: { alt: `${sellerName} seller proof` },
        file: {
          data: Buffer.from(await file.arrayBuffer()),
          mimetype: file.type,
          name: file.name,
          size: file.size,
        },
      })
      proofImage = String(media.id)
    }
    await payload.create({
      collection: 'seller-profiles',
      draft: false,
      overrideAccess: false,
      user,
      data: {
        sellerName,
        user: user.id,
        experience: experience as 'first-time' | 'occasional' | 'experienced' | 'business',
        yearsSelling: Number(formData.get('yearsSelling')) || 0,
        categories: categoriesSelected as Array<
          'fashion' | 'home' | 'tech' | 'sports' | 'books' | 'collectibles' | 'kids' | 'other'
        >,
        sellingStory,
        proofDescription,
        proofImage,
        policiesAccepted: true,
        status: 'approved',
        reviewNote: 'Prototype review completed automatically.',
      },
    })
    return {
      ok: true,
      sellerApproved: true,
      message: 'Congratulations, you are allowed to start selling items on NextHand.',
    }
  } catch {
    return { ok: false, message: 'A seller identity already exists or could not be submitted.' }
  }
}

export async function updatePaymentMethodsAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const allowed = new Set(['online-banking', 'card', 'cash', 'tng-ewallet'])
  const paymentMethods = formData
    .getAll('paymentMethods')
    .filter((value): value is string => typeof value === 'string' && allowed.has(value))
  if (!paymentMethods.length) {
    return { ok: false, message: 'Select at least one payment method.' }
  }
  try {
    const payload = await getPayload({ config })
    await payload.update({
      collection: 'users',
      id: user.id,
      overrideAccess: false,
      user,
      data: {
        paymentMethods: paymentMethods as Array<'online-banking' | 'card' | 'cash' | 'tng-ewallet'>,
      },
    })
    return { ok: true, message: 'Prototype payment methods saved.' }
  } catch {
    return { ok: false, message: 'Unable to save payment methods.' }
  }
}

export async function updateProfileAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const displayName = text(formData, 'displayName', 60)
  const bio = text(formData, 'bio', 240)
  const location = text(formData, 'location', 80)
  if (displayName.length < 2) return { ok: false, message: 'Enter your display name.' }
  try {
    const payload = await getPayload({ config })
    await payload.update({
      collection: 'users',
      id: user.id,
      overrideAccess: false,
      user,
      data: { displayName, bio, location },
    })
    return { ok: true, message: 'Profile updated.' }
  } catch {
    return { ok: false, message: 'Unable to update your profile.' }
  }
}

export async function verifyStudentAction(formData: FormData): Promise<ActionResult> {
  const user = await appAuth.currentUser()
  if (!user) {
    return { ok: false, message: 'Sign in before starting student verification.' }
  }

  const university = text(formData, 'university', 100)
  const studentEmail = text(formData, 'studentEmail', 160).toLowerCase()
  const studentId = formData.get('studentId')
  const fieldErrors: Record<string, string> = {}
  const approvedUniversities = new Set([
    "Taylor's University",
    'Universiti Malaya',
    'Universiti Teknologi Malaysia',
    'Universiti Putra Malaysia',
    'Universiti Teknologi MARA',
    'Sunway University',
    'Monash University Malaysia',
    'Other Malaysian institution',
  ])

  if (!approvedUniversities.has(university)) {
    fieldErrors.university = 'Choose your university or institution.'
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
    fieldErrors.studentEmail = 'Enter your university-issued email address.'
  }
  if (!(studentId instanceof File) || studentId.size === 0) {
    fieldErrors.studentId = 'Select a clear image of your student ID.'
  } else {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(studentId.type)) {
      fieldErrors.studentId = 'Use a JPG, PNG, or WebP image.'
    }
    if (studentId.size > 5 * 1024 * 1024) {
      fieldErrors.studentId = 'Choose an image smaller than 5 MB.'
    }
  }
  if (Object.keys(fieldErrors).length) {
    return { ok: false, message: 'Review the verification details.', fieldErrors }
  }

  try {
    const payload = await getPayload({ config })
    const updated = await payload.update({
      collection: 'users',
      id: user.id,
      overrideAccess: true,
      user,
      data: {
        verificationStatus: 'verified',
        verificationMethod: 'identity',
        verifiedAt: new Date().toISOString(),
        university,
        studentVerificationRequired: false,
      },
    })
    return {
      ok: true,
      message: 'Student status verified. Your identity details remain private.',
      user: actionUser(updated),
    }
  } catch {
    return { ok: false, message: 'Unable to complete student verification.' }
  }
}

export async function submitReviewAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const transactionId = text(formData, 'transactionId', 100)
  const rating = Number(formData.get('rating'))
  const comment = text(formData, 'comment', 1000)
  if (!transactionId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, message: 'Choose a rating from 1 to 5.' }
  }

  try {
    const payload = await getPayload({ config })
    const transaction = await payload.findByID({
      collection: 'transactions',
      id: transactionId,
      overrideAccess: false,
      user,
      depth: 0,
    })
    const buyer = typeof transaction.buyer === 'object' ? transaction.buyer.id : transaction.buyer
    const seller =
      typeof transaction.seller === 'object' ? transaction.seller.id : transaction.seller
    const reviewee = String(user.id) === String(buyer) ? seller : buyer
    await payload.create({
      collection: 'reviews',
      draft: false,
      overrideAccess: false,
      user,
      data: {
        transaction: transactionId,
        reviewer: user.id,
        reviewee,
        rating,
        comment,
      },
    })
    return { ok: true, message: 'Review published. Thank you.' }
  } catch {
    return { ok: false, message: 'Reviews are available once per completed transaction.' }
  }
}

export async function blockUserAction(formData: FormData): Promise<ActionResult> {
  const user = await prototypeUser()
  const blocked = text(formData, 'blockedUserId', 100)
  if (!blocked || blocked === String(user.id)) {
    return { ok: false, message: 'Invalid user.' }
  }
  try {
    const payload = await getPayload({ config })
    await payload.create({
      collection: 'blocks',
      draft: false,
      overrideAccess: false,
      user,
      data: { blocker: user.id, blocked },
    })
    return { ok: true, message: 'User blocked. You will no longer receive messages from them.' }
  } catch {
    return { ok: false, message: 'Unable to block this user.' }
  }
}
