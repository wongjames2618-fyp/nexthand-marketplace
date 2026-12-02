const allowedCategories = new Set([
  'fashion',
  'home',
  'tech',
  'sports',
  'books',
  'collectibles',
  'kids',
  'other',
])
const allowedConditions = new Set(['new', 'like-new', 'good', 'fair'])
const requestsByClient = new Map<string, { count: number; resetAt: number }>()

type DeepSeekListing = {
  title?: unknown
  category?: unknown
  condition?: unknown
  description?: unknown
  brand?: unknown
  missingDetails?: unknown
  priceLow?: unknown
  priceHigh?: unknown
  priceReason?: unknown
  confidence?: unknown
}

type VisionLabel = {
  className: string
  probability: number
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function clientCanRequest(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const client = forwarded || 'local-preview'
  const now = Date.now()
  const entry = requestsByClient.get(client)
  if (!entry || entry.resetAt <= now) {
    requestsByClient.set(client, { count: 1, resetAt: now + 60_000 })
    return true
  }
  if (entry.count >= 8) return false
  entry.count += 1
  return true
}

function parseModelJSON(value: string): DeepSeekListing {
  const withoutFence = value
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  return JSON.parse(withoutFence) as DeepSeekListing
}

function localFallback(visualLabels: VisionLabel[], sellerNotes: string) {
  const topLabel = visualLabels[0]?.className || 'second-hand item'
  const normalized = topLabel.toLowerCase()
  const category = /book|comic/.test(normalized)
    ? 'books'
    : /computer|laptop|keyboard|screen|monitor|phone|camera|speaker|headphone/.test(normalized)
      ? 'tech'
      : /chair|table|lamp|furniture|appliance/.test(normalized)
        ? 'home'
        : /shoe|jersey|ball|bicycle|sports/.test(normalized)
          ? 'sports'
          : /bag|backpack|clothing|shirt|coat|dress/.test(normalized)
            ? 'fashion'
            : 'other'
  const categoryBase: Record<string, number> = {
    fashion: 55,
    home: 90,
    tech: 140,
    sports: 75,
    books: 18,
    other: 65,
  }
  const midpoint = categoryBase[category] ?? 65
  const title = topLabel
    .split(/[,\s]+/)
    .filter(Boolean)
    .slice(0, 6)
    .map((part) => `${part[0]?.toUpperCase() ?? ''}${part.slice(1)}`)
    .join(' ')

  return {
    title: `Pre-loved ${title}`,
    category,
    condition: 'good',
    description: sellerNotes
      ? `${title} offered as a second-hand item. Seller notes: ${sellerNotes}`
      : `${title} identified from the uploaded photo. Confirm its exact brand, model, working condition, age, and included accessories before publishing.`,
    brand: '',
    missingDetails: [
      'Confirm the exact brand and model',
      'Describe any wear, defects, or repairs',
      'State the age and included accessories',
      'Confirm the item has been tested',
    ],
    priceLow: Math.max(5, Math.round(midpoint * 0.72)),
    priceHigh: Math.round(midpoint * 1.08),
    priceReason:
      'Presentation fallback based on the recognized object class and typical category depreciation; add condition, age, demand, and original price for a stronger estimate.',
    confidence: visualLabels[0]?.probability ?? 0,
    visualLabels,
    source: 'local-fallback',
    warning: 'DeepSeek is temporarily unavailable, so this draft uses local vision heuristics.',
  }
}

export async function POST(request: Request) {
  if (!clientCanRequest(request)) {
    return Response.json(
      { error: 'Too many analyses. Wait a minute before trying again.' },
      { status: 429 },
    )
  }

  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    return Response.json({ error: 'AI analysis is not configured.' }, { status: 503 })
  }

  const formData = await request.formData()
  const sellerNotes = cleanText(formData.get('sellerNotes'), 800)
  const imageMeta = cleanText(formData.get('imageMeta'), 300)
  let visualLabels: VisionLabel[]
  try {
    const parsed = JSON.parse(cleanText(formData.get('visualLabels'), 3000)) as unknown
    if (!Array.isArray(parsed)) throw new Error('Invalid labels')
    visualLabels = parsed
      .flatMap((item) => {
        if (!item || typeof item !== 'object') return []
        const className = cleanText('className' in item ? item.className : '', 120)
        const probability = Number('probability' in item ? item.probability : 0)
        return className && Number.isFinite(probability)
          ? [{ className, probability: Math.min(1, Math.max(0, probability)) }]
          : []
      })
      .slice(0, 8)
  } catch {
    return Response.json({ error: 'Local image analysis results were invalid.' }, { status: 400 })
  }
  if (!visualLabels.length) {
    return Response.json(
      { error: 'No product could be recognized in this image.' },
      { status: 400 },
    )
  }

  const labelSummary = visualLabels
    .map((item) => `${item.className} (${Math.round(item.probability * 100)}%)`)
    .join(', ')
  const prompt = `Create a second-hand marketplace listing for NextHand Malaysia using the output of an on-device MobileNet image classifier.
Visual labels: ${labelSummary}
Image metadata: ${imageMeta || 'Not provided.'}
Seller notes: ${sellerNotes || 'None provided.'}

Return one JSON object only, with:
- title: concise product title, maximum 100 characters
- category: exactly one of fashion, home, tech, sports, books, collectibles, kids, other
- condition: exactly one of new, like-new, good, fair; be conservative when uncertain
- description: an honest 2-4 sentence listing description based only on visible evidence and seller notes
- brand: visible brand or an empty string
- missingDetails: array of important questions the seller should answer before publishing
- priceLow and priceHigh: reasonable estimated resale range in Malaysian Ringgit
- priceReason: one concise explanation referencing condition, likely age/demand, and visible evidence
- confidence: number from 0 to 1

Treat the visual labels as uncertain evidence, not guaranteed product identity. Do not invent model numbers, accessories, defects, authenticity, or working condition. Ask for missing details when the labels or seller notes do not establish them.`

  const deepSeekBody = JSON.stringify({
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    temperature: 0.2,
    max_tokens: 900,
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
  })
  let upstream: Response
  try {
    const callDeepSeek = () =>
      fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'NextHand-Marketplace/1.0',
        },
        body: deepSeekBody,
        signal: AbortSignal.timeout(45_000),
      })
    upstream = await callDeepSeek()
    if ([429, 500, 502, 503, 504, 520].includes(upstream.status)) {
      await new Promise((resolve) => setTimeout(resolve, 800))
      upstream = await callDeepSeek()
    }
  } catch {
    return Response.json(localFallback(visualLabels, sellerNotes))
  }

  if (!upstream.ok) {
    return Response.json(localFallback(visualLabels, sellerNotes))
  }

  try {
    const response = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const result = parseModelJSON(response.choices?.[0]?.message?.content ?? '')
    const category = cleanText(result.category, 30)
    const condition = cleanText(result.condition, 30)
    const missingDetails = Array.isArray(result.missingDetails)
      ? result.missingDetails
          .map((item) => cleanText(item, 180))
          .filter(Boolean)
          .slice(0, 5)
      : []
    const priceLow = Math.max(1, Math.round(Number(result.priceLow) || 1))
    const priceHigh = Math.max(priceLow, Math.round(Number(result.priceHigh) || priceLow))

    return Response.json({
      title: cleanText(result.title, 100) || 'Second-hand item',
      category: allowedCategories.has(category) ? category : 'other',
      condition: allowedConditions.has(condition) ? condition : 'good',
      description:
        cleanText(result.description, 2000) ||
        'Second-hand item shown in the uploaded photo. Ask the seller for further details.',
      brand: cleanText(result.brand, 80),
      missingDetails,
      priceLow,
      priceHigh,
      priceReason: cleanText(result.priceReason, 400),
      confidence: Math.min(1, Math.max(0, Number(result.confidence) || 0)),
      visualLabels,
      source: 'deepseek',
      warning: '',
    })
  } catch {
    return Response.json(
      { error: 'The AI response could not be validated. Please try another photo.' },
      { status: 502 },
    )
  }
}
