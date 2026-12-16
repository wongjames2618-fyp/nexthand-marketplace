'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import {
  blockUserAction,
  checkSellerIdentityAction,
  continueAsDemoAction,
  createListingAction,
  createOfferAction,
  createPrototypePaymentAction,
  loginAction,
  logoutAction,
  manageListingAction,
  reportListingAction,
  signupAction,
  submitSellerIdentityAction,
  submitReviewAction,
  toggleFavoriteAction,
  updateTransactionAction,
  updatePaymentMethodsAction,
  updateProfileAction,
  verifyStudentAction,
  type ActionResult,
} from './actions'

export type ListingCard = {
  id: string
  title: string
  slug: string
  description: string
  category: string
  condition: string
  location: string
  price: number
  originalPrice: number
  productAgeMonths: number
  demandLevel: string
  status: string
  images: Array<{ id: string; url: string; alt: string; width: number; height: number }>
  suggestedLow: number
  suggestedHigh: number
  seller: {
    id: string
    displayName: string
    username: string
    location: string
    rating: number
    reviewCount: number
    verificationStatus: string
    university: string
    completedTransactionCount: number
    sellerName: string
    experience: string
    yearsSelling: number
    categories: string[]
    sellingStory: string
    sellerSince: string
  }
  createdAt: string
}

export type AppUser = {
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

export type NotificationSummary = {
  id: string
  title: string
  body: string
  type: string
  read: boolean
  createdAt: string
}

export type TransactionSummary = {
  id: string
  role?: 'buyer' | 'seller'
  status: string
  price: number
  fulfilment: string
  paymentStatus: string
  courierService: string
  trackingNumber: string
  pickupDetails: string
  trackingNote: string
  buyerConfirmedReceipt: boolean
  listingTitle: string
  createdAt: string
}

export type ConversationSummary = {
  id: string
  participant: string
  listingTitle: string
  lastMessageAt: string
}

type AIListingSuggestion = {
  title: string
  category: string
  marketCategory: string
  modelType: string
  condition: string
  description: string
  brand: string
  modelName: string
  keySpecs: string
  missingDetails: string[]
  originalPrice: number
  ageMonths: number
  demand: string
  priceLow: number
  priceHigh: number
  priceReason: string
  confidence: number
  visualLabels: Array<{ className: string; probability: number }>
  source: 'gemini' | 'deepseek' | 'local-fallback'
  warning: string
  searchGrounded: boolean
  researchSummary: string
  marketSources: Array<{ title: string; url: string }>
}

type IconName =
  | 'bell'
  | 'chevron'
  | 'close'
  | 'expand'
  | 'filter'
  | 'flag'
  | 'grid'
  | 'heart'
  | 'home'
  | 'inbox'
  | 'map'
  | 'message'
  | 'more'
  | 'plus'
  | 'search'
  | 'send'
  | 'share'
  | 'shop'
  | 'spark'
  | 'user'

const MAX_LISTING_IMAGE_BYTES = 440 * 1024

async function compressListingImage(file: File) {
  if (file.size <= MAX_LISTING_IMAGE_BYTES) return file

  const source = await createImageBitmap(file)
  let width = source.width
  let height = source.height
  const initialScale = Math.min(1, 1200 / Math.max(width, height))
  width = Math.max(1, Math.round(width * initialScale))
  height = Math.max(1, Math.round(height * initialScale))

  let blob: Blob | null = null
  let quality = 0.78
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Photo preparation is unavailable in this browser.')
    context.drawImage(source, 0, 0, width, height)
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    )
    if (blob && blob.size <= MAX_LISTING_IMAGE_BYTES) break
    width = Math.max(640, Math.round(width * 0.82))
    height = Math.max(640, Math.round(height * 0.82))
    quality = Math.max(0.58, quality - 0.05)
  }
  source.close()

  if (!blob) throw new Error('One of the selected photos could not be prepared.')
  const filename = file.name.replace(/\.[^.]+$/, '') || 'listing-photo'
  return new File([blob], `${filename}.jpg`, {
    type: 'image/jpeg',
    lastModified: file.lastModified,
  })
}

async function prepareListingPhotos(data: FormData) {
  const files = data
    .getAll('images')
    .filter((entry): entry is File => entry instanceof File && entry.size > 0)
    .slice(0, 8)
  const prepared = await Promise.all(files.map(compressListingImage))
  data.delete('images')
  prepared.forEach((file) => data.append('images', file))
  return data
}

function Icon({
  name,
  filled = false,
  className = 'size-5',
}: {
  name: IconName
  filled?: boolean
  className?: string
}) {
  const path: Record<IconName, ReactNode> = {
    bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    expand: <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />,
    filter: <path d="M4 6h16M7 12h10M10 18h4" />,
    flag: <path d="M6 21V4m0 1h10l-2 3 2 3H6" />,
    grid: (
      <>
        <rect x="4" y="4" width="6" height="6" rx="1" />
        <rect x="14" y="4" width="6" height="6" rx="1" />
        <rect x="4" y="14" width="6" height="6" rx="1" />
        <rect x="14" y="14" width="6" height="6" rx="1" />
      </>
    ),
    heart: (
      <path d="M20.8 8.6c0 5.5-8.8 10-8.8 10s-8.8-4.5-8.8-10A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.8 2.1Z" />
    ),
    home: <path d="m3 11 9-7 9 7M5.5 9.5V20h13V9.5M9.5 20v-6h5v6" />,
    inbox: <path d="M4 5h16v13H4zM4 13h4l2 3h4l2-3h4" />,
    map: <path d="M12 21s7-5.2 7-12a7 7 0 1 0-14 0c0 6.8 7 12 7 12Z" />,
    message: (
      <path d="M20 15a4 4 0 0 1-4 4H8l-5 2 1.7-5A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4Z" />
    ),
    more: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    send: <path d="m3 11 18-8-7 18-3-7-8-3Zm8 3 4-4" />,
    share: <path d="M15 5h4v4M13 11l6-6M19 13v6H5V5h6" />,
    shop: <path d="M4 10h16l-1-5H5l-1 5Zm1 0v10h14V10M9 20v-5h6v5" />,
    spark: <path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z" />,
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
      </>
    ),
  }
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      viewBox="0 0 24 24"
    >
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8">
        {path[name]}
      </g>
    </svg>
  )
}

const categoryLabels: Record<string, string> = {
  all: 'All categories',
  fashion: 'Fashion',
  home: 'Home',
  tech: 'Tech',
  sports: 'Sports',
  books: 'Books',
  collectibles: 'Collectibles',
  kids: 'Kids',
  other: 'Other',
}
const conditionLabels: Record<string, string> = {
  all: 'Any condition',
  new: 'New with tags',
  'like-new': 'Like new',
  good: 'Good',
  fair: 'Fair',
}

const listingStatusLabels: Record<string, string> = {
  active: 'Available',
  reserved: 'Sale pending',
  sold: 'Sold',
  paused: 'Paused',
}

function listingStatusClass(status: string) {
  if (status === 'sold') return 'bg-[#18392f] text-white'
  if (status === 'reserved') return 'bg-[#efb856] text-[#18392f]'
  if (status === 'paused') return 'bg-[#718078] text-white'
  return 'bg-emerald-100 text-emerald-800'
}

function Sheet({
  children,
  title,
  onClose,
  wide = false,
}: {
  children: ReactNode
  title: string
  onClose: () => void
  wide?: boolean
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0c1f19]/70 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      onMouseDown={onClose}
    >
      <section
        aria-label={title}
        aria-modal="true"
        className={`relative max-h-[92svh] w-full overflow-y-auto rounded-t-[1.75rem] bg-[#fffdf7] shadow-2xl sm:rounded-[1.75rem] ${wide ? 'sm:max-w-5xl' : 'sm:max-w-xl'}`}
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          className="absolute right-4 top-4 z-20 grid size-10 place-items-center rounded-full bg-[#f4efe5] text-[#18392f] transition hover:rotate-6"
          onClick={onClose}
          aria-label={`Close ${title}`}
        >
          <Icon name="close" />
        </button>
        {children}
      </section>
    </div>
  )
}

function SideDrawer({
  children,
  title,
  onClose,
  wide = false,
}: {
  children: ReactNode
  title: string
  onClose: () => void
  wide?: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 bg-[#0c1f19]/35 backdrop-blur-[2px]">
      <button
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        aria-label={`Close ${title}`}
      />
      <aside
        aria-label={title}
        className={`absolute inset-y-0 right-0 flex w-full flex-col bg-[#fffdf7] shadow-[-1.5rem_0_4rem_rgba(12,31,25,0.2)] ${
          wide ? 'max-w-3xl' : 'max-w-md'
        }`}
      >
        <header className="flex h-[4.75rem] items-center justify-between border-b border-[#18392f]/10 px-6">
          <div className="flex items-center gap-2">
            <Icon name="message" className="size-4 text-[#d8704b]" />
            <strong className="text-sm">{title}</strong>
          </div>
          <button
            className="grid size-9 place-items-center rounded-full bg-[#f4efe5]"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <Icon name="close" className="size-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </aside>
    </div>
  )
}

function EmptyImage({ title }: { title: string }) {
  return (
    <div className="grid h-full w-full place-items-center bg-[#e9e1d5] text-sm font-semibold text-[#52705e]">
      {title}
    </div>
  )
}

function ListingGallery({ listing }: { listing: ListingCard }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const touchStartX = useRef<number | null>(null)
  const images = listing.images
  const image = images[activeIndex] ?? images[0]

  const move = (direction: number) => {
    if (images.length < 2) return
    setActiveIndex((current) => (current + direction + images.length) % images.length)
  }

  useEffect(() => {
    setActiveIndex(0)
    setLightboxOpen(false)
  }, [listing.id])

  useEffect(() => {
    if (!lightboxOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxOpen(false)
      if (event.key === 'ArrowLeft') move(-1)
      if (event.key === 'ArrowRight') move(1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [images.length, lightboxOpen])

  const finishSwipe = (clientX: number) => {
    if (touchStartX.current === null) return
    const distance = clientX - touchStartX.current
    touchStartX.current = null
    if (Math.abs(distance) > 45) move(distance > 0 ? -1 : 1)
  }

  if (!image) {
    return (
      <div className="min-h-[24rem] bg-[#e8e0d4] md:min-h-[42rem]">
        <EmptyImage title={listing.title} />
      </div>
    )
  }

  const navigation = images.length > 1 && (
    <>
      <button
        type="button"
        className="absolute left-3 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-[#18392f]/85 text-white shadow-lg backdrop-blur transition hover:bg-[#18392f]"
        onClick={(event) => {
          event.stopPropagation()
          move(-1)
        }}
        aria-label="View previous photo"
      >
        <Icon name="chevron" className="size-5 rotate-180" />
      </button>
      <button
        type="button"
        className="absolute right-3 top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-[#18392f]/85 text-white shadow-lg backdrop-blur transition hover:bg-[#18392f]"
        onClick={(event) => {
          event.stopPropagation()
          move(1)
        }}
        aria-label="View next photo"
      >
        <Icon name="chevron" className="size-5" />
      </button>
    </>
  )

  return (
    <>
      <div
        className="relative min-h-[24rem] overflow-hidden bg-[#e8e0d4] md:min-h-[42rem]"
        onTouchStart={(event) => {
          touchStartX.current = event.touches[0]?.clientX ?? null
        }}
        onTouchEnd={(event) => finishSwipe(event.changedTouches[0]?.clientX ?? 0)}
      >
        <button
          type="button"
          className="absolute inset-0 cursor-zoom-in"
          onClick={() => setLightboxOpen(true)}
          aria-label={`View ${listing.title} photo ${activeIndex + 1} full screen`}
        >
          <Image
            src={image.url}
            alt={image.alt}
            fill
            sizes="(max-width: 768px) 100vw, 55vw"
            className="object-contain p-3 sm:p-6"
          />
        </button>
        {navigation}
        <button
          type="button"
          className="absolute right-3 top-3 z-10 flex min-h-10 items-center gap-2 rounded-full bg-[#18392f]/85 px-3 text-[10px] font-extrabold text-white shadow-lg backdrop-blur transition hover:bg-[#18392f]"
          onClick={() => setLightboxOpen(true)}
        >
          <Icon name="expand" className="size-4" />
          Full screen
        </button>
        <div className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 gap-2 overflow-x-auto rounded-2xl bg-[#18392f]/80 p-2 shadow-xl backdrop-blur">
          {images.map((thumbnail, index) => (
            <button
              type="button"
              key={thumbnail.id || thumbnail.url}
              className={`relative size-12 shrink-0 overflow-hidden rounded-xl border-2 bg-[#fffdf7] transition ${
                index === activeIndex ? 'border-[#efb856]' : 'border-transparent opacity-70'
              }`}
              onClick={() => setActiveIndex(index)}
              aria-label={`View photo ${index + 1} of ${images.length}`}
              aria-current={index === activeIndex}
            >
              <Image src={thumbnail.url} alt="" fill sizes="48px" className="object-cover" />
            </button>
          ))}
          <span className="grid min-w-12 place-items-center px-1 text-[10px] font-bold text-white">
            {activeIndex + 1}/{images.length}
          </span>
        </div>
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[100] bg-[#07120f]/95 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={`${listing.title} photo gallery`}
          onMouseDown={() => setLightboxOpen(false)}
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null
          }}
          onTouchEnd={(event) => finishSwipe(event.changedTouches[0]?.clientX ?? 0)}
        >
          <div className="relative h-full w-full" onMouseDown={(event) => event.stopPropagation()}>
            <Image
              src={image.url}
              alt={image.alt}
              fill
              priority
              sizes="100vw"
              className="object-contain p-4 pb-24 pt-16 sm:p-12 sm:pb-28"
            />
            {navigation}
            <div className="absolute left-4 top-4 rounded-full bg-black/45 px-4 py-2 text-xs font-bold text-white backdrop-blur">
              {activeIndex + 1} of {images.length}
            </div>
            <button
              type="button"
              className="absolute right-4 top-4 z-20 grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close full-screen gallery"
            >
              <Icon name="close" />
            </button>
            <div className="absolute inset-x-4 bottom-4 z-20 flex justify-center gap-2 overflow-x-auto">
              {images.map((thumbnail, index) => (
                <button
                  type="button"
                  key={thumbnail.id || thumbnail.url}
                  className={`relative h-14 w-12 shrink-0 overflow-hidden rounded-xl border-2 bg-white transition ${
                    index === activeIndex ? 'border-[#efb856]' : 'border-white/20 opacity-60'
                  }`}
                  onClick={() => setActiveIndex(index)}
                  aria-label={`View photo ${index + 1} of ${images.length}`}
                >
                  <Image src={thumbnail.url} alt="" fill sizes="48px" className="object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function StudentVerifiedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-emerald-100 font-extrabold text-emerald-800 ${
        compact ? 'px-2 py-1 text-[8px]' : 'px-3 py-1.5 text-[9px]'
      }`}
    >
      <Icon name="spark" className={compact ? 'size-3' : 'size-3.5'} />
      Student verified
    </span>
  )
}

export default function MarketplaceApp({
  listings,
  currentUser: initialUser,
  favoriteIds,
  notifications,
  sellerApproved: initialSellerApproved,
  transactions,
  conversations,
}: {
  listings: ListingCard[]
  currentUser: AppUser | null
  favoriteIds: string[]
  notifications: NotificationSummary[]
  sellerApproved: boolean
  transactions: TransactionSummary[]
  conversations: ConversationSummary[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [currentUser, setCurrentUser] = useState(initialUser)
  const [sellerApproved, setSellerApproved] = useState(initialSellerApproved)
  const [sellerJustApproved, setSellerJustApproved] = useState(false)
  const [explicitlySignedOut, setExplicitlySignedOut] = useState(false)
  const demoSessionAttempted = useRef(false)
  const [mode, setMode] = useState<'feed' | 'market'>('feed')
  const [query, setQuery] = useState('')
  const [imageSearchName, setImageSearchName] = useState('')
  const [category, setCategory] = useState('all')
  const [condition, setCondition] = useState('all')
  const [maxPrice, setMaxPrice] = useState<number | null>(null)
  const sliderMax = useMemo(() => {
    const highest = listings.reduce((max, item) => Math.max(max, item.price), 0)
    return Math.max(500, Math.ceil(highest / 100) * 100)
  }, [listings])
  const [saved, setSaved] = useState(new Set(favoriteIds))
  const [selected, setSelected] = useState<ListingCard | null>(null)
  const [panel, setPanel] = useState<
    | 'auth'
    | 'sell'
    | 'seller'
    | 'account'
    | 'payments'
    | 'saved'
    | 'notifications'
    | 'inbox'
    | 'payment'
    | 'verify'
    | 'chat'
    | null
  >(null)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [toast, setToast] = useState('')
  const [authResult, setAuthResult] = useState<ActionResult | null>(null)
  const [verificationResult, setVerificationResult] = useState<ActionResult | null>(null)
  const [suggestion, setSuggestion] = useState({ low: 45, high: 65 })
  const [editing, setEditing] = useState<ListingCard | null>(null)
  const [checkoutItem, setCheckoutItem] = useState<ListingCard | null>(null)
  const [paymentStep, setPaymentStep] = useState<'form' | 'processing' | 'success'>('form')
  const [checkoutPaymentMethod, setCheckoutPaymentMethod] = useState(
    currentUser?.paymentMethods[0] ?? 'card',
  )
  const [prototypeVerified, setPrototypeVerified] = useState(
    currentUser?.verificationStatus === 'verified',
  )
  const [verificationStep, setVerificationStep] = useState<
    'intro' | 'provider' | 'checking' | 'verified'
  >(currentUser?.verificationStatus === 'verified' ? 'verified' : 'intro')
  const [aiAnalyzing, setAiAnalyzing] = useState(false)
  const [aiSuggestion, setAiSuggestion] = useState<AIListingSuggestion | null>(null)
  const [aiError, setAiError] = useState('')
  const [aiPhotoFiles, setAiPhotoFiles] = useState<FileList | null>(null)
  const [aiPhotoPreviews, setAiPhotoPreviews] = useState<Array<{ name: string; url: string }>>([])
  const [preparingPhotos, setPreparingPhotos] = useState(false)

  useEffect(() => {
    if (!aiPhotoFiles?.length) {
      setAiPhotoPreviews([])
      return
    }
    const previews = Array.from(aiPhotoFiles)
      .filter((file) => file.type.startsWith('image/'))
      .slice(0, 8)
      .map((file) => ({ name: file.name, url: URL.createObjectURL(file) }))
    setAiPhotoPreviews(previews)
    return () => {
      previews.forEach((item) => URL.revokeObjectURL(item.url))
    }
  }, [aiPhotoFiles])
  const [activeChat, setActiveChat] = useState<ConversationSummary | null>(null)
  const [chatMessages, setChatMessages] = useState([
    { from: 'seller', text: 'Hi! Yes, it is still available. Happy to answer any questions.' },
  ])
  const [shareItem, setShareItem] = useState<ListingCard | null>(null)
  const [shareRecipients, setShareRecipients] = useState<Set<string>>(new Set())
  const [viewSeller, setViewSeller] = useState<ListingCard['seller'] | null>(null)
  const [reportingListing, setReportingListing] = useState<ListingCard | null>(null)
  const [detailMoreOpen, setDetailMoreOpen] = useState(false)
  const [feedMoreOpen, setFeedMoreOpen] = useState<string | null>(null)
  const [chatReturnTo, setChatReturnTo] = useState<'offer' | 'seller' | 'inbox'>('inbox')
  const authFieldClass = (field: string) =>
    `h-12 rounded-xl border px-4 text-sm outline-none transition ${
      authResult?.fieldErrors?.[field]
        ? 'border-red-400 bg-red-50 text-red-950 placeholder:text-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-200'
        : 'border-[#18392f]/12 bg-white focus:border-[#d8704b] focus:ring-2 focus:ring-[#d8704b]/15'
    }`

  const filtered = useMemo(
    () =>
      listings.filter((listing) => {
        const search = `${listing.title} ${listing.description} ${listing.location}`.toLowerCase()
        return (
          search.includes(query.toLowerCase()) &&
          (category === 'all' || listing.category === category) &&
          (condition === 'all' || listing.condition === condition) &&
          (maxPrice === null || listing.price <= maxPrice) &&
          listing.status === 'active'
        )
      }),
    [listings, query, category, condition, maxPrice],
  )

  const myListings = listings.filter((listing) => listing.seller.id === currentUser?.id)
  const unreadCount = notifications.filter((item) => !item.read).length
  const ranked = useMemo(() => {
    const qualityScore: Record<string, number> = { new: 24, 'like-new': 22, good: 17, fair: 10 }
    const userState = currentUser?.location.split(',').at(-1)?.trim().toLowerCase()
    const priceCeiling = maxPrice ?? sliderMax

    return [...filtered].sort((left, right) => {
      const score = (listing: ListingCard) => {
        const affordability = Math.max(0, 28 - (listing.price / Math.max(priceCeiling, 1)) * 18)
        const nearby =
          userState && listing.location.toLowerCase().includes(userState)
            ? 24
            : listing.location.toLowerCase().includes('selangor')
              ? 15
              : 9
        const quality = qualityScore[listing.condition] ?? 12
        const trust =
          Math.min(18, listing.seller.rating * 3) +
          (listing.seller.verificationStatus === 'verified' ? 6 : 0)
        const preference = saved.has(listing.id) ? 12 : listing.demandLevel === 'high' ? 6 : 0
        return affordability + nearby + quality + trust + preference
      }

      return score(right) - score(left)
    })
  }, [currentUser?.location, filtered, maxPrice, saved, sliderMax])
  const shareUsers = useMemo(() => {
    const users = new Map<
      string,
      { id: string; displayName: string; username: string; location: string }
    >()
    listings.forEach((listing) => {
      if (listing.seller.id !== currentUser?.id) users.set(listing.seller.id, listing.seller)
    })
    return Array.from(users.values())
  }, [listings, currentUser?.id])

  useEffect(() => {
    const signedOut = window.localStorage.getItem('nexthand-explicit-signout') === 'true'
    setExplicitlySignedOut(signedOut)
    if (signedOut) setCurrentUser(null)
    else if (initialUser) setCurrentUser(initialUser)
  }, [initialUser])

  useEffect(() => {
    if (initialUser || explicitlySignedOut || demoSessionAttempted.current) return
    demoSessionAttempted.current = true
    startTransition(async () => {
      const result = await continueAsDemoAction()
      if (result.ok && result.user) {
        setCurrentUser(result.user)
        setToast(result.message)
        window.setTimeout(() => setToast(''), 2400)
        router.refresh()
      }
    })
  }, [explicitlySignedOut, initialUser, router])

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('item')
    if (!slug) return
    const linkedListing = listings.find((listing) => listing.slug === slug)
    if (linkedListing) setSelected(linkedListing)
  }, [listings])

  function finish(result: ActionResult, close = false) {
    setToast(result.message)
    window.setTimeout(() => setToast(''), 3200)
    if (result.ok) {
      if (close) setPanel(null)
      router.refresh()
    }
  }

  function runAction(action: () => Promise<ActionResult>, close = false) {
    startTransition(async () => finish(await action(), close))
  }

  function openReport(listing: ListingCard) {
    setFeedMoreOpen(null)
    setDetailMoreOpen(false)
    setReportingListing(listing)
  }

  function requireAccount(
    nextPanel?: 'sell' | 'seller' | 'payments' | 'saved' | 'notifications' | 'inbox' | 'account',
    onReady?: () => void,
  ) {
    if (!currentUser) {
      if (explicitlySignedOut) {
        setAuthMode('login')
        setPanel('auth')
        return false
      }
      startTransition(async () => {
        const result = await continueAsDemoAction()
        if (result.ok && result.user) {
          setCurrentUser(result.user)
          setExplicitlySignedOut(false)
          window.localStorage.removeItem('nexthand-explicit-signout')
          setToast(result.message)
          if (nextPanel) setPanel(nextPanel)
          onReady?.()
          router.refresh()
        } else {
          setAuthMode('login')
          setPanel('auth')
          setAuthResult(result)
        }
      })
      return false
    }
    if (currentUser.studentVerificationRequired && currentUser.verificationStatus !== 'verified') {
      setVerificationStep('provider')
      setVerificationResult(null)
      setPanel('verify')
      return false
    }
    if (nextPanel) setPanel(nextPanel)
    onReady?.()
    return true
  }

  function openSelling() {
    if (!currentUser) {
      requireAccount()
      return
    }
    if (currentUser.studentVerificationRequired && currentUser.verificationStatus !== 'verified') {
      setVerificationStep('provider')
      setVerificationResult(null)
      setPanel('verify')
      return
    }

    startTransition(async () => {
      const result = await checkSellerIdentityAction()
      if (!result.ok) {
        setToast(result.message)
        setAuthMode('login')
        setPanel('auth')
        return
      }

      const approved = result.sellerApproved === true
      setSellerApproved(approved)
      setSellerJustApproved(false)
      setPanel(approved ? 'sell' : 'seller')
    })
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('open') !== 'seller') return
    window.history.replaceState({}, '', window.location.pathname)
    openSelling()
    // This bridge runs once when Market World returns to the seller application.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function runPrototypeImageSearch(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    const filename = file.name.toLowerCase()
    const inferredCategory = filename.match(/camera|phone|laptop|computer|headphone|mouse/)
      ? 'tech'
      : filename.match(/book|textbook|novel/)
        ? 'books'
        : filename.match(/shirt|shoe|dress|bag/)
          ? 'fashion'
          : filename.match(/chair|table|lamp|desk/)
            ? 'home'
            : 'all'
    setImageSearchName(file.name)
    setCategory(inferredCategory)
    setQuery('')
    setMode('market')
    setToast(
      inferredCategory === 'all'
        ? 'Image analysed. Similar marketplace candidates are ranked first.'
        : `Image analysed as ${categoryLabels[inferredCategory].toLowerCase()}. Similar items are ready.`,
    )
    window.setTimeout(() => setToast(''), 3200)
  }

  function toggleSaved(listing: ListingCard) {
    if (!requireAccount()) return
    setSaved((current) => {
      const next = new Set(current)
      if (next.has(listing.id)) next.delete(listing.id)
      else next.add(listing.id)
      return next
    })
    runAction(() => toggleFavoriteAction(listing.id))
  }

  function updateSuggestion(
    categoryValue: string,
    conditionValue: string,
    originalPrice = 0,
    ageMonths = 0,
    demand = 'medium',
  ) {
    const bases: Record<string, number> = {
      fashion: 55,
      home: 90,
      tech: 140,
      sports: 75,
      books: 18,
      collectibles: 110,
      kids: 35,
      other: 45,
    }
    const factors: Record<string, number> = { new: 1.25, 'like-new': 1, good: 0.78, fair: 0.52 }
    const demandFactors: Record<string, number> = { low: 0.82, medium: 1, high: 1.18 }
    const marketMidpoint =
      (bases[categoryValue] ?? 55) *
      (factors[conditionValue] ?? 0.78) *
      (demandFactors[demand] ?? 1)
    const ageFactor = Math.max(0.35, 1 - ageMonths * 0.012)
    const originalEstimate =
      originalPrice > 0 ? originalPrice * (factors[conditionValue] ?? 0.78) * ageFactor : 0
    const midpoint = originalEstimate
      ? marketMidpoint * 0.45 + originalEstimate * 0.55
      : marketMidpoint
    setSuggestion({
      low: Math.max(5, Math.round(midpoint * 0.82)),
      high: Math.round(midpoint * 1.18),
    })
  }

  function updateSuggestionFromForm(form: HTMLFormElement) {
    const data = new FormData(form)
    updateSuggestion(
      String(data.get('category') ?? 'fashion'),
      String(data.get('condition') ?? 'good'),
      Number(data.get('originalPrice')) || 0,
      Number(data.get('productAgeMonths')) || 0,
      String(data.get('demandLevel') ?? 'medium'),
    )
  }

  async function analyzeListingPhoto(files: FileList | null, form: HTMLFormElement | null) {
    const file = files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setAiError('Choose an image smaller than 10 MB.')
      return
    }
    setAiAnalyzing(true)
    setAiSuggestion(null)
    setAiError('')

    let objectURL: string | null = null
    try {
      const [mobilenet, tf] = await Promise.all([
        import('@tensorflow-models/mobilenet'),
        import('@tensorflow/tfjs'),
      ])
      await tf.ready()
      const image = new window.Image()
      objectURL = URL.createObjectURL(file)
      image.src = objectURL
      await image.decode()
      const model = await mobilenet.load({ version: 2, alpha: 0.5 })
      const visualLabels = await model.classify(image, 6)

      const formValues = form ? new FormData(form) : null
      const sellerNotes = [
        String(formValues?.get('title') ?? ''),
        String(formValues?.get('description') ?? ''),
      ]
        .filter(Boolean)
        .join('. ')
      const data = new FormData()
      data.append('image', file)
      data.append('visualLabels', JSON.stringify(visualLabels))
      data.append(
        'imageMeta',
        `${file.name}; ${image.naturalWidth}×${image.naturalHeight}px; ${Math.round(file.size / 1024)} KB`,
      )
      data.append('sellerNotes', sellerNotes)
      const response = await fetch('/api/ai/analyze-listing', { method: 'POST', body: data })
      const result = (await response.json()) as AIListingSuggestion | { error: string }
      if (!response.ok || 'error' in result) {
        throw new Error('error' in result ? result.error : 'AI analysis failed.')
      }
      setAiSuggestion(result)
      setSuggestion({ low: result.priceLow, high: result.priceHigh })
      if (form) fillListingFormFromAI(result, form)
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'AI analysis failed. Please try again.')
    } finally {
      if (objectURL) URL.revokeObjectURL(objectURL)
      setAiAnalyzing(false)
    }
  }

  function applyAISuggestion() {
    if (!aiSuggestion) return
    const form = document.getElementById('listing-form') as HTMLFormElement | null
    if (form) fillListingFormFromAI(aiSuggestion, form)
    setToast('All Market World AI fields reapplied. Review them before publishing.')
  }

  function fillListingFormFromAI(result: AIListingSuggestion, form: HTMLFormElement) {
    const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null
    const select = (name: string) => form.elements.namedItem(name) as HTMLSelectElement | null
    const description = form.elements.namedItem('description') as HTMLTextAreaElement | null
    const originalPrice = result.originalPrice || 150
    const ageMonths = result.ageMonths || 6
    const listingPrice = Math.round((result.priceLow + result.priceHigh) / 2)
    const demand = result.demand.toLowerCase()
    const descriptionParts = [
      result.modelName ? `Model / style: ${result.modelName}.` : '',
      result.keySpecs ? `Key specifications: ${result.keySpecs}.` : '',
      result.description,
    ].filter(Boolean)

    if (input('title')) input('title')!.value = result.title
    if (select('category')) select('category')!.value = result.category
    if (select('condition')) select('condition')!.value = result.condition
    if (input('brand')) input('brand')!.value = result.brand
    if (input('originalPrice')) input('originalPrice')!.value = String(originalPrice)
    if (input('productAgeMonths')) input('productAgeMonths')!.value = String(ageMonths)
    if (select('demandLevel')) {
      select('demandLevel')!.value = ['low', 'medium', 'high'].includes(demand) ? demand : 'medium'
    }
    if (input('price')) input('price')!.value = String(listingPrice)
    if (description) description.value = descriptionParts.join(' ')
    setSuggestion({ low: result.priceLow, high: result.priceHigh })
  }

  function productShareURL(listing: ListingCard) {
    const url = new URL(window.location.href)
    url.search = ''
    url.hash = ''
    url.searchParams.set('item', listing.slug)
    return url.toString()
  }

  async function copyProductLink(listing: ListingCard) {
    const link = productShareURL(listing)
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = link
      textarea.setAttribute('readonly', '')
      textarea.className = 'fixed left-[-9999px]'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    setToast('Product link copied successfully.')
    window.setTimeout(() => setToast(''), 3200)
  }

  function deliverProductShare() {
    if (!shareItem) return
    if (!shareRecipients.size) {
      setToast('Select at least one user to share with.')
      window.setTimeout(() => setToast(''), 3200)
      return
    }
    setToast(
      `${shareItem.title} delivered to ${shareRecipients.size} ${
        shareRecipients.size === 1 ? 'user' : 'users'
      }.`,
    )
    setShareItem(null)
    setShareRecipients(new Set())
    window.setTimeout(() => setToast(''), 3200)
  }

  return (
    <div className="min-h-screen bg-[#f5f1e8] text-[#18392f]">
      <header className="sticky top-0 z-40 border-b border-[#18392f]/10 bg-[#f5f1e8]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.75rem] max-w-[1600px] items-center gap-4 px-4 sm:px-7">
          <button
            className="flex shrink-0 items-center"
            onClick={() => {
              setMode('feed')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            aria-label="NextHand home"
          >
            <Image
              src="/nexthand-logo.png"
              alt="NextHand"
              width={640}
              height={389}
              priority
              unoptimized
              className="h-11 w-auto object-contain sm:h-12"
            />
          </button>

          <div className="mx-auto flex h-11 min-w-0 max-w-xl flex-1 items-center gap-2 rounded-xl border border-[#18392f]/10 bg-[#fffdf7] px-3 text-[#52705e]">
            <Icon name="search" className="size-4" />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#718078]"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search items, brands, locations"
              aria-label="Search marketplace"
            />
            <span className="hidden rounded-md border border-[#18392f]/10 px-1.5 py-0.5 text-[10px] sm:block">
              ⌘ K
            </span>
            <span className="h-5 w-px bg-[#18392f]/10" />
            <label
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f4efe5] text-[#18392f]"
              title="Prototype image search"
            >
              <Icon name="spark" className="size-4" />
              <span className="sr-only">Search with an image</span>
              <input
                className="sr-only"
                type="file"
                accept="image/*"
                onChange={(event) => runPrototypeImageSearch(event.target.files)}
              />
            </label>
          </div>

          <div className="hidden items-center gap-1 rounded-xl bg-[#e8e0d4] p-1 md:flex">
            <button
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${mode === 'feed' ? 'bg-[#fffdf7] shadow-sm' : 'text-[#52705e]'}`}
              onClick={() => setMode('feed')}
            >
              <Icon name="spark" className="size-4" /> For you
            </button>
            <button
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${mode === 'market' ? 'bg-[#fffdf7] shadow-sm' : 'text-[#52705e]'}`}
              onClick={() => setMode('market')}
            >
              <Icon name="grid" className="size-4" /> Marketplace
            </button>
          </div>

          <Link
            className="flex size-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#18392f]/10 bg-[#fffdf7] text-xs font-bold text-[#18392f] lg:w-auto lg:px-3"
            href="/immersive-market"
            aria-label="Open immersive Malaysia marketplace"
          >
            <Icon name="map" className="size-4" />
            <span className="hidden lg:inline">Market World</span>
          </Link>

          <button
            className="relative hidden size-10 place-items-center rounded-full border border-[#18392f]/10 bg-[#fffdf7] md:grid"
            onClick={() => requireAccount('saved')}
            aria-label="View saved products"
          >
            <Icon name="heart" className="size-[1.15rem]" filled={saved.size > 0} />
          </button>
          <button
            className="relative hidden size-10 place-items-center rounded-full border border-[#18392f]/10 bg-[#fffdf7] md:grid"
            onClick={() => requireAccount('inbox')}
            aria-label="Open chat"
          >
            <Icon name="message" className="size-[1.15rem]" />
          </button>
          <button
            className="relative hidden size-10 place-items-center rounded-full border border-[#18392f]/10 bg-[#fffdf7] md:grid"
            onClick={() => requireAccount('notifications')}
            aria-label="Notifications"
          >
            <Icon name="bell" className="size-[1.15rem]" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-[#d8704b] text-[9px] font-bold text-white">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            className="hidden min-h-11 items-center gap-2 rounded-xl bg-[#18392f] px-4 text-xs font-bold text-[#fffdf7] transition hover:-translate-y-0.5 hover:bg-[#275345] sm:flex"
            onClick={openSelling}
          >
            <Icon name="plus" className="size-4" /> Sell
          </button>
          <button
            className="grid size-10 place-items-center rounded-full bg-[#efb856] text-xs font-extrabold"
            onClick={() => (currentUser ? setPanel('account') : setPanel('auth'))}
            aria-label={currentUser ? 'Open account' : 'Sign in'}
          >
            {currentUser ? (
              currentUser.displayName
                .split(' ')
                .map((part) => part[0])
                .join('')
                .slice(0, 2)
            ) : (
              <Icon name="user" className="size-4" />
            )}
          </button>
        </div>
      </header>

      {mode === 'feed' ? (
        <main className="bg-[#102e25]">
          <div className="mx-auto h-[calc(100svh-4.75rem)] max-w-[1600px] snap-y snap-mandatory overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {ranked.length ? (
              ranked.map((listing, index) => (
                <article
                  className="relative mx-auto h-[calc(100svh-4.75rem)] min-h-[38rem] w-full snap-start overflow-hidden md:max-w-5xl md:border-x md:border-white/10"
                  key={listing.id}
                >
                  {listing.images[0] ? (
                    <Image
                      src={listing.images[0].url}
                      alt={listing.images[0].alt}
                      fill
                      priority={index < 2}
                      sizes="(max-width: 768px) 100vw, 1024px"
                      className={`object-cover ${listing.status === 'sold' ? 'grayscale' : ''}`}
                    />
                  ) : (
                    <EmptyImage title={listing.title} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-[#071612]/90" />
                  <span
                    className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] shadow-lg sm:left-10 sm:top-8 ${listingStatusClass(listing.status)}`}
                  >
                    {listingStatusLabels[listing.status] ?? listing.status}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-5 pb-8 sm:p-10">
                    <div className="min-w-0 flex-1 text-white">
                      <div className="mb-3 flex items-center gap-2">
                        <span className="rounded-full bg-[#efb856] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#18392f]">
                          {conditionLabels[listing.condition]}
                        </span>
                        <span className="text-xs text-white/70">
                          {categoryLabels[listing.category]}
                        </span>
                      </div>
                      <button className="text-left" onClick={() => setSelected(listing)}>
                        <h1 className="font-serif text-4xl leading-[0.98] tracking-tight sm:text-6xl">
                          {listing.title}
                        </h1>
                      </button>
                      <p className="mt-3 line-clamp-2 max-w-2xl text-sm leading-relaxed text-white/75">
                        {listing.description}
                      </p>
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <strong className="font-serif text-3xl font-normal">
                          RM {listing.price}
                        </strong>
                        <span className="h-5 w-px bg-white/25" />
                        <span className="flex items-center gap-1.5 text-xs text-white/80">
                          <Icon name="map" className="size-4" />
                          {listing.location}
                        </span>
                      </div>
                      <button
                        className="mt-5 flex items-center gap-2 text-sm font-bold"
                        onClick={() => setViewSeller(listing.seller)}
                      >
                        <span className="grid size-8 place-items-center rounded-full bg-[#d8704b] text-xs">
                          {listing.seller.displayName.slice(0, 1)}
                        </span>
                        <span className="flex flex-col items-start gap-1">
                          <span>@{listing.seller.username}</span>
                          {listing.seller.verificationStatus === 'verified' && (
                            <StudentVerifiedBadge compact />
                          )}
                        </span>
                        <Icon name="chevron" className="size-4" />
                      </button>
                    </div>
                    <div className="flex flex-col items-center gap-4 pb-1 text-white">
                      <button
                        className="flex flex-col items-center gap-1 text-[10px] font-bold"
                        onClick={() => toggleSaved(listing)}
                        aria-label="Save listing"
                      >
                        <span
                          className={`grid size-12 place-items-center rounded-full backdrop-blur-md ${saved.has(listing.id) ? 'bg-[#d8704b]' : 'bg-black/30'}`}
                        >
                          <Icon name="heart" filled={saved.has(listing.id)} />
                        </span>
                        Save
                      </button>
                      <button
                        className="flex flex-col items-center gap-1 text-[10px] font-bold"
                        onClick={() => setSelected(listing)}
                      >
                        <span className="grid size-12 place-items-center rounded-full bg-black/30 backdrop-blur-md">
                          <Icon name="message" />
                        </span>
                        {listing.status === 'active' ? 'Offer' : 'Details'}
                      </button>
                      <button
                        className="flex flex-col items-center gap-1 text-[10px] font-bold"
                        onClick={() => {
                          setShareItem(listing)
                          setShareRecipients(new Set())
                        }}
                      >
                        <span className="grid size-12 place-items-center rounded-full bg-black/30 backdrop-blur-md">
                          <Icon name="share" />
                        </span>
                        Share
                      </button>
                      <div className="relative z-20">
                        <button
                          className="grid size-12 place-items-center rounded-full bg-black/30 backdrop-blur-md"
                          onClick={() =>
                            setFeedMoreOpen((current) =>
                              current === listing.id ? null : listing.id,
                            )
                          }
                          aria-expanded={feedMoreOpen === listing.id}
                          aria-label="More options"
                        >
                          <Icon name="more" />
                        </button>
                        {feedMoreOpen === listing.id && (
                          <button
                            className="absolute bottom-0 right-14 z-30 flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-[#fffdf7] px-4 text-xs font-bold text-[#b84235] shadow-xl ring-1 ring-black/5"
                            onClick={() => openReport(listing)}
                          >
                            <Icon name="flag" className="size-4" />
                            Report
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="absolute right-4 top-4 rounded-full bg-black/30 px-3 py-1.5 text-[10px] font-bold text-white backdrop-blur-md">
                    {index + 1} / {ranked.length}
                  </div>
                </article>
              ))
            ) : (
              <div className="grid h-full place-items-center px-6 text-center text-white">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#efb856]">
                    No matches yet
                  </p>
                  <h2 className="mt-3 font-serif text-4xl">Try widening your search.</h2>
                </div>
              </div>
            )}
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-7 sm:px-7">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#d8704b]">
                The marketplace
              </p>
              <h1 className="mt-2 font-serif text-4xl tracking-tight sm:text-5xl">
                More to discover, less to waste.
              </h1>
            </div>
            <p className="text-xs font-semibold text-[#52705e]">
              {ranked.length} active items nearby
            </p>
          </div>

          <section className="mb-6 grid gap-4 rounded-2xl bg-[#18392f] p-5 text-[#fffdf7] sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#efb856]">
                Personalized · quantum-assisted optimization prototype
              </p>
              <h2 className="mt-2 font-serif text-2xl">Balanced for your priorities.</h2>
              <p className="mt-2 max-w-3xl text-xs leading-5 text-white/70">
                Candidate products are ranked using affordability, nearby availability, item
                quality, seller trust, saved items, and current search preferences.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-[9px] font-bold uppercase tracking-wider">
              <span className="rounded-full bg-emerald-400 px-3 py-1.5 text-[#18392f]">
                ✓ Optimization complete
              </span>
              {['Budget', 'Distance', 'Quality', 'Trust'].map((factor) => (
                <span className="rounded-full bg-white/10 px-3 py-1.5" key={factor}>
                  {factor}
                </span>
              ))}
            </div>
          </section>
          {imageSearchName && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#d8704b]/20 bg-[#d8704b]/10 px-4 py-3 text-xs">
              <span>
                Visual search prototype: <strong>{imageSearchName}</strong>
              </span>
              <button
                className="font-bold text-[#b84235]"
                onClick={() => {
                  setImageSearchName('')
                  setCategory('all')
                }}
              >
                Clear image
              </button>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
            <aside className="h-fit rounded-2xl border border-[#18392f]/10 bg-[#fffdf7] p-5 lg:sticky lg:top-24">
              <div className="mb-5 flex items-center gap-2 text-sm font-bold">
                <Icon name="filter" className="size-4" /> Filters
              </div>
              <label className="block border-t border-[#18392f]/10 py-4 text-xs font-bold">
                Category
                <select
                  className="mt-2 w-full rounded-lg bg-[#f4efe5] px-3 py-2.5 text-xs font-medium outline-none"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {Object.entries(categoryLabels).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block border-t border-[#18392f]/10 py-4 text-xs font-bold">
                Condition
                <select
                  className="mt-2 w-full rounded-lg bg-[#f4efe5] px-3 py-2.5 text-xs font-medium outline-none"
                  value={condition}
                  onChange={(event) => setCondition(event.target.value)}
                >
                  {Object.entries(conditionLabels).map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="border-t border-[#18392f]/10 py-4 text-xs font-bold">
                <div className="flex items-center justify-between gap-2">
                  <span>Price up to</span>
                  <span className="text-[#d8704b]">
                    {maxPrice === null ? 'No limit' : `RM ${maxPrice}`}
                  </span>
                </div>
                <input
                  aria-label="Maximum price"
                  className="mt-4 w-full accent-[#d8704b]"
                  type="range"
                  min="25"
                  max={sliderMax}
                  step="25"
                  value={maxPrice ?? sliderMax}
                  onChange={(event) => setMaxPrice(Number(event.target.value))}
                />
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#52705e]">
                  <input
                    type="checkbox"
                    className="accent-[#d8704b]"
                    checked={maxPrice === null}
                    onChange={(event) => setMaxPrice(event.target.checked ? null : 500)}
                  />
                  No budget limit
                </label>
              </div>
              <label className="block border-t border-[#18392f]/10 py-4 text-xs font-bold">
                Location
                <div className="mt-2 flex items-center gap-2 rounded-lg bg-[#f4efe5] px-3 py-2.5 font-medium text-[#52705e]">
                  <Icon name="map" className="size-4" /> Malaysia · within 25 km
                </div>
              </label>
              <button
                className="w-full border-t border-[#18392f]/10 pt-4 text-left text-xs font-bold text-[#d8704b]"
                onClick={() => {
                  setCategory('all')
                  setCondition('all')
                  setMaxPrice(null)
                  setQuery('')
                }}
              >
                Clear all filters
              </button>
            </aside>

            <section>
              {ranked.length ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                  {ranked.map((listing, index) => (
                    <article className="group min-w-0" key={listing.id}>
                      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-[#e7decf]">
                        <button
                          className="absolute inset-0 z-10"
                          onClick={() => setSelected(listing)}
                          aria-label={`View ${listing.title}`}
                        />
                        {listing.images[0] ? (
                          <Image
                            src={listing.images[0].url}
                            alt={listing.images[0].alt}
                            fill
                            sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 20vw"
                            className={`object-cover transition duration-500 group-hover:scale-[1.04] ${listing.status === 'sold' ? 'grayscale' : ''}`}
                          />
                        ) : (
                          <EmptyImage title={listing.title} />
                        )}
                        <button
                          className={`absolute right-2.5 top-2.5 z-20 grid size-9 place-items-center rounded-full bg-[#fffdf7]/90 backdrop-blur ${saved.has(listing.id) ? 'text-[#d8704b]' : ''}`}
                          onClick={() => toggleSaved(listing)}
                          aria-label="Save listing"
                        >
                          <Icon
                            name="heart"
                            className="size-[1.1rem]"
                            filled={saved.has(listing.id)}
                          />
                        </button>
                        <span
                          className={`absolute left-2.5 top-2.5 z-20 rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.08em] ${listingStatusClass(listing.status)}`}
                        >
                          {listingStatusLabels[listing.status] ?? listing.status}
                        </span>
                        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-[#fffdf7]/90 px-2 py-1 text-[9px] font-bold text-[#52705e] backdrop-blur">
                          {conditionLabels[listing.condition]}
                        </span>
                        {index < 3 && (
                          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-[#18392f] px-2 py-1 text-[8px] font-extrabold uppercase tracking-wider text-white">
                            Best balanced
                          </span>
                        )}
                      </div>
                      <button
                        className="mt-3 block w-full text-left"
                        onClick={() => setSelected(listing)}
                      >
                        <p className="truncate text-xs font-semibold">{listing.title}</p>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <strong className="font-serif text-xl font-normal">
                            RM {listing.price}
                          </strong>
                          <span className="truncate text-[10px] text-[#718078]">
                            {listing.location.split(',')[0]}
                          </span>
                        </div>
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#18392f]/20 p-16 text-center">
                  <h2 className="font-serif text-3xl">Nothing matches yet.</h2>
                  <button
                    className="mt-4 text-xs font-bold text-[#d8704b]"
                    onClick={() => {
                      setCategory('all')
                      setCondition('all')
                      setMaxPrice(null)
                      setQuery('')
                    }}
                  >
                    Reset filters
                  </button>
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      <nav
        className="fixed inset-x-3 bottom-3 z-40 grid h-[4.5rem] grid-cols-5 items-center rounded-2xl bg-[#18392f]/95 px-1 text-[#fffdf7]/60 shadow-2xl backdrop-blur-xl md:hidden"
        aria-label="Mobile navigation"
      >
        <button
          className={`flex flex-col items-center gap-1 text-[9px] ${mode === 'feed' ? 'text-[#efb856]' : ''}`}
          onClick={() => setMode('feed')}
        >
          <Icon name="home" className="size-[1.15rem]" />
          For you
        </button>
        <button
          className={`flex flex-col items-center gap-1 text-[9px] ${mode === 'market' ? 'text-[#efb856]' : ''}`}
          onClick={() => setMode('market')}
        >
          <Icon name="shop" className="size-[1.15rem]" />
          Shop
        </button>
        <button
          className="mx-auto -mt-8 grid size-14 place-items-center rounded-full border-4 border-[#f5f1e8] bg-[#d8704b] text-white"
          onClick={openSelling}
          aria-label="Sell an item"
        >
          <Icon name="plus" />
        </button>
        <button
          className="flex flex-col items-center gap-1 text-[9px]"
          onClick={() => requireAccount('inbox')}
        >
          <Icon name="inbox" className="size-[1.15rem]" />
          Inbox
        </button>
        <button
          className="flex flex-col items-center gap-1 text-[9px]"
          onClick={() => (currentUser ? setPanel('account') : setPanel('auth'))}
        >
          <Icon name="user" className="size-[1.15rem]" />
          Me
        </button>
      </nav>

      {selected && (
        <SideDrawer
          title={selected.title}
          onClose={() => {
            setSelected(null)
            setDetailMoreOpen(false)
          }}
          wide
        >
          <div className="grid md:grid-cols-[1.08fr_0.92fr]">
            <div className="relative">
              <ListingGallery listing={selected} />
              <span
                className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] shadow-lg ${listingStatusClass(selected.status)}`}
              >
                {listingStatusLabels[selected.status] ?? selected.status}
              </span>
            </div>
            <div className="p-6 sm:p-9">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d8704b]">
                <span>{categoryLabels[selected.category]}</span>
                <span>·</span>
                <span>{conditionLabels[selected.condition]}</span>
              </div>
              <h2 className="mt-3 pr-10 font-serif text-4xl leading-none">{selected.title}</h2>
              <div className="mt-4 flex items-center justify-between gap-4">
                <p className="font-serif text-3xl">RM {selected.price}</p>
                <div className="flex gap-2">
                  <button
                    className="flex items-center gap-2 rounded-xl border border-[#18392f]/12 px-3 py-2 text-[10px] font-bold"
                    onClick={() => {
                      setShareItem(selected)
                      setShareRecipients(new Set())
                    }}
                  >
                    <Icon name="share" className="size-4" /> Share
                  </button>
                  <div className="relative">
                    <button
                      className="grid size-9 place-items-center rounded-xl border border-[#18392f]/12"
                      onClick={() => setDetailMoreOpen((current) => !current)}
                      aria-expanded={detailMoreOpen}
                      aria-label="More options"
                    >
                      <Icon name="more" className="size-4" />
                    </button>
                    {detailMoreOpen && (
                      <div className="absolute right-0 top-full z-30 mt-2 w-44 overflow-hidden rounded-xl border border-[#18392f]/10 bg-[#fffdf7] p-1 shadow-xl">
                        <button
                          className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-bold text-[#b84235] transition hover:bg-red-50"
                          onClick={() => openReport(selected)}
                        >
                          <Icon name="flag" className="size-4" /> Report listing
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <p className="mt-5 text-sm leading-7 text-[#52705e]">{selected.description}</p>
              <button
                className="mt-6 flex w-full items-center gap-3 border-y border-[#18392f]/10 py-4 text-left"
                onClick={() => setViewSeller(selected.seller)}
              >
                <span className="grid size-11 place-items-center rounded-full bg-[#efb856] text-sm font-extrabold">
                  {selected.seller.displayName[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{selected.seller.displayName}</p>
                  <p className="text-[10px] text-[#718078]">
                    @{selected.seller.username} · {selected.seller.location}
                  </p>
                  {selected.seller.verificationStatus === 'verified' && (
                    <span className="mt-2 inline-flex">
                      <StudentVerifiedBadge compact />
                    </span>
                  )}
                </div>
                <span className="text-xs font-bold">
                  {selected.seller.rating ? `★ ${selected.seller.rating.toFixed(1)}` : 'New seller'}
                </span>
              </button>
              <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold">
                <span className="rounded-full bg-[#f4efe5] px-2.5 py-1.5">
                  {selected.seller.reviewCount} reviews
                </span>
                <span className="rounded-full bg-[#f4efe5] px-2.5 py-1.5">
                  {selected.seller.completedTransactionCount} completed transactions
                </span>
                {selected.seller.verificationStatus !== 'verified' && (
                  <span className="rounded-full bg-[#efb856]/25 px-2.5 py-1.5 text-[#8a5a0a]">
                    Student status not verified
                  </span>
                )}
              </div>
              <div className="mt-5 grid grid-cols-3 gap-2">
                <button
                  disabled={selected.status !== 'active'}
                  className="flex min-h-12 items-center justify-center rounded-xl bg-[#d8704b] text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-[#718078]"
                  onClick={() => {
                    const openCheckout = () => {
                      setCheckoutItem(selected)
                      setSelected(null)
                      setPaymentStep('form')
                      setCheckoutPaymentMethod(currentUser?.paymentMethods[0] ?? 'card')
                      setPanel('payment')
                    }
                    requireAccount(undefined, openCheckout)
                  }}
                >
                  {selected.status === 'sold'
                    ? 'Sold'
                    : selected.status === 'reserved'
                      ? 'Sale pending'
                      : 'Buy now'}
                </button>
                <button
                  className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#18392f] text-xs font-bold text-white"
                  onClick={() => {
                    const openChat = () => {
                      setActiveChat({
                        id: `product-${selected.id}`,
                        participant: selected.seller.displayName,
                        listingTitle: selected.title,
                        lastMessageAt: new Date().toISOString(),
                      })
                      setChatReturnTo('offer')
                      setPanel('chat')
                    }
                    requireAccount(undefined, openChat)
                  }}
                >
                  <Icon name="message" className="size-4" /> Chat
                </button>
                <button
                  className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#18392f]/15 text-xs font-bold"
                  onClick={() => toggleSaved(selected)}
                >
                  <Icon name="heart" className="size-4" filled={saved.has(selected.id)} /> Save
                </button>
              </div>
              {selected.status === 'active' ? (
                <form
                  className="mt-5 rounded-xl bg-[#f4efe5] p-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (!requireAccount()) return
                    runAction(() => createOfferAction(new FormData(event.currentTarget)))
                  }}
                >
                  <input type="hidden" name="listingId" value={selected.id} />
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#52705e]">
                      Your offer
                    </label>
                    <span className="text-[9px] text-[#718078]">
                      Suggested RM {selected.suggestedLow}–RM {selected.suggestedHigh}
                    </span>
                  </div>
                  <p className="mt-2 text-[10px] leading-4 text-[#718078]">
                    Based on {conditionLabels[selected.condition].toLowerCase()} condition and
                    recent market estimates. Offers near this range are more likely to be accepted.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <span className="grid h-11 place-items-center text-xs font-bold">RM</span>
                    <input
                      className="min-w-0 flex-1 rounded-lg border border-[#18392f]/10 bg-white px-3 text-sm outline-none"
                      name="amount"
                      type="number"
                      min="1"
                      defaultValue={Math.round(selected.price * 0.88)}
                    />
                    <button
                      disabled={isPending}
                      className="rounded-lg bg-[#d8704b] px-4 text-xs font-bold text-white"
                    >
                      Send offer
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-5 rounded-xl bg-[#f4efe5] p-4">
                  <p className="text-xs font-bold">
                    {selected.status === 'sold'
                      ? 'This item has been sold.'
                      : 'A sale is currently in progress.'}
                  </p>
                  <p className="mt-1 text-[10px] leading-5 text-[#718078]">
                    You can keep it saved for reference, but checkout and new offers are
                    unavailable.
                  </p>
                </div>
              )}
            </div>
          </div>
        </SideDrawer>
      )}

      {viewSeller && (
        <SideDrawer title="Seller profile" onClose={() => setViewSeller(null)}>
          <div className="p-6">
            <div className="flex items-center gap-4">
              <span className="grid size-16 place-items-center rounded-full bg-[#efb856] font-serif text-2xl">
                {viewSeller.displayName[0]}
              </span>
              <div>
                <h2 className="font-serif text-3xl">{viewSeller.sellerName}</h2>
                <p className="mt-1 text-xs text-[#718078]">@{viewSeller.username}</p>
                {viewSeller.verificationStatus === 'verified' && (
                  <span className="mt-2 inline-flex">
                    <StudentVerifiedBadge />
                  </span>
                )}
              </div>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#f4efe5] p-4">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#718078]">
                  Experience
                </p>
                <p className="mt-2 text-xs font-bold capitalize">
                  {viewSeller.experience === 'legacy'
                    ? 'Established seller'
                    : viewSeller.experience.replace('-', ' ')}
                </p>
              </div>
              <div className="rounded-xl bg-[#f4efe5] p-4">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#718078]">
                  Selling history
                </p>
                <p className="mt-2 text-xs font-bold">
                  {viewSeller.yearsSelling
                    ? `${viewSeller.yearsSelling} years`
                    : 'Marketplace member'}
                </p>
              </div>
            </div>
            <div className="mt-5 border-y border-[#18392f]/10 py-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#718078]">Location</span>
                <strong>{viewSeller.location}</strong>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-[#718078]">Rating</span>
                <strong>
                  {viewSeller.rating ? `${viewSeller.rating.toFixed(1)} / 5` : 'New seller'}
                </strong>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-[#718078]">Reviews</span>
                <strong>{viewSeller.reviewCount} reviews</strong>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-[#718078]">Completed transactions</span>
                <strong>{viewSeller.completedTransactionCount}</strong>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-[#718078]">Student status</span>
                <strong>
                  {viewSeller.verificationStatus === 'verified' ? 'Verified' : 'Not verified'}
                </strong>
              </div>
              {viewSeller.verificationStatus === 'verified' && (
                <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-[10px] leading-5 text-emerald-800">
                  Student status is confirmed. Identity documents and institution details remain
                  private.
                </p>
              )}
            </div>
            {viewSeller.categories.length > 0 && (
              <div className="mt-5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#718078]">
                  Approved categories
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {viewSeller.categories.map((category) => (
                    <span
                      className="rounded-full bg-[#f4efe5] px-3 py-1.5 text-[10px] font-bold"
                      key={category}
                    >
                      {categoryLabels[category] ?? category}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {viewSeller.sellingStory && viewSeller.username.toLowerCase() !== 'mayastone' && (
              <div className="mt-5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#718078]">
                  About this seller
                </p>
                <p className="mt-2 text-xs leading-6 text-[#52705e]">{viewSeller.sellingStory}</p>
              </div>
            )}
            <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-[10px] leading-5 text-emerald-800">
              Student verification, ratings, reviews, and transaction history provide additional
              context, but they do not guarantee that an account is trustworthy. Private proof
              documents are never shown publicly.
            </p>
            <button
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#18392f] text-xs font-bold text-white"
              onClick={() => {
                setActiveChat({
                  id: `seller-${viewSeller.id}`,
                  participant: viewSeller.displayName,
                  listingTitle: 'Seller profile conversation',
                  lastMessageAt: new Date().toISOString(),
                })
                setChatReturnTo('seller')
                setPanel('chat')
              }}
            >
              <Icon name="message" className="size-4" /> Chat with seller
            </button>
            <form
              className="mt-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (!requireAccount()) return
                const data = new FormData(event.currentTarget)
                startTransition(async () => {
                  const result = await blockUserAction(data)
                  finish(result)
                  if (result.ok) setViewSeller(null)
                })
              }}
            >
              <input type="hidden" name="blockedUserId" value={viewSeller.id} />
              <button
                className="min-h-11 w-full rounded-xl border border-red-200 text-xs font-bold text-red-700"
                disabled={isPending}
              >
                Block this user
              </button>
            </form>
          </div>
        </SideDrawer>
      )}

      {shareItem && (
        <Sheet
          title={`Share ${shareItem.title}`}
          onClose={() => {
            setShareItem(null)
            setShareRecipients(new Set())
          }}
        >
          <div className="p-6 sm:p-9">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#d8704b]">
              Share product
            </p>
            <div className="mt-4 flex items-center gap-4 rounded-xl bg-[#f4efe5] p-3">
              <div className="relative size-20 overflow-hidden rounded-lg bg-[#e7decf]">
                {shareItem.images[0] ? (
                  <Image
                    src={shareItem.images[0].url}
                    alt={shareItem.images[0].alt}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                ) : (
                  <EmptyImage title={shareItem.title} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-serif text-2xl">{shareItem.title}</h2>
                <p className="mt-1 text-sm font-bold">RM {shareItem.price}</p>
                <p className="mt-1 truncate text-[10px] text-[#718078]">{shareItem.location}</p>
              </div>
            </div>

            <label className="mt-5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#52705e]">
              Product link
              <div className="mt-2 flex gap-2">
                <input
                  className="min-w-0 flex-1 rounded-xl border border-[#18392f]/12 bg-white px-3 text-[10px] text-[#52705e]"
                  readOnly
                  value={productShareURL(shareItem)}
                />
                <button
                  type="button"
                  className="rounded-xl bg-[#18392f] px-4 text-xs font-bold normal-case tracking-normal text-white"
                  onClick={() => copyProductLink(shareItem)}
                >
                  Copy
                </button>
              </div>
            </label>

            <div className="mt-6">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold">Send to NextHand users</p>
                <span className="text-[10px] text-[#718078]">{shareRecipients.size} selected</span>
              </div>
              <div className="mt-3 grid max-h-64 gap-2 overflow-y-auto">
                {shareUsers.map((user) => {
                  const checked = shareRecipients.has(user.id)
                  return (
                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                        checked ? 'border-[#d8704b] bg-[#d8704b]/8' : 'border-[#18392f]/10 bg-white'
                      }`}
                      key={user.id}
                    >
                      <input
                        type="checkbox"
                        className="accent-[#d8704b]"
                        checked={checked}
                        onChange={() =>
                          setShareRecipients((current) => {
                            const next = new Set(current)
                            if (next.has(user.id)) next.delete(user.id)
                            else next.add(user.id)
                            return next
                          })
                        }
                      />
                      <span className="grid size-9 place-items-center rounded-full bg-[#efb856] text-xs font-extrabold">
                        {user.displayName[0]}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block text-xs">{user.displayName}</strong>
                        <span className="block text-[10px] text-[#718078]">
                          @{user.username} · {user.location}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
            <button
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d8704b] text-sm font-bold text-white"
              onClick={deliverProductShare}
            >
              <Icon name="send" className="size-4" />
              Deliver product
            </button>
          </div>
        </Sheet>
      )}

      {panel === 'auth' && (
        <Sheet title="Account" onClose={() => setPanel(null)}>
          <div className="p-6 sm:p-10">
            <Image
              src="/nexthand-logo.png"
              alt="NextHand"
              width={640}
              height={389}
              unoptimized
              className="mb-3 h-10 w-auto object-contain"
            />
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#d8704b]">
              Your NextHand
            </p>
            <h2 className="mt-2 font-serif text-4xl">
              {authMode === 'login' ? 'Welcome back.' : 'Join the good loop.'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#52705e]">
              {authMode === 'login'
                ? 'Sign in to save, offer, message, and sell.'
                : 'Create an account to start buying and selling safely.'}
            </p>
            <form
              className="mt-7 grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)
                startTransition(async () => {
                  const result = await (authMode === 'login'
                    ? loginAction(data)
                    : signupAction(data))
                  setAuthResult(result)
                  if (result.ok) {
                    if (result.user) {
                      setCurrentUser(result.user)
                      setSellerApproved(result.sellerApproved === true)
                      setExplicitlySignedOut(false)
                      window.localStorage.removeItem('nexthand-explicit-signout')
                    }
                    if (
                      result.user?.studentVerificationRequired &&
                      result.user.verificationStatus !== 'verified'
                    ) {
                      setVerificationStep('provider')
                      setVerificationResult(null)
                      setPanel('verify')
                    } else {
                      setPanel(null)
                    }
                    router.refresh()
                  }
                })
              }}
            >
              {authMode === 'signup' && (
                <>
                  <label className="grid gap-1.5 text-xs font-bold">
                    Full name
                    <input
                      aria-describedby="displayName-error"
                      aria-invalid={Boolean(authResult?.fieldErrors?.displayName)}
                      className={authFieldClass('displayName')}
                      name="displayName"
                      placeholder="Your name"
                    />
                    {authResult?.fieldErrors?.displayName && (
                      <span
                        id="displayName-error"
                        className="text-[11px] font-semibold text-red-700"
                      >
                        {authResult.fieldErrors.displayName}
                      </span>
                    )}
                  </label>
                  <label className="grid gap-1.5 text-xs font-bold">
                    Username
                    <input
                      aria-describedby="username-error"
                      aria-invalid={Boolean(authResult?.fieldErrors?.username)}
                      className={authFieldClass('username')}
                      name="username"
                      placeholder="Choose a username"
                    />
                    {authResult?.fieldErrors?.username && (
                      <span id="username-error" className="text-[11px] font-semibold text-red-700">
                        {authResult.fieldErrors.username}
                      </span>
                    )}
                  </label>
                </>
              )}
              <label className="grid gap-1.5 text-xs font-bold">
                Email address
                <input
                  aria-describedby="email-error"
                  aria-invalid={Boolean(authResult?.fieldErrors?.email)}
                  className={authFieldClass('email')}
                  name="email"
                  type="email"
                  placeholder="name@example.com"
                  defaultValue={authMode === 'login' ? 'maya@nexthand.demo' : ''}
                />
                {authResult?.fieldErrors?.email && (
                  <span id="email-error" className="text-[11px] font-semibold text-red-700">
                    {authResult.fieldErrors.email}
                  </span>
                )}
              </label>
              <label className="grid gap-1.5 text-xs font-bold">
                Password
                <input
                  aria-describedby="password-error"
                  aria-invalid={Boolean(authResult?.fieldErrors?.password)}
                  className={authFieldClass('password')}
                  name="password"
                  type="password"
                  placeholder="At least 8 characters"
                  defaultValue={authMode === 'login' ? 'NextHand2026!' : ''}
                />
                {authResult?.fieldErrors?.password && (
                  <span id="password-error" className="text-[11px] font-semibold text-red-700">
                    {authResult.fieldErrors.password}
                  </span>
                )}
              </label>
              {authResult && (
                <p
                  className={`rounded-lg px-3 py-2 text-xs ${authResult.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}
                >
                  {authResult.message}
                </p>
              )}
              <button
                disabled={isPending}
                className="mt-2 min-h-12 rounded-xl bg-[#18392f] text-sm font-bold text-white disabled:opacity-60"
              >
                {isPending ? 'One moment…' : authMode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            <button
              className="mt-5 w-full text-xs font-bold text-[#d8704b]"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'signup' : 'login')
                setAuthResult(null)
              }}
            >
              {authMode === 'login'
                ? 'New here? Create an account'
                : 'Already have an account? Sign in'}
            </button>
            {authMode === 'login' && (
              <p className="mt-6 rounded-xl bg-[#f4efe5] p-3 text-[10px] leading-5 text-[#52705e]">
                A demo account is prefilled so you can explore selling, favorites, offers, and
                account tools immediately.
              </p>
            )}
          </div>
        </Sheet>
      )}

      {panel === 'seller' && currentUser && (
        <Sheet title="Register seller identity" onClose={() => setPanel(null)} wide>
          {sellerJustApproved ? (
            <div className="grid min-h-[34rem] place-items-center bg-[#18392f] p-7 text-center text-white sm:p-12">
              <div className="max-w-xl">
                <Image
                  src="/nexthand-logo-badge.png"
                  alt="NextHand"
                  width={512}
                  height={512}
                  unoptimized
                  className="mx-auto size-16 rounded-2xl shadow-lg"
                />
                <p className="mt-7 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#efb856]">
                  Seller identity approved
                </p>
                <h2 className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">
                  Congratulations, you are allowed to start selling items on NextHand.
                </h2>
                <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-white/65">
                  Your prototype seller profile is active. Close this message, then click Sell again
                  whenever you are ready to create and publish your first marketplace listing.
                </p>
                <button
                  className="mt-8 min-h-12 rounded-xl bg-[#d8704b] px-8 text-sm font-bold text-white"
                  onClick={() => setPanel(null)}
                >
                  Got it
                </button>
              </div>
            </div>
          ) : (
            <div className="grid md:grid-cols-[0.75fr_1.25fr]">
              <div className="bg-[#18392f] p-7 text-white sm:p-10">
                <span className="inline-flex rounded-full bg-[#efb856] px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#18392f]">
                  Seller identity application
                </span>
                <h2 className="mt-6 font-serif text-4xl leading-none">
                  Selling requires a trusted identity.
                </h2>
                <p className="mt-4 text-sm leading-7 text-white/65">
                  Normal accounts can browse, save, chat, and buy. Before listing products, provide
                  your selling experience and proof that you own or have sold similar items. Your
                  application is saved to your marketplace seller profile for approval.
                </p>
                <div className="mt-7 grid gap-3 text-xs text-white/75">
                  <p>1. Tell us about your selling experience</p>
                  <p>2. Select the categories you understand</p>
                  <p>3. Describe or upload seller proof</p>
                  <p>4. Accept marketplace selling policies</p>
                </div>
                <p className="mt-7 rounded-xl border border-white/15 p-3 text-[10px] leading-5 text-white/55">
                  Prototype review is completed instantly. A production version would use manual or
                  supported identity verification.
                </p>
              </div>
              <form
                className="grid gap-4 p-6 sm:p-9"
                onSubmit={async (event) => {
                  event.preventDefault()
                  const data = new FormData(event.currentTarget)
                  const proofImage = data.get('proofImage')
                  if (proofImage instanceof File && proofImage.size > 0) {
                    setPreparingPhotos(true)
                    try {
                      const preparedProof = await compressListingImage(proofImage)
                      data.set('proofImage', preparedProof)
                    } catch {
                      setPreparingPhotos(false)
                      setToast('The proof image could not be prepared. Try a JPG or PNG image.')
                      window.setTimeout(() => setToast(''), 3200)
                      return
                    }
                    setPreparingPhotos(false)
                  }
                  startTransition(async () => {
                    const result = await submitSellerIdentityAction(data)
                    finish(result)
                    if (result.ok && result.sellerApproved) {
                      setSellerApproved(true)
                      setSellerJustApproved(true)
                    }
                  })
                }}
              >
                <label className="grid gap-1.5 text-xs font-bold">
                  Seller or shop name
                  <input
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                    name="sellerName"
                    defaultValue={currentUser.displayName}
                    required
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1.5 text-xs font-bold">
                    Selling experience
                    <select
                      className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                      name="experience"
                    >
                      <option value="first-time">First-time seller</option>
                      <option value="occasional">Occasional seller</option>
                      <option value="experienced">Experienced seller</option>
                      <option value="business">Small business</option>
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-bold">
                    Years selling
                    <input
                      className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                      name="yearsSelling"
                      type="number"
                      min="0"
                      defaultValue="0"
                    />
                  </label>
                </div>
                <fieldset>
                  <legend className="text-xs font-bold">Categories you plan to sell</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(categoryLabels)
                      .filter(([value]) => value !== 'all')
                      .map(([value, label]) => (
                        <label
                          className="flex items-center gap-2 rounded-lg bg-[#f4efe5] p-2 text-[10px]"
                          key={value}
                        >
                          <input
                            type="checkbox"
                            name="categories"
                            value={value}
                            className="accent-[#d8704b]"
                          />
                          {label}
                        </label>
                      ))}
                  </div>
                </fieldset>
                <label className="grid gap-1.5 text-xs font-bold">
                  Your selling experience and motivation
                  <textarea
                    className="rounded-xl border border-[#18392f]/12 p-3 text-sm"
                    name="sellingStory"
                    rows={4}
                    placeholder="Tell us what you have sold before, or why you want to start…"
                    required
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold">
                  Proof of selling or item ownership
                  <textarea
                    className="rounded-xl border border-[#18392f]/12 p-3 text-sm"
                    name="proofDescription"
                    rows={3}
                    placeholder="Describe receipts, previous listings, owned inventory, or other proof…"
                    required
                  />
                </label>
                <label className="grid rounded-xl border border-dashed border-[#18392f]/20 p-4 text-center text-xs font-bold">
                  Optional proof image
                  <input
                    className="mt-2 text-[10px] font-normal"
                    name="proofImage"
                    type="file"
                    accept="image/*"
                  />
                </label>
                <label className="flex items-start gap-3 text-xs leading-5 text-[#52705e]">
                  <input
                    className="mt-1 accent-[#d8704b]"
                    type="checkbox"
                    name="policiesAccepted"
                    value="true"
                    required
                  />
                  I confirm the information is accurate and agree to list only authentic items I am
                  allowed to sell.
                </label>
                <button
                  disabled={isPending || preparingPhotos}
                  className="min-h-12 rounded-xl bg-[#d8704b] text-sm font-bold text-white disabled:opacity-60"
                >
                  {preparingPhotos
                    ? 'Preparing proof…'
                    : isPending
                      ? 'Reviewing…'
                      : 'Submit seller identity'}
                </button>
              </form>
            </div>
          )}
        </Sheet>
      )}

      {panel === 'sell' && (
        <Sheet
          title={editing ? 'Edit listing' : 'Create listing'}
          onClose={() => {
            setPanel(null)
            setEditing(null)
            setAiPhotoFiles(null)
            setAiSuggestion(null)
            setAiError('')
          }}
          wide
        >
          <div className="grid md:grid-cols-[0.72fr_1.28fr]">
            <div className="bg-[#18392f] p-7 text-white sm:p-10">
              <span className="grid size-12 place-items-center rounded-xl bg-[#efb856] text-[#18392f]">
                <Icon name="spark" />
              </span>
              <h2 className="mt-6 font-serif text-4xl leading-none">
                {editing ? 'Keep it current.' : 'Give it a next chapter.'}
              </h2>
              <p className="mt-4 text-sm leading-7 text-white/65">
                {editing
                  ? 'Update the details buyers need to make a confident choice.'
                  : 'Clear photos and honest details help good things find the right next owner.'}
              </p>
              <div className="mt-8 rounded-xl border border-white/15 p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#efb856]">
                  Smart price guide
                </p>
                <p className="mt-2 font-serif text-3xl">
                  RM {suggestion.low}–RM {suggestion.high}
                </p>
                <p className="mt-1 text-[10px] text-white/55">
                  Uses condition, demand, age, original price, and category
                </p>
              </div>
            </div>
            <form
              id="listing-form"
              className="grid gap-4 p-6 sm:p-9"
              onSubmit={async (event) => {
                event.preventDefault()
                const form = event.currentTarget
                let data = new FormData(form)
                if (!editing) {
                  setPreparingPhotos(true)
                  try {
                    data = await prepareListingPhotos(data)
                  } catch {
                    setPreparingPhotos(false)
                    setToast('A photo could not be prepared. Try a JPG or PNG image.')
                    window.setTimeout(() => setToast(''), 3200)
                    return
                  }
                  setPreparingPhotos(false)
                }
                startTransition(async () => {
                  const result = editing
                    ? await manageListingAction(data)
                    : await createListingAction(data)
                  finish(result, result.ok)
                  if (result.ok) {
                    setEditing(null)
                    setAiPhotoFiles(null)
                    setAiSuggestion(null)
                    setAiError('')
                  }
                })
              }}
            >
              {editing && (
                <>
                  <input type="hidden" name="listingId" value={editing.id} />
                  <input type="hidden" name="intent" value="edit" />
                </>
              )}
              <input type="hidden" name="aiAssisted" value={aiSuggestion ? 'true' : 'false'} />
              <input type="hidden" name="aiSuggestedLow" value={aiSuggestion?.priceLow ?? ''} />
              <input type="hidden" name="aiSuggestedHigh" value={aiSuggestion?.priceHigh ?? ''} />
              <label className="grid gap-1.5 text-xs font-bold">
                Title
                <input
                  id="listing-title"
                  name="title"
                  defaultValue={editing?.title}
                  className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm font-medium outline-none focus:border-[#d8704b]"
                  placeholder="e.g. Vintage leather tote"
                  required
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1.5 text-xs font-bold">
                  Category
                  <select
                    id="listing-category"
                    name="category"
                    defaultValue={editing?.category ?? 'fashion'}
                    onChange={(event) => updateSuggestionFromForm(event.currentTarget.form!)}
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                  >
                    {Object.entries(categoryLabels)
                      .filter(([value]) => value !== 'all')
                      .map(([value, label]) => (
                        <option value={value} key={value}>
                          {label}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs font-bold">
                  Condition
                  <select
                    id="listing-condition"
                    name="condition"
                    defaultValue={editing?.condition ?? 'good'}
                    onChange={(event) => updateSuggestionFromForm(event.currentTarget.form!)}
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                  >
                    {Object.entries(conditionLabels)
                      .filter(([value]) => value !== 'all')
                      .map(([value, label]) => (
                        <option value={value} key={value}>
                          {label}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <label className="grid gap-1.5 text-xs font-bold">
                Brand
                <input
                  id="listing-brand"
                  name="brand"
                  className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                  placeholder="Optional brand"
                />
              </label>
              <div className="grid grid-cols-3 gap-3">
                <label className="grid gap-1.5 text-xs font-bold">
                  Original price
                  <input
                    id="listing-original-price"
                    name="originalPrice"
                    defaultValue={editing?.originalPrice || ''}
                    type="number"
                    min="0"
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                    placeholder="RM"
                    onChange={(event) => updateSuggestionFromForm(event.currentTarget.form!)}
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold">
                  Age in months
                  <input
                    id="listing-age-months"
                    name="productAgeMonths"
                    defaultValue={editing?.productAgeMonths || ''}
                    type="number"
                    min="0"
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                    onChange={(event) => updateSuggestionFromForm(event.currentTarget.form!)}
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold">
                  Demand
                  <select
                    id="listing-demand"
                    name="demandLevel"
                    defaultValue={editing?.demandLevel ?? 'medium'}
                    className="h-11 rounded-xl border border-[#18392f]/12 px-2 text-xs outline-none"
                    onChange={(event) => updateSuggestionFromForm(event.currentTarget.form!)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1.5 text-xs font-bold">
                  Price (RM)
                  <input
                    id="listing-price"
                    name="price"
                    defaultValue={editing?.price}
                    type="number"
                    min="1"
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                    required
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold">
                  Location
                  <input
                    name="location"
                    defaultValue={editing?.location ?? currentUser?.location}
                    className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm outline-none"
                    placeholder="City, state"
                    required={!editing}
                  />
                </label>
              </div>
              <label className="grid gap-1.5 text-xs font-bold">
                Description
                <textarea
                  id="listing-description"
                  name="description"
                  defaultValue={editing?.description}
                  rows={5}
                  className="rounded-xl border border-[#18392f]/12 p-3 text-sm leading-6 outline-none"
                  placeholder="Describe the item, fit, flaws, and what is included…"
                  required
                />
              </label>
              {!editing && (
                <div className="grid gap-3 rounded-xl border border-dashed border-[#18392f]/25 bg-[#f4efe5] p-4">
                  <label className="grid min-h-32 cursor-pointer place-items-center rounded-xl border border-[#18392f]/12 bg-white p-4 text-center transition hover:border-[#d8704b] hover:bg-[#fffaf2]">
                    {aiPhotoPreviews.length > 0 ? (
                      <div className="grid w-full justify-items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800">
                          ✓ {aiPhotoPreviews.length}{' '}
                          {aiPhotoPreviews.length === 1 ? 'photo' : 'photos'} attached
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          {aiPhotoPreviews.map((preview, index) => (
                            <span
                              key={`${preview.name}-${index}`}
                              className="relative size-16 overflow-hidden rounded-lg border border-[#18392f]/15 bg-[#f4efe5] shadow-sm"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={preview.url}
                                alt={preview.name}
                                className="size-full object-cover"
                              />
                              {index === 0 && (
                                <span className="absolute inset-x-0 bottom-0 bg-[#18392f]/80 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white">
                                  Cover
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                        <span className="text-[10px] font-normal text-[#718078]">
                          Click here to change photos (up to 8 images)
                        </span>
                      </div>
                    ) : (
                      <>
                        <span className="grid size-10 place-items-center rounded-full bg-[#efb856]/30 text-[#18392f]">
                          <Icon name="plus" className="size-5" />
                        </span>
                        <span className="mt-2 text-sm font-extrabold">Add photos</span>
                        <span className="mt-1 text-[10px] font-normal text-[#718078]">
                          Click here to choose up to 8 images
                        </span>
                      </>
                    )}
                    <input
                      className="sr-only"
                      name="images"
                      type="file"
                      accept="image/*"
                      multiple
                      required
                      onChange={(event) => {
                        setAiPhotoFiles(event.target.files)
                        setAiSuggestion(null)
                        setAiError('')
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!aiPhotoFiles?.length || aiAnalyzing || preparingPhotos}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#18392f] px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
                    onClick={() => {
                      const form = document.getElementById('listing-form') as HTMLFormElement | null
                      void analyzeListingPhoto(aiPhotoFiles, form)
                    }}
                  >
                    <Icon name="spark" className="size-4" />
                    {aiAnalyzing ? 'Analyzing first photo…' : 'Analyze first photo with AI'}
                  </button>
                </div>
              )}
              {!editing && (aiAnalyzing || aiSuggestion || aiError) && (
                <div className="rounded-xl border border-[#d8704b]/25 bg-[#d8704b]/8 p-4">
                  <div className="flex items-center gap-2">
                    <Icon name="spark" className="size-4 text-[#d8704b]" />
                    <p className="text-xs font-extrabold">AI product and market analysis</p>
                    <span className="ml-auto rounded-full bg-[#18392f] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white">
                      {aiSuggestion?.source === 'gemini'
                        ? aiSuggestion.searchGrounded
                          ? 'Market researched'
                          : 'AI-assisted'
                        : aiSuggestion?.source === 'deepseek'
                          ? aiSuggestion.searchGrounded
                            ? 'Market researched'
                            : 'AI-assisted'
                          : aiSuggestion?.source === 'local-fallback'
                            ? 'Quick draft'
                            : 'Analysing'}
                    </span>
                  </div>
                  {aiAnalyzing ? (
                    <p className="mt-3 text-xs text-[#52705e]">
                      Analysing visual clues, identifying the product, then researching Malaysian
                      retail and second-hand prices…
                    </p>
                  ) : aiError ? (
                    <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{aiError}</p>
                  ) : (
                    aiSuggestion && (
                      <>
                        <dl className="mt-3 grid gap-1 text-[10px] text-[#52705e]">
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Title: </dt>
                            <dd className="inline">{aiSuggestion.title}</dd>
                          </div>
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Market research: </dt>
                            <dd className="inline">
                              {aiSuggestion.searchGrounded
                                ? aiSuggestion.researchSummary ||
                                  `${aiSuggestion.marketSources.length} live references checked.`
                                : 'No live references available; this is an AI estimate.'}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Category: </dt>
                            <dd className="inline">{categoryLabels[aiSuggestion.category]}</dd>
                          </div>
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Condition: </dt>
                            <dd className="inline">
                              {conditionLabels[aiSuggestion.condition] ?? aiSuggestion.condition}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Brand / model: </dt>
                            <dd className="inline">
                              {[aiSuggestion.brand, aiSuggestion.modelName]
                                .filter(Boolean)
                                .join(' · ') || 'Not visible'}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Original price: </dt>
                            <dd className="inline">
                              RM {aiSuggestion.originalPrice || 150} · {aiSuggestion.ageMonths || 6}{' '}
                              months old · {aiSuggestion.demand || 'Medium'} demand
                            </dd>
                          </div>
                          {aiSuggestion.keySpecs && (
                            <div>
                              <dt className="inline font-bold text-[#18392f]">
                                Key specifications:{' '}
                              </dt>
                              <dd className="inline">{aiSuggestion.keySpecs}</dd>
                            </div>
                          )}
                          <div>
                            <dt className="inline font-bold text-[#18392f]">Suggested price: </dt>
                            <dd className="inline">
                              RM {aiSuggestion.priceLow}–RM {aiSuggestion.priceHigh}.{' '}
                              {aiSuggestion.priceReason}
                            </dd>
                          </div>
                          <div>
                            <dt className="inline font-bold text-[#18392f]">
                              Local vision detected:{' '}
                            </dt>
                            <dd className="inline">
                              {aiSuggestion.visualLabels
                                .slice(0, 3)
                                .map(
                                  (label) =>
                                    `${label.className} ${Math.round(label.probability * 100)}%`,
                                )
                                .join(' · ')}
                            </dd>
                          </div>
                        </dl>
                        {aiSuggestion.marketSources.length > 0 && (
                          <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-[10px] leading-5 text-sky-900">
                            <strong>Market references:</strong>{' '}
                            {aiSuggestion.marketSources.map((source, index) => (
                              <span key={source.url}>
                                {index > 0 && ' · '}
                                <a
                                  className="font-bold underline underline-offset-2"
                                  href={source.url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {source.title}
                                </a>
                              </span>
                            ))}
                          </div>
                        )}
                        {aiSuggestion.missingDetails.length > 0 && (
                          <div className="mt-3 rounded-lg bg-[#efb856]/20 p-3 text-[10px] leading-5 text-[#6f4a0b]">
                            <strong>Before publishing:</strong>{' '}
                            {aiSuggestion.missingDetails.join(' · ')}
                          </div>
                        )}
                        {aiSuggestion.warning && (
                          <p className="mt-3 text-[10px] leading-5 text-[#8a5a0a]">
                            {aiSuggestion.warning}
                          </p>
                        )}
                        <button
                          type="button"
                          className="mt-3 text-xs font-bold text-[#d8704b]"
                          onClick={applyAISuggestion}
                        >
                          Reapply all Market World fields
                        </button>
                      </>
                    )
                  )}
                </div>
              )}
              <button
                disabled={isPending || preparingPhotos}
                className="min-h-12 rounded-xl bg-[#d8704b] text-sm font-bold text-white disabled:opacity-60"
              >
                {preparingPhotos
                  ? 'Preparing photos…'
                  : isPending
                    ? 'Saving…'
                    : editing
                      ? 'Save changes'
                      : 'Publish listing'}
              </button>
            </form>
          </div>
        </Sheet>
      )}

      {panel === 'account' && currentUser && (
        <Sheet title="Your account" onClose={() => setPanel(null)} wide>
          <div className="p-6 sm:p-9">
            <div className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-4 border-b border-[#18392f]/10 pb-6 pr-12 sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:items-center sm:pr-14">
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-[#efb856] font-serif text-2xl">
                {currentUser.displayName[0]}
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-2xl sm:text-3xl">{currentUser.displayName}</h2>
                <p className="text-xs text-[#718078]">
                  @{currentUser.username} · {currentUser.location || 'Add your location'}
                </p>
                {prototypeVerified ? (
                  <button className="mt-2" onClick={() => setPanel('verify')}>
                    <StudentVerifiedBadge />
                  </button>
                ) : (
                  <button
                    className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#efb856]/25 px-2.5 py-1 text-[9px] font-bold text-[#8a5a0a]"
                    onClick={() => setPanel('verify')}
                  >
                    <span className="size-1.5 rounded-full bg-[#efb856]" />
                    Not verified — start student check
                  </button>
                )}
                {prototypeVerified && (
                  <p className="mt-2 text-[10px] font-semibold text-[#52705e]">
                    {currentUser.rating
                      ? `${currentUser.rating.toFixed(1)} / 5 rating`
                      : 'No rating'}{' '}
                    · {currentUser.reviewCount} reviews · {currentUser.completedTransactionCount}{' '}
                    completed transactions
                  </p>
                )}
              </div>
              <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:justify-end">
                <button
                  className="rounded-lg border border-[#18392f]/15 px-3 py-2 text-xs font-bold"
                  onClick={() => setPanel('payments')}
                >
                  Payment methods
                </button>
                <button
                  className="rounded-lg border border-[#18392f]/15 px-3 py-2 text-xs font-bold"
                  onClick={() =>
                    startTransition(async () => {
                      const result = await logoutAction()
                      setCurrentUser(null)
                      setExplicitlySignedOut(true)
                      window.localStorage.setItem('nexthand-explicit-signout', 'true')
                      setPanel(null)
                      finish(result)
                    })
                  }
                >
                  Sign out
                </button>
              </div>
            </div>
            <details className="mt-6 rounded-xl border border-[#18392f]/10 p-4">
              <summary className="text-sm font-bold">Manage profile information</summary>
              <form
                className="mt-4 grid gap-3 sm:grid-cols-2"
                action={(data) => runAction(() => updateProfileAction(data))}
              >
                <label className="grid gap-1 text-[10px] font-bold">
                  Display name
                  <input
                    className="h-10 rounded-lg border border-[#18392f]/12 px-3 text-xs"
                    name="displayName"
                    defaultValue={currentUser.displayName}
                  />
                </label>
                <label className="grid gap-1 text-[10px] font-bold">
                  Location
                  <input
                    className="h-10 rounded-lg border border-[#18392f]/12 px-3 text-xs"
                    name="location"
                    defaultValue={currentUser.location}
                  />
                </label>
                <label className="grid gap-1 text-[10px] font-bold sm:col-span-2">
                  Bio
                  <textarea
                    className="rounded-lg border border-[#18392f]/12 p-3 text-xs"
                    name="bio"
                    defaultValue={currentUser.bio}
                    maxLength={240}
                  />
                </label>
                <button className="justify-self-start rounded-lg bg-[#18392f] px-4 py-2 text-[10px] font-bold text-white">
                  Save profile
                </button>
              </form>
            </details>
            <div className="mt-7 grid min-w-0 gap-7 lg:grid-cols-2">
              <section className="min-w-0">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold">Your listings</h3>
                  <button
                    className="text-xs font-bold text-[#d8704b]"
                    onClick={() => {
                      setEditing(null)
                      setPanel('sell')
                    }}
                  >
                    Add new
                  </button>
                </div>
                <div className="grid gap-2">
                  {myListings.length ? (
                    myListings.map((listing) => (
                      <div
                        className="flex min-w-0 gap-3 rounded-xl bg-[#f4efe5] p-3"
                        key={listing.id}
                      >
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-[#e7decf]">
                          {listing.images[0] && (
                            <Image
                              src={listing.images[0].url}
                              alt=""
                              fill
                              sizes="56px"
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold">{listing.title}</p>
                          <p className="mt-1 text-[10px] text-[#718078]">
                            RM {listing.price} ·{' '}
                            {listingStatusLabels[listing.status] ?? listing.status}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <button
                              className="text-[10px] font-bold text-[#d8704b]"
                              onClick={() => {
                                setEditing(listing)
                                setPanel('sell')
                              }}
                            >
                              Edit
                            </button>
                            <form action={(data) => runAction(() => manageListingAction(data))}>
                              <input type="hidden" name="listingId" value={listing.id} />
                              <input
                                type="hidden"
                                name="intent"
                                value={listing.status === 'paused' ? 'resume' : 'pause'}
                              />
                              <button className="text-[10px] font-bold">
                                {listing.status === 'paused' ? 'Resume' : 'Pause'}
                              </button>
                            </form>
                            <form action={(data) => runAction(() => manageListingAction(data))}>
                              <input type="hidden" name="listingId" value={listing.id} />
                              <input type="hidden" name="intent" value="delete" />
                              <button className="text-[10px] font-bold text-red-700">Delete</button>
                            </form>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl border border-dashed border-[#18392f]/15 p-6 text-center text-xs text-[#718078]">
                      You have not listed anything yet.
                    </p>
                  )}
                </div>
              </section>
              <section className="min-w-0">
                <h3 className="mb-3 text-sm font-bold">Purchase & sale history</h3>
                <div className="grid gap-2">
                  {transactions.length ? (
                    transactions.map((transaction) => {
                      const isSeller =
                        transaction.role === 'seller' ||
                        (transaction.role !== 'buyer' &&
                          myListings.some((listing) => listing.title === transaction.listingTitle))

                      return (
                        <div className="rounded-xl bg-[#f4efe5] p-3" key={transaction.id}>
                          <div className="flex justify-between gap-3">
                            <p className="text-xs font-bold">{transaction.listingTitle}</p>
                            <strong className="font-serif text-lg">RM {transaction.price}</strong>
                          </div>
                          <p className="mt-1 text-[10px] capitalize text-[#718078]">
                            {transaction.status} · {transaction.fulfilment}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-[#18392f]/10 px-2 py-1 text-[8px] font-bold uppercase text-[#18392f]">
                              {isSeller ? 'Sold by you' : 'Purchased'}
                            </span>
                            <span className="rounded-full bg-emerald-100 px-2 py-1 text-[8px] font-bold uppercase text-emerald-800">
                              Payment {transaction.paymentStatus}
                            </span>
                            {transaction.trackingNumber && (
                              <span className="rounded-full bg-white px-2 py-1 text-[8px] font-bold">
                                Tracking {transaction.trackingNumber}
                              </span>
                            )}
                            {transaction.buyerConfirmedReceipt && (
                              <span className="rounded-full bg-[#efb856]/30 px-2 py-1 text-[8px] font-bold">
                                Receipt confirmed
                              </span>
                            )}
                          </div>

                          {transaction.status !== 'completed' ? (
                            isSeller ? (
                              <details className="mt-2">
                                <summary className="text-[10px] font-bold text-[#d8704b]">
                                  Update delivery or pickup
                                </summary>
                                <form
                                  className="mt-2 grid grid-cols-2 gap-2"
                                  action={(data) => runAction(() => updateTransactionAction(data))}
                                >
                                  <input
                                    type="hidden"
                                    name="transactionId"
                                    value={transaction.id}
                                  />
                                  <select
                                    className="rounded-lg bg-white px-2 py-2 text-[10px]"
                                    name="status"
                                    defaultValue={transaction.status}
                                  >
                                    <option value="scheduled">Scheduled</option>
                                    <option value="in-transit">In transit</option>
                                    <option value="cancelled">Cancelled</option>
                                  </select>
                                  <input
                                    className="rounded-lg bg-white px-2 py-2 text-[10px]"
                                    name="courierService"
                                    defaultValue={transaction.courierService}
                                    placeholder="Courier service"
                                  />
                                  <input
                                    className="rounded-lg bg-white px-2 py-2 text-[10px]"
                                    name="trackingNumber"
                                    defaultValue={transaction.trackingNumber}
                                    placeholder="Tracking number"
                                  />
                                  <input
                                    className="rounded-lg bg-white px-2 py-2 text-[10px]"
                                    name="pickupDetails"
                                    defaultValue={transaction.pickupDetails}
                                    placeholder="Pickup place/time"
                                  />
                                  <input
                                    className="col-span-2 rounded-lg bg-white px-2 py-2 text-[10px]"
                                    name="trackingNote"
                                    defaultValue={transaction.trackingNote}
                                    placeholder="Latest handover update"
                                  />
                                  <p className="col-span-2 text-[9px] text-[#718078]">
                                    Order completes once the buyer confirms receipt.
                                  </p>
                                  <button className="col-span-2 justify-self-start text-[10px] font-bold text-[#d8704b]">
                                    Save handover details
                                  </button>
                                </form>
                              </details>
                            ) : (
                              <details className="mt-2">
                                <summary className="text-[10px] font-bold text-[#d8704b]">
                                  View handover &amp; confirm receipt
                                </summary>
                                <div className="mt-2 grid gap-1.5 rounded-lg bg-white p-2.5 text-[10px] text-[#52705e]">
                                  {transaction.courierService && (
                                    <p>
                                      <strong className="text-[#18392f]">Courier:</strong>{' '}
                                      {transaction.courierService}
                                    </p>
                                  )}
                                  {transaction.trackingNumber && (
                                    <p>
                                      <strong className="text-[#18392f]">Tracking no.:</strong>{' '}
                                      {transaction.trackingNumber}
                                    </p>
                                  )}
                                  {transaction.pickupDetails && (
                                    <p>
                                      <strong className="text-[#18392f]">Pickup / meetup:</strong>{' '}
                                      {transaction.pickupDetails}
                                    </p>
                                  )}
                                  {transaction.trackingNote && (
                                    <p>
                                      <strong className="text-[#18392f]">Latest update:</strong>{' '}
                                      {transaction.trackingNote}
                                    </p>
                                  )}
                                  {!transaction.courierService &&
                                    !transaction.trackingNumber &&
                                    !transaction.pickupDetails &&
                                    !transaction.trackingNote && (
                                      <p className="text-[#718078]">
                                        Waiting for the seller to provide delivery or meetup
                                        details.
                                      </p>
                                    )}
                                </div>
                                <form
                                  className="mt-2 grid gap-2"
                                  action={(data) => runAction(() => updateTransactionAction(data))}
                                >
                                  <input
                                    type="hidden"
                                    name="transactionId"
                                    value={transaction.id}
                                  />
                                  <input type="hidden" name="status" value="completed" />
                                  <input
                                    type="hidden"
                                    name="courierService"
                                    value={transaction.courierService}
                                  />
                                  <input
                                    type="hidden"
                                    name="trackingNumber"
                                    value={transaction.trackingNumber}
                                  />
                                  <input
                                    type="hidden"
                                    name="pickupDetails"
                                    value={transaction.pickupDetails}
                                  />
                                  <input
                                    type="hidden"
                                    name="trackingNote"
                                    value={transaction.trackingNote}
                                  />
                                  <label className="flex items-center gap-2 text-[9px]">
                                    <input
                                      type="checkbox"
                                      name="confirmReceipt"
                                      value="true"
                                      required
                                    />
                                    I confirm that I have received this item
                                  </label>
                                  <button className="justify-self-start rounded-lg bg-[#18392f] px-3 py-1.5 text-[10px] font-bold text-white">
                                    Confirm item received
                                  </button>
                                </form>
                              </details>
                            )
                          ) : (
                            <details className="mt-2">
                              <summary className="text-[10px] font-bold text-[#d8704b]">
                                Leave a review
                              </summary>
                              <form
                                className="mt-2 grid gap-2"
                                action={(data) => runAction(() => submitReviewAction(data))}
                              >
                                <input type="hidden" name="transactionId" value={transaction.id} />
                                <select
                                  className="rounded-lg bg-white p-2 text-[10px]"
                                  name="rating"
                                >
                                  <option value="5">5 — Excellent</option>
                                  <option value="4">4 — Good</option>
                                  <option value="3">3 — Okay</option>
                                  <option value="2">2 — Poor</option>
                                  <option value="1">1 — Very poor</option>
                                </select>
                                <textarea
                                  className="rounded-lg bg-white p-2 text-[10px]"
                                  name="comment"
                                  placeholder="Share your experience"
                                />
                                <button className="justify-self-start text-[10px] font-bold">
                                  Publish review
                                </button>
                              </form>
                            </details>
                          )}
                        </div>
                      )
                    })
                  ) : (
                    <p className="rounded-xl border border-dashed border-[#18392f]/15 p-6 text-center text-xs text-[#718078]">
                      Completed purchases and sales will appear here.
                    </p>
                  )}
                </div>
              </section>
            </div>
          </div>
        </Sheet>
      )}

      {panel === 'payments' && currentUser && (
        <Sheet title="Payment methods" onClose={() => setPanel('account')}>
          <div className="p-7 sm:p-10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#d8704b]">
              Prototype preferences
            </p>
            <h2 className="mt-2 font-serif text-4xl">How would you like to pay?</h2>
            <p className="mt-3 text-sm leading-6 text-[#52705e]">
              Select the methods shown during prototype checkout. No account details or real payment
              credentials are stored.
            </p>
            <form
              className="mt-6 grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                const data = new FormData(event.currentTarget)
                const methods = data.getAll('paymentMethods').map(String)
                startTransition(async () => {
                  const result = await updatePaymentMethodsAction(data)
                  if (result.ok) {
                    setCurrentUser((current) =>
                      current ? { ...current, paymentMethods: methods } : current,
                    )
                  }
                  finish(result)
                })
              }}
            >
              {[
                ['online-banking', 'Online banking', 'FPX-style bank selection preview'],
                ['card', 'Credit / debit card', 'Prototype card details page'],
                ['cash', 'Physical meeting (cash)', 'Pay when buyer and seller meet'],
                ['tng-ewallet', 'Touch ‘n Go eWallet', 'E-wallet confirmation preview'],
              ].map(([value, label, description]) => (
                <label
                  className="flex cursor-pointer items-center gap-4 rounded-xl border border-[#18392f]/10 bg-white p-4"
                  key={value}
                >
                  <input
                    type="checkbox"
                    name="paymentMethods"
                    value={value}
                    defaultChecked={currentUser.paymentMethods.includes(value)}
                    className="accent-[#d8704b]"
                  />
                  <span className="grid size-10 place-items-center rounded-xl bg-[#f4efe5]">
                    <Icon name={value === 'cash' ? 'user' : 'shop'} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-xs">{label}</strong>
                    <span className="mt-1 block text-[10px] text-[#718078]">{description}</span>
                  </span>
                </label>
              ))}
              <button className="mt-2 min-h-12 rounded-xl bg-[#18392f] text-sm font-bold text-white">
                Save payment methods
              </button>
            </form>
          </div>
        </Sheet>
      )}

      {panel === 'saved' && currentUser && (
        <SideDrawer title="Saved products" onClose={() => setPanel(null)}>
          <div className="p-5">
            <p className="mb-4 text-xs text-[#718078]">Products you saved for future viewing.</p>
            <div className="grid gap-3">
              {listings.filter((listing) => saved.has(listing.id)).length ? (
                listings
                  .filter((listing) => saved.has(listing.id))
                  .map((listing) => (
                    <button
                      className="flex items-center gap-3 rounded-xl bg-[#f4efe5] p-3 text-left"
                      key={listing.id}
                      onClick={() => {
                        setPanel(null)
                        setSelected(listing)
                      }}
                    >
                      <span className="relative size-16 overflow-hidden rounded-lg bg-[#e7decf]">
                        {listing.images[0] && (
                          <Image
                            src={listing.images[0].url}
                            alt={listing.images[0].alt}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-xs">{listing.title}</strong>
                        <span className="mt-1 block text-sm font-bold">RM {listing.price}</span>
                        <span
                          className={`mt-1 inline-flex rounded-full px-2 py-1 text-[8px] font-extrabold uppercase tracking-[0.08em] ${listingStatusClass(listing.status)}`}
                        >
                          {listingStatusLabels[listing.status] ?? listing.status}
                        </span>
                        <span className="mt-1 block truncate text-[10px] text-[#718078]">
                          {listing.location}
                        </span>
                      </span>
                      <Icon name="chevron" className="size-4" />
                    </button>
                  ))
              ) : (
                <div className="rounded-xl border border-dashed border-[#18392f]/15 p-10 text-center">
                  <Icon name="heart" className="mx-auto size-7 text-[#52705e]" />
                  <p className="mt-3 text-sm font-bold">No saved products yet</p>
                  <p className="mt-1 text-xs text-[#718078]">
                    Use the heart button to keep products here.
                  </p>
                </div>
              )}
            </div>
          </div>
        </SideDrawer>
      )}

      {panel === 'notifications' && currentUser && (
        <SideDrawer title="Notifications" onClose={() => setPanel(null)}>
          <div className="grid gap-2 p-5">
            {notifications.length ? (
              notifications.map((item) => (
                <div
                  className={`rounded-xl p-4 ${item.read ? 'bg-[#f4efe5]' : 'bg-[#efb856]/25'}`}
                  key={item.id}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold">{item.title}</p>
                    {!item.read && <span className="size-2 rounded-full bg-[#d8704b]" />}
                  </div>
                  <p className="mt-2 text-[10px] leading-5 text-[#52705e]">{item.body}</p>
                  <p className="mt-2 text-[9px] text-[#8a958f]">
                    {new Date(item.createdAt).toLocaleDateString('en-MY')}
                  </p>
                </div>
              ))
            ) : (
              <p className="p-8 text-center text-xs text-[#718078]">You are all caught up.</p>
            )}
          </div>
        </SideDrawer>
      )}

      {panel === 'inbox' && currentUser && (
        <SideDrawer title="Inbox" onClose={() => setPanel(null)}>
          <div className="p-6 sm:p-9">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#d8704b]">
              Messages
            </p>
            <h2 className="mt-2 font-serif text-4xl">Your conversations</h2>
            <div className="mt-6 grid gap-2">
              {conversations.length ? (
                conversations.map((conversation) => (
                  <button
                    className="flex items-center gap-3 rounded-xl bg-[#f4efe5] p-4 text-left"
                    key={conversation.id}
                    onClick={() => {
                      setActiveChat(conversation)
                      setChatReturnTo('inbox')
                      setPanel('chat')
                    }}
                  >
                    <span className="grid size-11 place-items-center rounded-full bg-[#52705e] text-sm font-bold text-white">
                      {conversation.participant[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block text-xs">{conversation.participant}</strong>
                      <span className="mt-1 block truncate text-[10px] text-[#718078]">
                        {conversation.listingTitle}
                      </span>
                    </span>
                    <Icon name="chevron" className="size-4" />
                  </button>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-[#18392f]/15 p-10 text-center">
                  <Icon name="message" className="mx-auto size-7 text-[#52705e]" />
                  <p className="mt-3 text-sm font-bold">No messages yet</p>
                  <p className="mt-1 text-xs text-[#718078]">
                    Ask a seller a question to start a conversation.
                  </p>
                  <button
                    className="mt-4 text-xs font-bold text-[#d8704b]"
                    onClick={() => {
                      setActiveChat({
                        id: 'prototype',
                        participant: 'Theo Green',
                        listingTitle: 'Mid-century lounge chair',
                        lastMessageAt: new Date().toISOString(),
                      })
                      setChatReturnTo('inbox')
                      setPanel('chat')
                    }}
                  >
                    Open prototype conversation
                  </button>
                </div>
              )}
            </div>
          </div>
        </SideDrawer>
      )}

      {panel === 'chat' && activeChat && (
        <SideDrawer
          title={`Chat with ${activeChat.participant}`}
          onClose={() => setPanel(chatReturnTo === 'inbox' ? 'inbox' : null)}
        >
          <div className="flex min-h-[34rem] flex-col p-6 sm:p-8">
            {chatReturnTo !== 'inbox' && (
              <button
                className="mb-4 flex items-center gap-2 self-start text-xs font-bold text-[#d8704b]"
                onClick={() => setPanel(null)}
              >
                <Icon name="chevron" className="size-3 rotate-180" />
                Back to {chatReturnTo === 'offer' ? 'offer details' : 'seller profile'}
              </button>
            )}
            <div className="border-b border-[#18392f]/10 pb-4">
              <p className="text-sm font-bold">{activeChat.participant}</p>
              <p className="mt-1 text-[10px] text-[#718078]">{activeChat.listingTitle}</p>
            </div>
            <div className="flex flex-1 flex-col justify-end gap-3 py-6">
              <div className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-[#18392f] px-4 py-3 text-xs leading-5 text-white">
                Hi! Is this still available, and would you consider an offer?
              </div>
              {chatMessages.map((message, index) => (
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-xs leading-5 ${
                    message.from === 'buyer'
                      ? 'self-end rounded-br-sm bg-[#18392f] text-white'
                      : 'rounded-bl-sm bg-[#f4efe5]'
                  }`}
                  key={`${message.from}-${index}`}
                >
                  {message.text}
                </div>
              ))}
            </div>
            <form
              className="flex gap-2 border-t border-[#18392f]/10 pt-4"
              onSubmit={(event) => {
                event.preventDefault()
                const input = event.currentTarget.elements.namedItem('chatText') as HTMLInputElement
                const value = input.value.trim()
                if (!value) return
                setChatMessages((current) => [...current, { from: 'buyer', text: value }])
                input.value = ''
                setToast('Prototype message sent.')
              }}
            >
              <input
                className="min-w-0 flex-1 rounded-xl border border-[#18392f]/12 px-4 text-xs outline-none"
                name="chatText"
                placeholder="Write a message or negotiate…"
              />
              <button
                className="grid size-11 place-items-center rounded-xl bg-[#d8704b] text-white"
                aria-label="Send message"
              >
                <Icon name="send" className="size-4" />
              </button>
            </form>
          </div>
        </SideDrawer>
      )}

      {reportingListing && (
        <SideDrawer title="Report listing" onClose={() => setReportingListing(null)}>
          <div className="p-5 sm:p-6">
            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-red-700">
                Help keep NextHand safe
              </p>
              <h2 className="mt-2 font-serif text-2xl text-[#18392f]">Report this listing</h2>
              <p className="mt-2 text-xs leading-5 text-[#718078]">
                Tell us what is wrong with this listing. Our safety team will review your report.
              </p>
            </div>
            <div className="mt-4 rounded-xl border border-[#18392f]/10 p-3">
              <p className="text-xs font-bold">{reportingListing.title}</p>
              <p className="mt-1 text-[10px] text-[#718078]">
                Listed by @{reportingListing.seller.username}
              </p>
            </div>
            <form
              className="mt-5 grid gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                if (!requireAccount()) return
                const data = new FormData(event.currentTarget)
                startTransition(async () => {
                  const result = await reportListingAction(data)
                  finish(result)
                  if (result.ok) setReportingListing(null)
                })
              }}
            >
              <input type="hidden" name="listingId" value={reportingListing.id} />
              <label className="grid gap-1.5 text-xs font-bold" htmlFor="listing-report-reason">
                Reason for reporting
                <select
                  id="listing-report-reason"
                  name="reason"
                  required
                  defaultValue="scam"
                  className="min-h-11 rounded-lg border border-[#18392f]/10 bg-[#f4efe5] px-3 text-xs font-normal outline-none focus:border-[#d8704b]"
                >
                  <option value="scam">Possible scam or misleading listing</option>
                  <option value="counterfeit">Counterfeit item</option>
                  <option value="prohibited">Prohibited item</option>
                  <option value="spam">Spam or duplicate listing</option>
                  <option value="other">Other concern</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-bold" htmlFor="listing-report-details">
                Additional details <span className="font-normal text-[#718078]">(optional)</span>
                <textarea
                  id="listing-report-details"
                  name="details"
                  maxLength={1000}
                  rows={4}
                  className="resize-y rounded-lg border border-[#18392f]/10 bg-white p-3 text-xs font-normal outline-none focus:border-[#d8704b]"
                  placeholder="Provide any details that may help our review."
                />
              </label>
              <div className="mt-1 flex gap-2">
                <button
                  type="button"
                  className="min-h-11 flex-1 rounded-xl border border-[#18392f]/15 text-xs font-bold"
                  onClick={() => setReportingListing(null)}
                >
                  Cancel
                </button>
                <button
                  disabled={isPending}
                  className="min-h-11 flex-1 rounded-xl bg-[#d8704b] px-3 text-xs font-bold text-white disabled:opacity-60"
                >
                  {isPending ? 'Submitting…' : 'Submit report'}
                </button>
              </div>
            </form>
          </div>
        </SideDrawer>
      )}

      {panel === 'verify' && currentUser && (
        <Sheet title="Account verification" onClose={() => setPanel('account')}>
          <div className="p-7 sm:p-10">
            <span className="inline-flex rounded-full bg-[#efb856]/25 px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#8a5a0a]">
              Private student verification
            </span>
            {verificationStep === 'intro' && (
              <>
                <h2 className="mt-4 font-serif text-4xl">Build trust with buyers.</h2>
                <p className="mt-3 text-sm leading-7 text-[#52705e]">
                  Confirm your current student status. Your student email and ID image are checked
                  for this request only and are not saved to your profile.
                </p>
                <div className="mt-6 grid gap-3">
                  {[
                    ['Email confirmed', 'Complete'],
                    ['Phone number', 'Complete'],
                    ['University-issued email', 'Ready to check'],
                    ['Student ID document', 'Ready to check'],
                  ].map(([label, status]) => (
                    <div
                      className="flex items-center justify-between rounded-xl bg-[#f4efe5] p-4"
                      key={label}
                    >
                      <span className="text-xs font-bold">{label}</span>
                      <span className="text-[10px] text-[#52705e]">{status}</span>
                    </div>
                  ))}
                </div>
                <button
                  className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#18392f] text-sm font-bold text-white"
                  onClick={() => setVerificationStep('provider')}
                >
                  Start private verification
                  <Icon name="chevron" className="size-4" />
                </button>
                <p className="mt-3 text-center text-[10px] leading-5 text-[#718078]">
                  This demonstration does not send information to a third-party provider.
                </p>
              </>
            )}
            {verificationStep === 'provider' && (
              <div className="rounded-2xl border border-[#18392f]/10 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-[#18392f]/10 pb-4">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#d8704b]">
                      Demo verification handoff
                    </p>
                    <h2 className="mt-1 font-serif text-3xl">SheerID</h2>
                  </div>
                  <span className="rounded-full bg-[#f4efe5] px-3 py-1 text-[9px] font-bold">
                    Student
                  </span>
                </div>
                <p className="mt-5 text-sm leading-6 text-[#52705e]">
                  Confirm your enrollment to unlock a student-verified badge. Only the badge is
                  shared with other users.
                </p>
                <form
                  className="mt-5 grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault()
                    setVerificationStep('checking')
                    const data = new FormData(event.currentTarget)
                    startTransition(async () => {
                      const result = await verifyStudentAction(data)
                      setVerificationResult(result)
                      if (result.ok && result.user) {
                        setCurrentUser(result.user)
                        setPrototypeVerified(true)
                        setVerificationStep('verified')
                      } else {
                        setVerificationStep('provider')
                      }
                      finish(result)
                    })
                  }}
                >
                  <label className="grid gap-1.5 text-xs font-bold">
                    University
                    <select
                      className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                      name="university"
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Choose your institution
                      </option>
                      <option>Taylor&apos;s University</option>
                      <option>Universiti Malaya</option>
                      <option>Universiti Teknologi Malaysia</option>
                      <option>Universiti Putra Malaysia</option>
                      <option>Universiti Teknologi MARA</option>
                      <option>Sunway University</option>
                      <option>Monash University Malaysia</option>
                      <option>Other Malaysian institution</option>
                    </select>
                    {verificationResult?.fieldErrors?.university && (
                      <span className="text-[10px] text-red-700">
                        {verificationResult.fieldErrors.university}
                      </span>
                    )}
                  </label>
                  <label className="grid gap-1.5 text-xs font-bold">
                    University-issued email
                    <input
                      className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                      name="studentEmail"
                      type="email"
                      autoComplete="email"
                      placeholder="name@university.edu.my"
                    />
                    {verificationResult?.fieldErrors?.studentEmail && (
                      <span className="text-[10px] text-red-700">
                        {verificationResult.fieldErrors.studentEmail}
                      </span>
                    )}
                  </label>
                  <label className="grid rounded-xl border border-dashed border-[#18392f]/20 p-5 text-center text-xs font-bold">
                    Select a student ID image
                    <input
                      className="mt-2 text-[10px] font-normal"
                      name="studentId"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                    />
                    {verificationResult?.fieldErrors?.studentId && (
                      <span className="mt-2 text-[10px] text-red-700">
                        {verificationResult.fieldErrors.studentId}
                      </span>
                    )}
                  </label>
                  <p className="rounded-xl bg-[#f4efe5] p-3 text-[10px] leading-5 text-[#52705e]">
                    Privacy: the email and ID image are not stored or shown to buyers and sellers.
                    Your profile shares only the verification badge.
                  </p>
                  <button
                    disabled={isPending}
                    className="min-h-12 w-full rounded-xl bg-[#18392f] text-sm font-bold text-white disabled:opacity-60"
                  >
                    {isPending ? 'Checking student status…' : 'Verify student status'}
                  </button>
                </form>
                <button
                  className="mt-3 w-full text-xs font-bold text-[#52705e]"
                  onClick={() => setVerificationStep('intro')}
                >
                  Back to NextHand
                </button>
                <p className="mt-4 text-center text-[9px] leading-4 text-[#718078]">
                  This prototype performs a private demonstration check without retaining the
                  submitted identity evidence.
                </p>
              </div>
            )}
            {verificationStep === 'checking' && (
              <div className="grid min-h-72 place-items-center text-center">
                <div>
                  <span className="mx-auto grid size-14 animate-pulse place-items-center rounded-full bg-[#efb856]">
                    <Icon name="spark" />
                  </span>
                  <h2 className="mt-5 font-serif text-3xl">Checking your details…</h2>
                  <p className="mt-2 text-xs text-[#718078]">
                    Simulating document and account checks.
                  </p>
                </div>
              </div>
            )}
            {verificationStep === 'verified' && (
              <div className="grid min-h-72 place-items-center text-center">
                <div>
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
                    ✓
                  </span>
                  <h2 className="mt-5 font-serif text-4xl">Verification complete.</h2>
                  <p className="mt-3 text-sm text-[#52705e]">
                    Your profile now displays a student verification badge. Your institution,
                    student email, and ID image are not shared with other users.
                  </p>
                  <p className="mx-auto mt-3 max-w-sm text-[10px] leading-5 text-[#718078]">
                    This reliability information helps others evaluate your account, but it is not a
                    guarantee of trustworthiness.
                  </p>
                  <button
                    className="mt-6 rounded-xl bg-[#18392f] px-5 py-3 text-xs font-bold text-white"
                    onClick={() => setPanel('account')}
                  >
                    Return to profile
                  </button>
                </div>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {panel === 'payment' && checkoutItem && (
        <Sheet
          title="Prototype checkout"
          onClose={() => {
            setPanel(null)
            setCheckoutItem(null)
          }}
        >
          <div className="p-7 sm:p-10">
            {paymentStep === 'form' && (
              <>
                <div className="rounded-xl bg-[#efb856]/25 px-3 py-2 text-[10px] font-bold text-[#8a5a0a]">
                  Prototype only — no card is charged and no real payment is processed.
                </div>
                <p className="mt-6 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#d8704b]">
                  Secure checkout preview
                </p>
                <div className="mt-3 flex items-center justify-between gap-4 border-b border-[#18392f]/10 pb-5">
                  <div>
                    <h2 className="font-serif text-3xl">{checkoutItem.title}</h2>
                    <p className="mt-1 text-xs text-[#718078]">
                      Sold by {checkoutItem.seller.displayName}
                    </p>
                  </div>
                  <strong className="font-serif text-3xl">RM {checkoutItem.price}</strong>
                </div>
                <form
                  className="mt-6 grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const data = new FormData(event.currentTarget)
                    setPaymentStep('processing')
                    startTransition(async () => {
                      const result = await createPrototypePaymentAction(data)
                      finish(result)
                      setPaymentStep(result.ok ? 'success' : 'form')
                    })
                  }}
                >
                  <input type="hidden" name="listingId" value={checkoutItem.id} />
                  <label className="grid gap-1.5 text-xs font-bold">
                    Payment method
                    <select
                      className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                      name="paymentMethod"
                      value={checkoutPaymentMethod}
                      onChange={(event) => setCheckoutPaymentMethod(event.target.value)}
                    >
                      <option value="online-banking">Online banking</option>
                      <option value="card">Credit / debit card</option>
                      <option value="cash">Physical meeting (cash)</option>
                      <option value="tng-ewallet">Touch ‘n Go eWallet</option>
                    </select>
                  </label>
                  {checkoutPaymentMethod === 'card' && (
                    <>
                      <label className="grid gap-1.5 text-xs font-bold">
                        Cardholder name
                        <input
                          className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                          required
                          placeholder="Alex Morgan"
                        />
                      </label>
                      <label className="grid gap-1.5 text-xs font-bold">
                        Prototype card number
                        <input
                          className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                          required
                          inputMode="numeric"
                          defaultValue="4242 4242 4242 4242"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <input
                          aria-label="Expiry date"
                          className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                          required
                          defaultValue="12/30"
                        />
                        <input
                          aria-label="Security code"
                          className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                          required
                          defaultValue="123"
                        />
                      </div>
                    </>
                  )}
                  <label className="grid gap-1.5 text-xs font-bold">
                    Handover method
                    <select
                      className="h-11 rounded-xl border border-[#18392f]/12 px-3 text-sm"
                      name="fulfilment"
                    >
                      <option value="meetup">Meet-up / pickup</option>
                      <option value="delivery">Local delivery</option>
                      <option value="shipping">Shipping</option>
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-bold">
                    Pickup or delivery note
                    <textarea
                      className="rounded-xl border border-[#18392f]/12 p-3 text-sm"
                      name="pickupDetails"
                      placeholder="Preferred location, timing, or delivery note"
                    />
                  </label>
                  <button className="mt-2 min-h-12 rounded-xl bg-[#d8704b] text-sm font-bold text-white">
                    Pay RM {checkoutItem.price} in prototype
                  </button>
                </form>
              </>
            )}
            {paymentStep === 'processing' && (
              <div className="grid min-h-96 place-items-center text-center">
                <div>
                  <span className="mx-auto grid size-14 animate-pulse place-items-center rounded-full bg-[#efb856]">
                    <Icon name="spark" />
                  </span>
                  <h2 className="mt-5 font-serif text-3xl">Simulating payment…</h2>
                  <p className="mt-2 text-xs text-[#718078]">No funds are being moved.</p>
                </div>
              </div>
            )}
            {paymentStep === 'success' && (
              <div className="grid min-h-96 place-items-center text-center">
                <div>
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
                    ✓
                  </span>
                  <p className="mt-5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-700">
                    Prototype payment successful
                  </p>
                  <h2 className="mt-2 font-serif text-4xl">Your handover is ready to arrange.</h2>
                  <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#52705e]">
                    The transaction now appears in history, where delivery, tracking, receipt, and
                    review states can be demonstrated.
                  </p>
                  <button
                    className="mt-6 rounded-xl bg-[#18392f] px-5 py-3 text-xs font-bold text-white"
                    onClick={() => {
                      setPanel('account')
                      setCheckoutItem(null)
                    }}
                  >
                    View transaction
                  </button>
                </div>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-xl bg-[#18392f] px-4 py-3 text-xs font-bold text-white shadow-xl md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  )
}
