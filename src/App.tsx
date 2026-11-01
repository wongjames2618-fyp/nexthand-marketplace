import { useMemo, useState } from "react"

type IconName = "arrow" | "camera" | "heart" | "home" | "message" | "plus" | "search" | "user" | "x"

function Icon({ name, filled = false }: { name: IconName filled?: boolean }) {
  const paths: Record<IconName, React.ReactNode> = {
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    camera: (
      <>
        <path d="M4 7h3l1.3-2h7.4L17 7h3v11H4Z" />
        <circle cx="12" cy="12.5" r="3.2" />
      </>
    ),
    heart: (
      <path d="M20.8 8.6c0 5.5-8.8 10-8.8 10s-8.8-4.5-8.8-10A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.8 2.1Z" />
    ),
    home: (
      <>
        <path d="m3 11 9-7 9 7" />
        <path d="M5.5 9.5V20h13V9.5M9.5 20v-6h5v6" />
      </>
    ),
    message: (
      <path d="M20 15a4 4 0 0 1-4 4H8l-5 2 1.7-5A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4Z" />
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
      </>
    ),
    x: <path d="m6 6 12 12M18 6 6 18" />,
  }

  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill={filled ? "currentColor" : "none"}
      viewBox="0 0 24 24"
    >
      <g
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      >
        {paths[name]}
      </g>
    </svg>
  )
}

const products = [
  {
    id: 1,
    name: "Classic denim jacket",
    price: 42,
    category: "Fashion",
    location: "Brooklyn, NY",
    time: "2h ago",
    image:
      "https://images.unsplash.com/photo-1611312449408-fcece27cdbb7?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900",
    alt: "Blue denim jacket hanging against a neutral wall",
  },
  {
    id: 2,
    name: "Suede everyday sneakers",
    price: 65,
    category: "Fashion",
    location: "Queens, NY",
    time: "5h ago",
    image:
      "https://images.unsplash.com/photo-1750929471162-c8b9a7e3613b?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900",
    alt: "Beige suede sneaker on a minimal background",
  },
  {
    id: 3,
    name: "Nikon film camera",
    price: 118,
    category: "Tech",
    location: "Jersey City, NJ",
    time: "1d ago",
    image:
      "https://images.unsplash.com/photo-1595401735913-4ca17c66e755?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900",
    alt: "Black and silver Nikon camera",
  },
  {
    id: 4,
    name: "Mid-century lounge chair",
    price: 135,
    category: "Home",
    location: "Hoboken, NJ",
    time: "1d ago",
    image:
      "https://images.unsplash.com/photo-1643226355549-a81ce9a8899f?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900",
    alt: "Wooden lounge chair with a plaid cushion",
  },
  {
    id: 5,
    name: "Soft glow pendant light",
    price: 38,
    category: "Home",
    location: "Manhattan, NY",
    time: "2d ago",
    image:
      "https://images.unsplash.com/photo-1565814329452-e1efa11c5b89?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900",
    alt: "White pendant lamp in a warm interior",
  },
  {
    id: 6,
    name: "Canon rangefinder",
    price: 95,
    category: "Tech",
    location: "Brooklyn, NY",
    time: "3d ago",
    image:
      "https://images.unsplash.com/photo-1603208234872-619ffa1209cb?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=900",
    alt: "Vintage silver Canon camera",
  },
]

const categories = [
  { name: "All finds", icon: "✦" },
  { name: "Fashion", icon: "◒" },
  { name: "Home", icon: "⌂" },
  { name: "Tech", icon: "⌁" },
  { name: "Sports", icon: "◉" },
  { name: "Books", icon: "▤" },
]

export default function App() {
  const [category, setCategory] = useState("All finds")
  const [query, setQuery] = useState("")
  const [favorites, setFavorites] = useState<number[]>([3])
  const [sellOpen, setSellOpen] = useState(false)

  const visibleProducts = useMemo(() => {
    return products.filter((product) => {
      const inCategory =
        category === "All finds" || product.category === category
      const inSearch = product.name.toLowerCase().includes(query.toLowerCase())
      return inCategory && inSearch
    })
  }, [category, query])

  function toggleFavorite(id: number) {
    setFavorites((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="NextHand home">
          <span className="brand-mark">N</span>
          <span>NextHand</span>
        </a>

        <label className="search-field">
          <Icon name="search" />
          <input
            aria-label="Search listings"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pre-loved finds"
            value={query}
          />
          <kbd>⌘ K</kbd>
        </label>

        <nav className="desktop-actions" aria-label="Primary navigation">
          <button className="icon-button" aria-label="Messages">
            <Icon name="message" />
            <span className="notification-dot" />
          </button>
          <button className="profile-button" aria-label="Open profile">
            <span>MS</span>
          </button>
          <button className="sell-button" onClick={() => setSellOpen(true)}>
            <Icon name="plus" />
            Sell an item
          </button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Good things deserve another go</p>
            <h1>
              Find what you love.
              <br />
              <em>Pass it on.</em>
            </h1>
            <p className="hero-description">
              Buy and sell pre-loved pieces nearby. Better for your wallet, your
              space, and the planet.
            </p>
            <div className="hero-actions">
              <button
                className="primary-button"
                onClick={() =>
                  document
                    .getElementById("fresh-finds")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                Explore finds
                <Icon name="arrow" />
              </button>
              <button className="text-button" onClick={() => setSellOpen(true)}>
                Start selling
              </button>
            </div>
            <div className="impact-note">
              <span className="avatar-stack">
                <span>AM</span>
                <span>KL</span>
                <span>+</span>
              </span>
              <p>
                <strong>24k+ items</strong> found a new home this month
              </p>
            </div>
          </div>

          <div className="hero-visual" aria-label="Featured vintage camera">
            <img
              src="https://images.unsplash.com/photo-1515622472995-1a06094d2224?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=90&w=1400"
              alt="Vintage camera sitting on a brown leather suitcase"
            />
            <div className="hero-card">
              <span className="live-badge">Just listed</span>
              <p>Olympus film camera</p>
              <strong>$84</strong>
              <span>4.2 mi away</span>
            </div>
            <div className="orbit-label">
              <span>↻</span>
              Circular looks good on you
            </div>
          </div>
        </section>

        <section className="category-section" aria-labelledby="browse-heading">
          <div className="section-heading compact">
            <div>
              <p className="eyebrow">Browse by category</p>
              <h2 id="browse-heading">A little bit of everything</h2>
            </div>
          </div>
          <div className="categories">
            {categories.map((item) => (
              <button
                className={
                  category === item.name
                    ? "category-card active"
                    : "category-card"
                }
                key={item.name}
                onClick={() => setCategory(item.name)}
              >
                <span>{item.icon}</span>
                {item.name}
              </button>
            ))}
          </div>
        </section>

        <section
          className="product-section"
          id="fresh-finds"
          aria-labelledby="fresh-heading"
        >
          <div className="section-heading">
            <div>
              <p className="eyebrow">Freshly listed</p>
              <h2 id="fresh-heading">
                {query
                  ? `Results for “${query}”`
                  : category === "All finds"
                    ? "Today’s good finds"
                    : category}
              </h2>
            </div>
            <button
              className="view-all"
              onClick={() => setCategory("All finds")}
            >
              View all <Icon name="arrow" />
            </button>
          </div>

          {visibleProducts.length ? (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <article className="product-card" key={product.id}>
                  <div className="product-image">
                    <img src={product.image} alt={product.alt} />
                    <button
                      className={
                        favorites.includes(product.id)
                          ? "favorite saved"
                          : "favorite"
                      }
                      aria-label={
                        favorites.includes(product.id)
                          ? `Remove ${product.name} from saved items`
                          : `Save ${product.name}`
                      }
                      onClick={() => toggleFavorite(product.id)}
                    >
                      <Icon
                        name="heart"
                        filled={favorites.includes(product.id)}
                      />
                    </button>
                    <span className="condition">Great condition</span>
                  </div>
                  <div className="product-info">
                    <p className="product-category">{product.category}</p>
                    <h3>{product.name}</h3>
                    <div className="price-row">
                      <strong>${product.price}</strong>
                      <span>{product.time}</span>
                    </div>
                    <p className="location">{product.location}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span>Nothing here yet</span>
              <h3>Try a broader search</h3>
              <p>
                Great finds move fast. Search another item or browse all
                categories.
              </p>
              <button
                className="primary-button"
                onClick={() => {
                  setQuery("")
                  setCategory("All finds")
                }}
              >
                Clear search
              </button>
            </div>
          )}
        </section>

        <section className="sell-banner">
          <div>
            <p className="eyebrow">Make room for what’s next</p>
            <h2>Your unused things could be someone’s new favorite.</h2>
          </div>
          <button className="light-button" onClick={() => setSellOpen(true)}>
            <Icon name="camera" />
            List your first item
          </button>
        </section>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button className="active">
          <Icon name="home" />
          Home
        </button>
        <button>
          <Icon name="search" />
          Search
        </button>
        <button
          className="mobile-sell"
          onClick={() => setSellOpen(true)}
          aria-label="Sell an item"
        >
          <Icon name="plus" />
        </button>
        <button>
          <Icon name="message" />
          Inbox
        </button>
        <button>
          <Icon name="user" />
          Profile
        </button>
      </nav>

      {sellOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setSellOpen(false)}
        >
          <section
            className="sell-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sell-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSellOpen(false)}
              aria-label="Close"
            >
              <Icon name="x" />
            </button>
            <span className="modal-icon">
              <Icon name="camera" />
            </span>
            <p className="eyebrow">Sell in a few taps</p>
            <h2 id="sell-title">Give it a next chapter</h2>
            <p>
              Add a few clear photos, set your price, and connect with buyers
              nearby. Your first listing takes less than two minutes.
            </p>
            <button
              className="primary-button"
              onClick={() => setSellOpen(false)}
            >
              Create a listing
              <Icon name="arrow" />
            </button>
            <span className="modal-footnote">
              No listing fees. You’re always in control.
            </span>
          </section>
        </div>
      )}
    </div>
  )
}
