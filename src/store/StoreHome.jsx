
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  ShoppingCart,
  Package,
  RefreshCw,
  ImageOff,
  Globe,
  Monitor,
  Wrench,
  Building2,
  ShieldCheck,
  Truck,
  Headphones,
  ChevronRight,
  Sparkles,
  Tag,
  Menu,
  X,
  Heart,
  Star,
  Zap,
  Gift,
  ArrowRight,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import './store.css';
import './store-home.css';
import './store-home-cms.css';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';

const BUCKET = 'store-product-images';
const CART_KEY = 'valuedam_store_cart';

const STORE_TITLE =
  'Valuedam Online Store | Digital and Physical Products';

const STORE_DESCRIPTION =
  'Shop physical products, digital products, domain names, websites and digital tools at Valuedam Online Store. Discover products and great shopping opportunities.';

const campaignImages = {
  hero: 'https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=1500&q=85',
  electronics: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=800&q=85',
  fashion: 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=85',
  digital: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=800&q=85',
  accessories: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=85',
  business: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=800&q=85',
};

function readCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getCartCount() {
  return readCart().reduce(
    (total, item) => total + Math.max(0, Number(item.quantity) || 0),
    0
  );
}

function money(value) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function getImageUrl(image) {
  if (!image) return '';

  if (image.external_url) return image.external_url;

  if (image.storage_path && supabase) {
    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(image.storage_path);

    return data?.publicUrl || '';
  }

  return '';
}

function getSafeAffiliateUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function setMetaDescription(content) {
  let element = document.querySelector('meta[name="description"]');

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute('name', 'description');
    document.head.appendChild(element);
  }

  element.setAttribute('content', content);
}

function setMetaName(name, content) {
  let element = document.querySelector(`meta[name="${name}"]`);

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute('name', name);
    document.head.appendChild(element);
  }

  element.setAttribute('content', content);
}

function setMetaProperty(property, content) {
  let element = document.querySelector(
    `meta[property="${property}"]`
  );

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute('property', property);
    document.head.appendChild(element);
  }

  element.setAttribute('content', content);
}

function safeWebUrl(value, allowRelative = true) {
  const raw = String(value || '').trim();

  if (!raw) return '';

  if (allowRelative && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }

  try {
    const parsed = new URL(raw);

    return ['https:', 'http:'].includes(parsed.protocol)
      ? parsed.href
      : '';
  } catch {
    return '';
  }
}

function CmsLink({ url, className, children, ...props }) {
  const destination = String(url || '').trim();

  if (!destination) return null;

  if (destination.startsWith('/') && !destination.startsWith('//')) {
    return (
      <Link to={destination} className={className} {...props}>
        {children}
      </Link>
    );
  }

  if (destination.startsWith('#')) {
    return (
      <a href={destination} className={className} {...props}>
        {children}
      </a>
    );
  }

  const externalUrl = safeWebUrl(destination, false);

  if (!externalUrl) return null;

  return (
    <a
      href={externalUrl}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    >
      {children}
    </a>
  );
}

function isCurrentlyScheduled(item, now = Date.now()) {
  const starts = item?.starts_at
    ? new Date(item.starts_at).getTime()
    : null;

  const ends = item?.ends_at
    ? new Date(item.ends_at).getTime()
    : null;

  return (
    (!starts || Number.isNaN(starts) || starts <= now) &&
    (!ends || Number.isNaN(ends) || ends >= now)
  );
}

function getCmsPayload(documentRow) {
  const payload = documentRow?.payload;

  return payload && typeof payload === 'object' && !Array.isArray(payload)
    ? payload
    : {};
}

function ProductImage({ src, alt }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="vd-product-placeholder">
        <ImageOff size={30} />
        <span>Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || 'Valuedam Online Store product'}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const categoryShowcase = [
  {
    title: 'Physical Products',
    description: 'Everyday shopping',
    image: campaignImages.electronics,
    icon: Package,
  },
  {
    title: 'Digital Products',
    description: 'Downloads and resources',
    image: campaignImages.digital,
    icon: Monitor,
  },
  {
    title: 'Domains & Websites',
    description: 'Online assets',
    image: campaignImages.accessories,
    icon: Globe,
  },
  {
    title: 'Digital Tools',
    description: 'Software and tools',
    image: campaignImages.fashion,
    icon: Wrench,
  },
  {
    title: 'Businesses for Sale',
    description: 'Business opportunities',
    image: campaignImages.business,
    icon: Building2,
  },
];

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="vdh-section-heading">
      <div>
        {eyebrow && <span className="vdh-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>

      {action}
    </div>
  );
}

/* ===== PRODUCT CARD WITH FUNCTIONAL WISHLIST ===== */

function ProductCard({
  product,
  buyNowText,
  onAddToCart,
  onBuyNow,
  isWishlisted,
  wishlistBusy,
  onToggleWishlist,
}) {
  const imageUrl = getImageUrl(product.image);
  const affiliateDetails = product.affiliateDetails || null;
  const affiliateUrl = getSafeAffiliateUrl(affiliateDetails?.affiliate_url);
  const isAffiliateProduct = Boolean(affiliateDetails);

  const outOfStock =
    !isAffiliateProduct &&
    product.track_inventory &&
    Number(product.stock_quantity || 0) < 1;

  const onSale =
    product.compare_at_price != null &&
    Number(product.compare_at_price) > Number(product.price);

  const discount = onSale
    ? Math.round(
        ((Number(product.compare_at_price) - Number(product.price)) /
          Number(product.compare_at_price)) *
          100
      )
    : 0;

  return (
    <article className="vdh-product-card">
      <div className="vdh-product-image-wrap">
        <Link
          to={`/store/product/${product.slug}`}
          className="vdh-product-image"
          aria-label={`View ${product.name}`}
        >
          <ProductImage
            src={imageUrl}
            alt={product.image?.alt_text || product.name}
          />
        </Link>

        <div className="vdh-product-badges">
          {isAffiliateProduct && (
            <span
              className="vdh-badge-featured"
              style={{ background: '#2563eb', color: '#fff' }}
            >
              Affiliate Product
            </span>
          )}

          {product.featured && (
            <span className="vdh-badge-featured">Featured</span>
          )}

          {onSale && (
            <span className="vdh-badge-sale">{discount}% OFF</span>
          )}

          {outOfStock && (
            <span className="vdh-badge-stock">Out of stock</span>
          )}
        </div>

        <button
          type="button"
          className="vdh-wishlist"
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Save ${product.name} to wishlist`
          }
          title={
            isWishlisted
              ? 'Remove from wishlist'
              : 'Add to wishlist'
          }
          aria-pressed={Boolean(isWishlisted)}
          disabled={wishlistBusy}
          onClick={() => onToggleWishlist(product)}
          style={{
            color: isWishlisted ? '#e11d48' : '#64748b',
            opacity: wishlistBusy ? 0.6 : 1,
            cursor: wishlistBusy ? 'wait' : 'pointer',
          }}
        >
          <Heart
            size={18}
            fill={isWishlisted ? 'currentColor' : 'none'}
          />
        </button>

        <div className="vdh-product-overlay">
          <Link to={`/store/product/${product.slug}`}>
            View product <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      <div className="vdh-product-info">
        {product.categoryInfo?.name && (
          <span className="vdh-product-category">
            {product.categoryInfo.name}
          </span>
        )}

        <h3>
          <Link to={`/store/product/${product.slug}`}>
            {product.name}
          </Link>
        </h3>

        {product.short_description && (
          <p className="vdh-product-description">
            {product.short_description}
          </p>
        )}

        {isAffiliateProduct && (
          <div
            role="note"
            style={{
              margin: '10px 0',
              padding: '9px 10px',
              borderRadius: '8px',
              background: '#eff6ff',
              color: '#1e40af',
              fontSize: '12px',
              lineHeight: 1.5,
            }}
          >
            Affiliate product: payment, fulfilment and delivery are handled
            by the partner. You will complete your purchase on the partner's
            website.
          </div>
        )}

        <div className="vdh-product-rating">
          <span>
            <Star size={12} fill="currentColor" />
            <Star size={12} fill="currentColor" />
            <Star size={12} fill="currentColor" />
            <Star size={12} fill="currentColor" />
            <Star size={12} />
          </span>
          <small>Explore product</small>
        </div>

        <div className="vdh-product-price">
          <strong>{money(product.price)}</strong>
          {onSale && <del>{money(product.compare_at_price)}</del>}
        </div>

        <div className="vdh-product-actions">
          {isAffiliateProduct ? (
            affiliateUrl ? (
              <a
                className="vdh-buy-now"
                href={affiliateUrl}
                target="_blank"
                rel="noopener noreferrer sponsored"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textDecoration: 'none',
                  width: '100%',
                }}
              >
                {String(affiliateDetails.button_text || 'View Offer').trim() || 'View Offer'}
                <ArrowRight size={15} />
              </a>
            ) : (
              <button type="button" className="vdh-buy-now" disabled>
                Offer unavailable
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                className="vdh-add-cart"
                disabled={outOfStock}
                onClick={() => onAddToCart(product)}
              >
                <ShoppingCart size={15} />
                Add to cart
              </button>

              <button
                type="button"
                className="vdh-buy-now"
                disabled={outOfStock}
                onClick={() => onBuyNow(product)}
              >
                {buyNowText}
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

/* ===== MAIN STORE HOMEPAGE ===== */

export default function StoreHome() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [cartCount, setCartCount] = useState(getCartCount);
  const [buyNowText, setBuyNowText] = useState('Buy Now');
  const [cartNotice, setCartNotice] = useState('');
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [tag, setTag] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  const [homepageBanners, setHomepageBanners] = useState([]);
  const [homepageSections, setHomepageSections] = useState([]);
  const [homepageCategories, setHomepageCategories] = useState(categoryShowcase);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [cmsSeo, setCmsSeo] = useState(null);

  /* ===== WISHLIST STATE ===== */

  const [wishlistIds, setWishlistIds] = useState(() => new Set());
  const [wishlistBusyIds, setWishlistBusyIds] = useState(() => new Set());
  const [wishlistUser, setWishlistUser] = useState(null);
  const [wishlistNotice, setWishlistNotice] = useState('');

  /* ===== DEFAULT STORE SEO ===== */

  useEffect(() => {
    const previousTitle = document.title;

    document.title = STORE_TITLE;
    setMetaDescription(STORE_DESCRIPTION);

    setMetaName(
      'keywords',
      'Valuedam Online Store, buy physical products, digital products, domain names for sale, websites for sale, digital tools, software, online shopping Nigeria'
    );

    setMetaName('robots', 'index, follow');
    setMetaProperty('og:type', 'website');
    setMetaProperty('og:title', STORE_TITLE);
    setMetaProperty('og:description', STORE_DESCRIPTION);
    setMetaProperty('og:site_name', 'Valuedam Online Store');
    setMetaName('twitter:card', 'summary');
    setMetaName('twitter:title', STORE_TITLE);
    setMetaName('twitter:description', STORE_DESCRIPTION);

    return () => {
      document.title = previousTitle;
    };
  }, []);

  /* ===== STORE BUTTON SETTINGS AND CART SYNCHRONISATION ===== */

  useEffect(() => {
    let active = true;

    async function loadStoreUiSettings() {
      try {
        const { data, error } = await supabase.rpc(
          'store_public_ui_settings'
        );

        if (error) throw error;

        const row = Array.isArray(data) ? data[0] : data;
        const label = String(row?.buy_now_button_text || '').trim();

        if (active && label) {
          setBuyNowText(label.slice(0, 40));
        }
      } catch (err) {
        console.warn(
          'Store button settings unavailable; using default text.',
          err
        );
      }
    }

    loadStoreUiSettings();

    const syncCart = () => setCartCount(getCartCount());

    window.addEventListener('storage', syncCart);
    window.addEventListener('valuedam-cart-updated', syncCart);

    return () => {
      active = false;
      window.removeEventListener('storage', syncCart);
      window.removeEventListener('valuedam-cart-updated', syncCart);
    };
  }, []);

  /* ===== CUSTOMER WISHLIST AUTHENTICATION AND LOADING ===== */

  useEffect(() => {
    let active = true;

    async function loadWishlist() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!active) return;

        setWishlistUser(user || null);

        if (!user) {
          setWishlistIds(new Set());
          return;
        }

        const { data, error } = await supabase
          .from('store_customer_wishlist_items')
          .select('product_id')
          .eq('user_id', user.id);

        if (error) throw error;
        if (!active) return;

        setWishlistIds(
          new Set((data || []).map((item) => item.product_id))
        );
      } catch (err) {
        console.error('Wishlist loading failed:', err);
      }
    }

    loadWishlist();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadWishlist();
    });

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  /* ===== LOAD PUBLISHED HOMEPAGE BANNERS, SECTIONS AND SEO FROM CMS ===== */

  useEffect(() => {
    let cancelled = false;

    async function loadPublishedHomepageContent() {
      if (!supabase) return;

      const [
        bannerResult,
        sectionResult,
        categoriesResult,
        seoResult,
      ] = await Promise.all([
        supabase
          .from('store_homepage_banners')
          .select('*')
          .eq('status', 'published')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),

        supabase
          .from('store_homepage_sections')
          .select('*')
          .eq('status', 'published')
          .eq('is_enabled', true)
          .order('sort_order', { ascending: true }),

        supabase
          .from('store_cms_documents')
          .select('document_type, payload, status, updated_at')
          .eq('document_type', 'homepage_categories')
          .eq('status', 'published')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),

        supabase
          .from('store_cms_documents')
          .select('document_type, payload, status, updated_at')
          .eq('document_type', 'seo')
          .eq('status', 'published')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (cancelled) return;

      if (bannerResult.error) {
        console.warn(
          'Published homepage banners could not be loaded:',
          bannerResult.error
        );
      } else {
        const availableBanners = (bannerResult.data || []).filter(
          (banner) => isCurrentlyScheduled(banner)
        );

        setHomepageBanners(availableBanners);
        setActiveBannerIndex(0);
      }

      if (sectionResult.error) {
        console.warn(
          'Published homepage sections could not be loaded:',
          sectionResult.error
        );
      } else {
        setHomepageSections(sectionResult.data || []);
      }

      if (categoriesResult.error) {
        console.warn('Published homepage category settings could not be loaded:', categoriesResult.error);
      } else if (categoriesResult.data?.payload?.items && Array.isArray(categoriesResult.data.payload.items)) {
        const configuredItems = categoriesResult.data.payload.items
          .filter((item) => item && item.enabled !== false && String(item.title || '').trim())
          .map((item) => {
            const fallback = categoryShowcase.find((entry) => entry.title.toLowerCase() === String(item.title || '').toLowerCase()) || {};
            return { ...fallback, ...item, image: safeWebUrl(item.image_url) || fallback.image || '', icon: fallback.icon || Package };
          });
        setHomepageCategories(configuredItems);
      }

      if (seoResult.error) {
        console.warn(
          'Published homepage SEO settings could not be loaded:',
          seoResult.error
        );
      } else {
        setCmsSeo(getCmsPayload(seoResult.data));
      }
    }

    loadPublishedHomepageContent().catch((err) => {
      if (!cancelled) {
        console.warn('Homepage CMS loading failed:', err);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  /* ===== APPLY PUBLISHED CMS SEO SETTINGS ===== */

  useEffect(() => {
    if (!cmsSeo) return;

    const title = String(cmsSeo.title || '').trim();
    const description = String(cmsSeo.description || '').trim();
    const keywords = String(cmsSeo.keywords || '').trim();
    const robots = String(cmsSeo.robots || '').trim();
    const canonicalUrl = safeWebUrl(cmsSeo.canonical_url, false);
    const imageUrl = safeWebUrl(cmsSeo.og_image_url, false);

    if (title) {
      document.title = title;
      setMetaProperty('og:title', title);
      setMetaName('twitter:title', title);
    }

    if (description) {
      setMetaDescription(description);
      setMetaProperty('og:description', description);
      setMetaName('twitter:description', description);
    }

    if (keywords) {
      setMetaName('keywords', keywords);
    }

    if (robots) {
      setMetaName('robots', robots);
    }

    if (imageUrl) {
      setMetaProperty('og:image', imageUrl);
      setMetaName('twitter:image', imageUrl);
    }

    if (canonicalUrl) {
      let canonical = document.querySelector(
        'link[rel="canonical"]'
      );

      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }

      canonical.setAttribute('href', canonicalUrl);
    }
  }, [cmsSeo]);

  /* ===== ADD OR REMOVE A PRODUCT FROM THE CUSTOMER WISHLIST ===== */

  async function toggleWishlist(product) {
    if (!product?.id) return;

    if (!wishlistUser?.id) {
      navigate('/store/login');
      return;
    }

    if (wishlistBusyIds.has(product.id)) return;

    setWishlistBusyIds((current) => {
      const next = new Set(current);
      next.add(product.id);
      return next;
    });

    setWishlistNotice('');

    try {
      const alreadySaved = wishlistIds.has(product.id);

      if (alreadySaved) {
        const { error: deleteError } = await supabase
          .from('store_customer_wishlist_items')
          .delete()
          .eq('user_id', wishlistUser.id)
          .eq('product_id', product.id);

        if (deleteError) throw deleteError;

        setWishlistIds((current) => {
          const next = new Set(current);
          next.delete(product.id);
          return next;
        });

        setWishlistNotice(
          `${product.name} removed from your wishlist.`
        );
      } else {
        const {
          data: existing,
          error: checkError,
        } = await supabase
          .from('store_customer_wishlist_items')
          .select('id')
          .eq('user_id', wishlistUser.id)
          .eq('product_id', product.id)
          .maybeSingle();

        if (checkError) throw checkError;

        if (!existing) {
          const { error: insertError } = await supabase
            .from('store_customer_wishlist_items')
            .insert({
              user_id: wishlistUser.id,
              product_id: product.id,
            });

          if (insertError && insertError.code !== '23505') {
            throw insertError;
          }
        }

        setWishlistIds((current) => {
          const next = new Set(current);
          next.add(product.id);
          return next;
        });

        setWishlistNotice(
          `${product.name} saved to your wishlist.`
        );
      }
    } catch (err) {
      console.error('Wishlist update failed:', err);

      setWishlistNotice(
        err.message ||
        'We could not update your wishlist. Please try again.'
      );
    } finally {
      setWishlistBusyIds((current) => {
        const next = new Set(current);
        next.delete(product.id);
        return next;
      });
    }
  }

  /* ===== ADD PRODUCT TO CART OR PROCEED TO CHECKOUT ===== */

  function addProductToCart(product, goToCheckout = false) {
    if (product?.affiliateDetails) {
      setCartNotice(
        'This is an affiliate product. Please use its partner link to purchase.'
      );
      return;
    }

    const outOfStock =
      product.track_inventory &&
      Number(product.stock_quantity || 0) < 1;

    if (outOfStock) {
      setCartNotice(`${product.name} is currently out of stock.`);
      return;
    }

    try {
      const cart = readCart();

      const index = cart.findIndex(
        (item) => item.product_id === product.id
      );

      const currentQuantity =
        index >= 0 ? Number(cart[index].quantity || 0) : 0;

      const nextQuantity = currentQuantity + 1;

      if (
        product.track_inventory &&
        nextQuantity > Number(product.stock_quantity || 0)
      ) {
        setCartNotice(
          `Only ${product.stock_quantity} item(s) of ${product.name} are available.`
        );
        return;
      }

      const item = {
        product_id: product.id,
        slug: product.slug,
        name: product.name,
        price: Number(product.price || 0),
        quantity: nextQuantity,
        image_url: getImageUrl(product.image),
      };

      if (index >= 0) {
        cart[index] = { ...cart[index], ...item };
      } else {
        cart.push(item);
      }

      localStorage.setItem(CART_KEY, JSON.stringify(cart));
      window.dispatchEvent(new Event('valuedam-cart-updated'));

      setCartCount(getCartCount());
      setCartNotice(`${product.name} added to your cart.`);

      if (goToCheckout) {
        navigate('/store/checkout');
      }
    } catch (err) {
      console.error('Unable to save store cart:', err);

      setCartNotice(
        'We could not save your cart. Please check your browser storage.'
      );
    }
  }

  /* ===== LOAD PRODUCTS, CATEGORIES, TAGS, IMAGES AND AFFILIATE DETAILS ===== */

  useEffect(() => {
    let cancelled = false;

    async function loadStore() {
      setLoading(true);
      setError('');

      if (!supabase) {
        setError(
          'Store connection is not configured. Please try again later.'
        );
        setLoading(false);
        return;
      }

      try {
        const [
          productResult,
          categoryResult,
          tagResult,
        ] = await Promise.all([
          supabase
            .from('store_products')
            .select(
              'id, name, slug, short_description, price, compare_at_price, stock_quantity, track_inventory, category_id, featured'
            )
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .limit(100),

          supabase
            .from('store_categories')
            .select('id, name, slug')
            .eq('is_active', true)
            .order('sort_order', { ascending: true }),

          supabase
            .from('store_tags')
            .select('id,name,slug')
            .eq('is_active', true)
            .order('name', { ascending: true }),
        ]);

        if (productResult.error) throw productResult.error;
        if (categoryResult.error) throw categoryResult.error;
        if (tagResult.error) throw tagResult.error;

        const productRows = productResult.data || [];
        const productIds = productRows.map((product) => product.id);

        let imageRows = [];
        let tagRows = [];
        let affiliateRows = [];

        if (productIds.length > 0) {
          const [
            { data: imageData, error: imageError },
            { data: productTagData, error: productTagError },
            { data: affiliateData, error: affiliateError },
          ] = await Promise.all([
            supabase
              .from('store_product_images')
              .select(
                'id, product_id, storage_path, external_url, alt_text, is_primary, sort_order'
              )
              .in('product_id', productIds)
              .order('sort_order', { ascending: true }),

            supabase
              .from('store_product_tags')
              .select('product_id,tag_id,store_tags(id,name,slug)')
              .in('product_id', productIds),

            supabase
              .from('store_product_affiliate_details')
              .select('product_id, partner_name, affiliate_url, button_text')
              .in('product_id', productIds),
          ]);

          if (imageError) throw imageError;
          if (productTagError) throw productTagError;
          if (affiliateError) throw affiliateError;

          imageRows = imageData || [];
          tagRows = productTagData || [];
          affiliateRows = affiliateData || [];
        }

        if (cancelled) return;

        const imageByProduct = {};

        for (const image of imageRows) {
          const current = imageByProduct[image.product_id];

          if (
            !current ||
            (image.is_primary && !current.is_primary)
          ) {
            imageByProduct[image.product_id] = image;
          }
        }

        const tagsByProduct = {};

        for (const row of tagRows) {
          const item = Array.isArray(row.store_tags)
            ? row.store_tags[0]
            : row.store_tags;

          if (item?.id) {
            (tagsByProduct[row.product_id] ||= []).push(item);
          }
        }

        const categoryById = Object.fromEntries(
          (categoryResult.data || []).map((item) => [
            item.id,
            item,
          ])
        );

        const affiliateByProduct = Object.fromEntries(
          affiliateRows.map((row) => [row.product_id, row])
        );

        setProducts(
          productRows.map((product) => ({
            ...product,
            categoryInfo:
              categoryById[product.category_id] || null,
            image: imageByProduct[product.id] || null,
            tags: tagsByProduct[product.id] || [],
            affiliateDetails: affiliateByProduct[product.id] || null,
          }))
        );

        setCategories(categoryResult.data || []);
        setTags(tagResult.data || []);

        const categorySlug = searchParams.get('category');
        const tagSlug = searchParams.get('tag');

        if (categorySlug) {
          const found = (categoryResult.data || []).find(
            (item) => item.slug === categorySlug
          );

          if (found) setCategory(found.id);
        }

        if (tagSlug) {
          const found = (tagResult.data || []).find(
            (item) => item.slug === tagSlug
          );

          if (found) setTag(found.id);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Store loading failed:', err);

          setError(
            'We could not load products right now. Please refresh and try again.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadStore();

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    const newestProductIds = new Set(
      products.slice(0, 8).map((item) => item.id)
    );

    return products.filter((product) => {
      const matchesCategory =
        category === 'all' ||
        product.category_id === category;

      const matchesTag =
        tag === 'all' ||
        (product.tags || []).some((item) => item.id === tag);

      const searchableText = [
        product.name,
        product.short_description,
        product.categoryInfo?.name,
        ...(product.tags || []).map((item) => item.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch = !term || searchableText.includes(term);

      const isOnSale =
        product.compare_at_price != null &&
        Number(product.compare_at_price) > Number(product.price);

      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'featured' && product.featured) ||
        (activeTab === 'new' && newestProductIds.has(product.id)) ||
        (activeTab === 'sale' && isOnSale);

      return (
        matchesCategory &&
        matchesTag &&
        matchesSearch &&
        matchesTab
      );
    });
  }, [products, search, category, tag, activeTab]);

  const featuredProducts = useMemo(
    () => products.filter((product) => product.featured),
    [products]
  );

  const newProducts = useMemo(
    () => products.slice(0, 8),
    [products]
  );

  const dealProducts = useMemo(
    () =>
      products
        .filter(
          (product) =>
            product.compare_at_price != null &&
            Number(product.compare_at_price) > Number(product.price) &&
            Number(product.compare_at_price) > 0
        )
        .sort((a, b) => {
          const aSaving =
            (Number(a.compare_at_price) - Number(a.price)) /
            Number(a.compare_at_price);
          const bSaving =
            (Number(b.compare_at_price) - Number(b.price)) /
            Number(b.compare_at_price);
          return bSaving - aSaving;
        }),
    [products]
  );

  function chooseCategory(item) {
    const found = categories.find(
      (categoryItem) =>
        categoryItem.name.toLowerCase().includes(item.toLowerCase()) ||
        item.toLowerCase().includes(categoryItem.name.toLowerCase())
    );

    if (found) {
      setCategory(found.id);
    } else {
      setCategory('all');
    }

    setTag('all');
    setSearch('');
    setMobileCategoriesOpen(false);

    document
      .getElementById('vdh-products')
      ?.scrollIntoView({ behavior: 'smooth' });
  }

  const sidebarCategories = [
    { label: 'All products', icon: ShoppingBag, action: 'all' },
    { label: 'Physical Products', icon: Package, action: 'Physical Products' },
    { label: 'Digital Products', icon: Monitor, action: 'Digital Products' },
    { label: 'Domains & Websites', icon: Globe, action: 'Domains & Websites' },
    { label: 'Digital Tools', icon: Wrench, action: 'Digital Tools' },
    { label: 'Businesses for Sale', icon: Building2, action: 'Businesses for Sale' },
  ];

  /* ===== SHARED WISHLIST PROPS FOR ALL PRODUCT CARDS ===== */

  function renderProductCard(product) {
    return (
      <ProductCard
        key={product.id}
        product={product}
        buyNowText={buyNowText}
        onAddToCart={addProductToCart}
        onBuyNow={(item) => addProductToCart(item, true)}
        isWishlisted={wishlistIds.has(product.id)}
        wishlistBusy={wishlistBusyIds.has(product.id)}
        onToggleWishlist={toggleWishlist}
      />
    );
  }

  /* ===== RENDER CMS SECTIONS AT THEIR ADMIN-SELECTED HOMEPAGE POSITIONS ===== */

  function renderHomepageSectionsAt(placement) {
    return homepageSections
      .filter((section) => {
        const content = getCmsPayload({ payload: section.content });
        const sectionPlacement = String(
          content.placement || 'after_categories'
        );
        return sectionPlacement === placement;
      })
      .map((section) => {
        const content = getCmsPayload({
          payload: section.content,
        });

        const sectionTitle = String(
          section.title || content.title || ''
        ).trim();

        const subtitle = String(
          section.subtitle || content.subtitle || ''
        ).trim();

        const description = String(
          content.description || ''
        ).trim();

        const imageUrl = safeWebUrl(
          content.image_url,
          false
        );

        const buttonUrl = safeWebUrl(
          content.button_url
        );

        const items = Array.isArray(content.items)
          ? content.items.slice(0, 8)
          : [];

        const sectionType = String(
          section.section_type || ''
        ).toLowerCase();

        if (
          sectionType === 'featured_products' ||
          sectionType === 'new_arrivals' ||
          sectionType === 'all_products'
        ) {
          const source =
            sectionType === 'featured_products'
              ? products.filter((product) => product.featured)
              : sectionType === 'new_arrivals'
                ? products.slice(0, 8)
                : products;

          return (
            <section
              className={`vdh-product-section vdh-cms-product-section vdh-cms-placement-${placement}`}
              key={section.id || section.section_key}
            >
              <SectionHeading
                eyebrow={subtitle}
                title={
                  sectionTitle ||
                  (sectionType === 'featured_products'
                    ? 'Featured products'
                    : sectionType === 'new_arrivals'
                      ? 'New arrivals'
                      : 'Shop products')
                }
                description={description}
                action={
                  <a href="#vdh-products" className="vdh-view-all">
                    View all
                    <ArrowRight size={16} />
                  </a>
                }
              />

              {source.length > 0 ? (
                <div className="vdh-product-grid">
                  {source.slice(0, 4).map((product) =>
                    renderProductCard(product)
                  )}
                </div>
              ) : (
                <p className="vdh-cms-empty">
                  Products in this section will appear here when
                  available.
                </p>
              )}
            </section>
          );
        }

        if (
          !sectionTitle &&
          !description &&
          !imageUrl &&
          items.length === 0
        ) {
          return null;
        }

        return (
          <section
            className={`vdh-cms-content-section vdh-cms-placement-${placement}`}
            key={section.id || section.section_key}
          >
            <div className="vdh-cms-content-copy">
              {subtitle && (
                <span className="vdh-cms-eyebrow">
                  {subtitle}
                </span>
              )}

              {sectionTitle && <h2>{sectionTitle}</h2>}

              {description && <p>{description}</p>}

              {content.button_text && buttonUrl && (
                <CmsLink
                  className="vdh-cms-inline-button"
                  url={buttonUrl}
                >
                  {content.button_text}
                  <ArrowRight size={16} />
                </CmsLink>
              )}
            </div>

            {imageUrl && (
              <img
                className="vdh-cms-content-image"
                src={imageUrl}
                alt={String(
                  content.alt_text ||
                  sectionTitle ||
                  'Valuedam store'
                )}
                loading="lazy"
              />
            )}

            {items.length > 0 && (
              <div className="vdh-cms-content-items">
                {items.map((item, index) => {
                  const itemUrl = safeWebUrl(item?.url);
                  const itemImage = safeWebUrl(
                    item?.image_url,
                    false
                  );

                  const itemContent = (
                    <>
                      {itemImage && (
                        <img
                          src={itemImage}
                          alt={String(
                            item.alt_text ||
                            item.title ||
                            item.name ||
                            ''
                          )}
                          loading="lazy"
                        />
                      )}

                      <strong>
                        {String(
                          item.title || item.name || 'Explore'
                        )}
                      </strong>

                      {item.description && (
                        <span>{String(item.description)}</span>
                      )}
                    </>
                  );

                  return itemUrl ? (
                    <CmsLink
                      key={item.id || index}
                      url={itemUrl}
                    >
                      {itemContent}
                    </CmsLink>
                  ) : (
                    <div key={item.id || index}>
                      {itemContent}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      });
  }

  return (
    <>
      <StoreHeader />

      <style>{`
        .vdh-cms-hero{position:relative;min-height:390px;margin:22px 0 28px;border-radius:18px;overflow:hidden;background:#111827;color:#fff;isolation:isolate}
        .vdh-cms-hero picture,.vdh-cms-hero picture img{position:absolute;inset:0;width:100%;height:100%;display:block}
        .vdh-cms-hero picture img{object-fit:cover;z-index:-2}
        .vdh-cms-hero-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(17,24,39,.92),rgba(17,24,39,.58) 48%,rgba(17,24,39,.08));z-index:-1}
        .vdh-cms-hero-content{position:relative;z-index:2;max-width:650px;padding:clamp(30px,6vw,72px);pointer-events:none}
        .vdh-cms-hero-link-overlay{position:absolute;inset:0;z-index:1;display:block}
        .vdh-cms-banner-controls{position:absolute;z-index:4}
        .vdh-cms-eyebrow{display:inline-block;color:#f5b82e;font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;margin-bottom:12px}
        .vdh-cms-hero h1{font-size:clamp(32px,5vw,58px);line-height:1.06;margin:0 0 16px;font-weight:850;color:#fff}
        .vdh-cms-hero p{font-size:clamp(15px,2vw,18px);line-height:1.65;max-width:540px;color:#f3f4f6;margin:0 0 24px}
        .vdh-cms-hero-button,.vdh-cms-inline-button{display:inline-flex;align-items:center;gap:9px;background:#f5b82e;color:#111827;text-decoration:none;font-weight:800;padding:13px 19px;border-radius:8px}
        .vdh-cms-banner-controls{position:absolute;right:22px;bottom:20px;display:flex;align-items:center;gap:12px;background:rgba(17,24,39,.72);padding:7px 10px;border-radius:30px}
        .vdh-cms-banner-controls button{border:0;background:transparent;color:#fff;font-size:25px;line-height:1;cursor:pointer}
        .vdh-cms-content-section{display:grid;grid-template-columns:minmax(0,1fr) minmax(220px,.8fr);gap:24px;align-items:center;padding:28px;margin:28px 0;border:1px solid #e5e7eb;border-radius:16px;background:#fff}
        .vdh-cms-content-copy h2{font-size:clamp(23px,3vw,34px);margin:0 0 10px;color:#111827}
        .vdh-cms-content-copy p{line-height:1.7;color:#4b5563}
        .vdh-cms-content-image{width:100%;max-height:300px;object-fit:cover;border-radius:12px}
        .vdh-cms-content-items{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
        .vdh-cms-content-items>a,.vdh-cms-content-items>div{display:flex;flex-direction:column;gap:8px;min-width:0;color:#111827;text-decoration:none;padding:12px;border:1px solid #e5e7eb;border-radius:12px}
        .vdh-cms-content-items img{width:100%;height:125px;object-fit:cover;border-radius:8px}
        .vdh-cms-content-items span,.vdh-cms-empty{font-size:13px;line-height:1.5;color:#6b7280}
        @media(max-width:640px){.vdh-cms-hero{min-height:360px;margin:14px 0 20px}.vdh-cms-hero-shade{background:linear-gradient(0deg,rgba(17,24,39,.9),rgba(17,24,39,.22))}.vdh-cms-content-section{grid-template-columns:1fr;padding:18px}.vdh-cms-content-image{max-height:220px}}
      `}</style>

      <main className="vdh-store-home">
        {/* TOP SHOPPING PROMO */}
        <div className="vdh-top-promo">
          <div className="vdh-container">
            <span>
              <Zap size={14} />
              Welcome to Valuedam Online Store
            </span>

            <span className="vdh-top-promo-right">
              Your one stop shop for digital and physical products
            </span>
          </div>
        </div>

        {/* SHOPPING SEARCH BAR */}
        <section className="vdh-shopping-header">
          <div className="vdh-container vdh-shopping-header-inner">
            {/* Duplicate logo removed. Main logo remains in StoreHeader. */}

            <form
              className="vdh-main-search"
              onSubmit={(event) => {
                event.preventDefault();

                document
                  .getElementById('vdh-products')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <select
                aria-label="Choose category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="all">All categories</option>

                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>

              <input
                type="search"
                placeholder="Search for products, digital tools and more..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              <button type="submit" aria-label="Search">
                <Search size={20} />
                <span>Search</span>
              </button>
            </form>

            <div className="vdh-header-actions">
              <Link to="/store/cart" className="vdh-header-cart">
                <span className="vdh-header-cart-icon">
                  <ShoppingCart size={24} />
                  <b>{cartCount}</b>
                </span>

                <span>
                  <small>Your shopping</small>
                  <strong>Cart</strong>
                </span>
              </Link>
            </div>
          </div>
        </section>

        {/* CATEGORY NAVIGATION */}
        <nav className="vdh-category-nav">
          <div className="vdh-container vdh-category-nav-inner">
            <button
              type="button"
              className="vdh-all-categories"
              onClick={() => setMobileCategoriesOpen(!mobileCategoriesOpen)}
            >
              {mobileCategoriesOpen ? <X size={19} /> : <Menu size={19} />}
              Shop by category
            </button>

            <div className="vdh-nav-links">
              <a href="#vdh-products" onClick={() => setActiveTab('all')}>
                Home
              </a>

              <a href="#vdh-categories">Shop categories</a>

              <a href="#vdh-products" onClick={() => setActiveTab('new')}>
                New arrivals
              </a>

              <a href="#vdh-featured" onClick={() => setActiveTab('featured')}>
                Featured products
              </a>
            </div>

            <Link to="/store/cart" className="vdh-nav-offer">
              <Gift size={16} />
              Start shopping
              <ArrowRight size={15} />
            </Link>
          </div>
        </nav>

        {mobileCategoriesOpen && (
          <div className="vdh-mobile-category-panel">
            {sidebarCategories.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  type="button"
                  key={item.label}
                  onClick={() =>
                    item.action === 'all'
                      ? (setCategory('all'), setMobileCategoriesOpen(false))
                      : chooseCategory(item.action)
                  }
                >
                  <Icon size={18} />
                  {item.label}
                  <ChevronRight size={16} />
                </button>
              );
            })}
          </div>
        )}

        <div className="vdh-container">
          {/* PUBLISHED HOMEPAGE CAMPAIGN BANNERS */}

          {/* HERO LAYOUT: CATEGORY SIDEBAR + CMS OR DEFAULT BANNER */}
          <section className="vdh-hero-layout">
            {/* CATEGORY SIDEBAR - ALWAYS VISIBLE ON DESKTOP */}
            <aside className="vdh-sidebar-categories">
              <div className="vdh-sidebar-title">
                <Menu size={17} />
                <strong>SHOP CATEGORIES</strong>
              </div>

              {sidebarCategories.map((item) => {
                const Icon = item.icon;

                return (
                  <button
                    type="button"
                    key={item.label}
                    onClick={() =>
                      item.action === 'all'
                        ? setCategory('all')
                        : chooseCategory(item.action)
                    }
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                    <ChevronRight size={15} />
                  </button>
                );
              })}

              <div className="vdh-sidebar-help">
                <Headphones size={21} />
                <div>
                  <strong>Need assistance?</strong>
                  <small>We're here to help</small>
                </div>
              </div>
            </aside>

            {/* CMS BANNER - SHOWN WHEN A PUBLISHED BANNER EXISTS */}
            {homepageBanners.length > 0 ? (
              (() => {
                const banner =
                  homepageBanners[
                    Math.min(
                      activeBannerIndex,
                      homepageBanners.length - 1
                    )
                  ];

                const desktopImage =
                  safeWebUrl(banner.desktop_image_url) ||
                  safeWebUrl(banner.mobile_image_url);

                const mobileImage =
                  safeWebUrl(banner.mobile_image_url) ||
                  desktopImage;

                const buttonUrl = safeWebUrl(banner.button_url);

                return (
                  <section
                    className="vdh-cms-hero"
                    aria-label="Store promotions"
                  >
                    {buttonUrl && (
                      <CmsLink
                        className="vdh-cms-hero-link-overlay"
                        url={buttonUrl}
                        aria-label={`Open ${
                          banner.heading ||
                          banner.title ||
                          'promotion'
                        }`}
                      />
                    )}

                    <picture>
                      {mobileImage && (
                        <source
                          media="(max-width: 640px)"
                          srcSet={mobileImage}
                        />
                      )}

                      {desktopImage && (
                        <img
                          src={desktopImage}
                          alt={
                            banner.alt_text ||
                            banner.heading ||
                            banner.title ||
                            'Valuedam Online Store promotion'
                          }
                          fetchPriority="high"
                        />
                      )}
                    </picture>

                    <div className="vdh-cms-hero-shade" />

                    <div className="vdh-cms-hero-content">
                      {banner.eyebrow && (
                        <span className="vdh-cms-eyebrow">
                          {banner.eyebrow}
                        </span>
                      )}

                      <h1>
                        {banner.heading ||
                          banner.title ||
                          'Discover more at Valuedam'}
                      </h1>

                      {banner.description && (
                        <p>{banner.description}</p>
                      )}

                      {banner.button_text && buttonUrl && (
                        <span className="vdh-cms-hero-button">
                          {banner.button_text}
                          <ArrowRight size={17} />
                        </span>
                      )}
                    </div>

                    {homepageBanners.length > 1 && (
                      <div className="vdh-cms-banner-controls">
                        <button
                          type="button"
                          aria-label="Previous promotion"
                          onClick={() =>
                            setActiveBannerIndex(
                              (index) =>
                                (index -
                                  1 +
                                  homepageBanners.length) %
                                homepageBanners.length
                            )
                          }
                        >
                          ‹
                        </button>

                        <span>
                          {activeBannerIndex + 1} /{' '}
                          {homepageBanners.length}
                        </span>

                        <button
                          type="button"
                          aria-label="Next promotion"
                          onClick={() =>
                            setActiveBannerIndex(
                              (index) =>
                                (index + 1) %
                                homepageBanners.length
                            )
                          }
                        >
                          ›
                        </button>
                      </div>
                    )}
                  </section>
                );
              })()
            ) : (
              /* DEFAULT BANNER - SHOWN WHEN NO CMS BANNER EXISTS */
              <div className="vdh-hero-banner">
                <img
                  src={campaignImages.hero}
                  alt="Shopping collection at Valuedam Online Store"
                />

                <div className="vdh-hero-overlay" />

                <div className="vdh-hero-content">
                  <span className="vdh-hero-label">
                    <Sparkles size={15} />
                    WELCOME TO VALUEDAM
                  </span>

                  <h1>
                    Shop smarter.
                    <br />
                    <span>Discover more.</span>
                  </h1>

                  <p>
                    Your one stop shop for digital and physical
                    products. Discover useful products, online assets
                    and more.
                  </p>

                  <a
                    href="#vdh-products"
                    className="vdh-hero-button"
                  >
                    Explore the store
                    <ArrowRight size={17} />
                  </a>

                  <div className="vdh-hero-dots">
                    <span className="active" />
                    <span />
                    <span />
                  </div>
                </div>

                <div className="vdh-hero-side-note">
                  <ShoppingBag size={19} />
                  <span>
                    <strong>One store.</strong>
                    <small>More to discover.</small>
                  </span>
                </div>
              </div>
            )}
          </section>

          {renderHomepageSectionsAt('after_hero')}

          {/* SHOPPING PROMISES */}
          <section className="vdh-benefits">
            <div className="vdh-benefit">
              <span><Truck size={23} /></span>
              <div>
                <strong>Shop with ease</strong>
                <small>Convenient online ordering</small>
              </div>
            </div>

            <div className="vdh-benefit">
              <span><ShieldCheck size={23} /></span>
              <div>
                <strong>Simple checkout</strong>
                <small>A straightforward process</small>
              </div>
            </div>

            <div className="vdh-benefit">
              <span><Package size={23} /></span>
              <div>
                <strong>Different products</strong>
                <small>Physical and digital items</small>
              </div>
            </div>

            <div className="vdh-benefit">
              <span><Headphones size={23} /></span>
              <div>
                <strong>Customer support</strong>
                <small>Help when you need it</small>
              </div>
            </div>
          </section>

          {renderHomepageSectionsAt('after_benefits')}

          {/* IMAGE CATEGORY BLOCKS */}
          <section className="vdh-category-showcase" id="vdh-categories">
            <SectionHeading
              eyebrow="FIND WHAT YOU NEED"
              title="Shop by category"
              description="Explore our range of products and online assets."
            />

            <div className="vdh-category-showcase-grid">
              {homepageCategories.map((item, index) => {
                const Icon = item.icon || Package;
                const imageUrl = safeWebUrl(item.image_url || item.image) || campaignImages.electronics;
                const destination = safeWebUrl(item.link_url);
                const handleCategoryClick = () => {
                  if (destination) {
                    if (destination.startsWith('/')) navigate(destination);
                    else window.open(destination, '_blank', 'noopener,noreferrer');
                    return;
                  }
                  chooseCategory(item.category_name || item.title);
                };

                return (
                  <button
                    type="button"
                    key={`${item.title}-${index}`}
                    className="vdh-showcase-card"
                    onClick={handleCategoryClick}
                    aria-label={`Explore ${item.title}`}
                  >
                    <img src={imageUrl} alt={item.alt_text || item.title} loading="lazy" />
                    <span className="vdh-showcase-shade" />
                    <span className="vdh-showcase-icon"><Icon size={20} /></span>
                    <span className="vdh-showcase-copy">
                      <strong>{item.title}</strong>
                      <small>{item.description}</small>
                    </span>
                    <span className="vdh-showcase-arrow"><ArrowRight size={17} /></span>
                  </button>
                );
              })}
            </div>
          </section>

          {renderHomepageSectionsAt('after_categories')}

          {/* WIDE PROMOTIONAL BANNER */}
          <section className="vdh-promo-row">
            <div className="vdh-promo-main">
              <div>
                <span>THE VALUEDAM SHOPPING EXPERIENCE</span>
                <h2>Good finds start here.</h2>

                <p>
                  Discover products, useful digital resources and online
                  assets in one convenient store.
                </p>

                <a href="#vdh-products">
                  Browse products
                  <ArrowRight size={16} />
                </a>
              </div>

              <img
                src={campaignImages.accessories}
                alt="Featured shopping accessories"
                loading="lazy"
              />
            </div>

            <div className="vdh-promo-small">
              <span className="vdh-promo-small-icon">
                <Globe size={29} />
              </span>

              <span className="vdh-promo-small-label">
                EXPLORE ONLINE ASSETS
              </span>

              <h3>Digital products and more.</h3>

              <a href="#vdh-products">
                Discover now
                <ArrowRight size={15} />
              </a>
            </div>
          </section>

          {renderHomepageSectionsAt('after_promo')}

          {/* CART NOTICE */}
          {cartNotice && (
            <div className="vdh-cart-notice" role="status">
              <span>{cartNotice}</span>

              <Link to="/store/cart">View cart</Link>

              <button
                type="button"
                onClick={() => setCartNotice('')}
                aria-label="Dismiss notice"
              >
                Ã—
              </button>
            </div>
          )}

          {/* WISHLIST NOTICE */}
          {wishlistNotice && (
            <div className="vdh-cart-notice" role="status">
              <span>{wishlistNotice}</span>

              <Link to="/store/account?section=wishlist">
                View wishlist
              </Link>

              <button
                type="button"
                onClick={() => setWishlistNotice('')}
                aria-label="Dismiss wishlist notice"
              >
                Ã—
              </button>
            </div>
          )}

          {/* FEATURED PRODUCTS */}
          {featuredProducts.length > 0 && (
            <section
              className="vdh-product-section"
              id="vdh-featured"
            >
              <SectionHeading
                eyebrow="HANDPICKED FOR YOU"
                title="Featured products"
                description="Take a look at products selected to stand out."
                action={
                  <a href="#vdh-products" className="vdh-view-all">
                    View all
                    <ArrowRight size={16} />
                  </a>
                }
              />

              <div className="vdh-product-grid">
                {featuredProducts.slice(0, 4).map((product) =>
                  renderProductCard(product)
                )}
              </div>
            </section>
          )}

          {renderHomepageSectionsAt('after_featured')}

          {/* DEALS WORTH DISCOVERING */}
          {dealProducts.length > 0 && (
            <section className="vdh-product-section vdh-deals-section">
              <SectionHeading
                eyebrow="LIMITED-TIME SAVINGS"
                title="Deals Worth Discovering"
                description="Explore products with reduced prices and enjoy more value on your next order."
                action={
                  <button
                    type="button"
                    className="vdh-view-all"
                    onClick={() => {
                      setActiveTab('sale');
                      document
                        .getElementById('vdh-products')
                        ?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    View all deals
                    <ArrowRight size={16} />
                  </button>
                }
              />

              <div className="vdh-product-grid">
                {dealProducts.slice(0, 8).map((product) =>
                  renderProductCard(product)
                )}
              </div>
            </section>
          )}

          {renderHomepageSectionsAt('after_deals')}

          {/* NEW ARRIVALS */}
          {newProducts.length > 0 && (
            <section className="vdh-new-arrivals">
              <div className="vdh-new-arrivals-copy">
                <span>JUST ARRIVED</span>
                <h2>Fresh finds for you.</h2>

                <p>
                  Browse the latest products added to Valuedam Online Store.
                </p>

                <a href="#vdh-products">
                  Shop new arrivals
                  <ArrowRight size={16} />
                </a>
              </div>

              <div className="vdh-new-arrivals-mini">
                {newProducts.slice(0, 3).map((product) => (
                  <Link
                    to={`/store/product/${product.slug}`}
                    key={product.id}
                    className="vdh-mini-product"
                  >
                    <span>
                      <ProductImage
                        src={getImageUrl(product.image)}
                        alt={product.name}
                      />
                    </span>

                    <span>
                      <strong>{product.name}</strong>
                      <small>{money(product.price)}</small>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {renderHomepageSectionsAt('after_new_arrivals')}
          {renderHomepageSectionsAt('before_all_products')}

          {/* ALL PRODUCTS */}
          <section
            className="vdh-product-section vdh-all-products"
            id="vdh-products"
          >
            <SectionHeading
              eyebrow="THE VALUEDAM COLLECTION"
              title="Explore our products"
              description="Find something useful and shop with ease."
              action={
                <Link to="/store/cart" className="vdh-cart-link">
                  <ShoppingCart size={17} />
                  Cart ({cartCount})
                </Link>
              }
            />

            <div className="vdh-product-toolbar">
              <label className="vdh-search-box">
                <Search size={18} />

                <input
                  type="search"
                  placeholder="Search products..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>

              <label className="vdh-select-box">
                <span className="vdh-visually-hidden">
                  Filter by category
                </span>

                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="all">All categories</option>

                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="vdh-select-box">
                <span className="vdh-visually-hidden">
                  Filter by tag
                </span>

                <select
                  value={tag}
                  onChange={(event) => setTag(event.target.value)}
                >
                  <option value="all">All tags</option>

                  {tags.map((item) => (
                    <option key={item.id} value={item.id}>
                      #{item.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="vdh-refresh-button"
                onClick={() => window.location.reload()}
                aria-label="Refresh products"
              >
                <RefreshCw size={17} />
              </button>
            </div>

            <div className="vdh-product-tabs">
              <button
                type="button"
                className={activeTab === 'all' ? 'active' : ''}
                onClick={() => setActiveTab('all')}
              >
                All products
              </button>

              <button
                type="button"
                className={activeTab === 'featured' ? 'active' : ''}
                onClick={() => setActiveTab('featured')}
              >
                Featured
              </button>

              <button
                type="button"
                className={activeTab === 'new' ? 'active' : ''}
                onClick={() => setActiveTab('new')}
              >
                New arrivals
              </button>

              <button
                type="button"
                className={activeTab === 'sale' ? 'active' : ''}
                onClick={() => setActiveTab('sale')}
              >
                On Sale
              </button>
            </div>

            {categories.length > 0 && (
              <div className="vdh-filter-chips">
                <button
                  type="button"
                  className={category === 'all' ? 'active' : ''}
                  onClick={() => {
                    setCategory('all');
                    setTag('all');
                  }}
                >
                  All categories
                </button>

                {categories.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={category === item.id ? 'active' : ''}
                    onClick={() => setCategory(item.id)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            )}

            {tags.length > 0 && (
              <div className="vdh-tag-filters">
                {tags.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={tag === item.id ? 'active' : ''}
                    onClick={() =>
                      setTag(tag === item.id ? 'all' : item.id)
                    }
                  >
                    <Tag size={12} />
                    {item.name}
                  </button>
                ))}
              </div>
            )}

            {loading ? (
              <div className="vdh-loading">
                <span className="vdh-spinner" />
                <p>Loading products...</p>
              </div>
            ) : error ? (
              <div className="vdh-empty-state">
                <p>{error}</p>

                <button
                  type="button"
                  onClick={() => window.location.reload()}
                >
                  Try again
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="vdh-empty-state">
                <span><ShoppingBag size={34} /></span>

                <h3>
                  {products.length === 0
                    ? 'Products are coming soon'
                    : 'No matching products found'}
                </h3>

                <p>
                  {products.length === 0
                    ? 'Our product collection will appear here once products are published.'
                    : 'Try another search or select a different category.'}
                </p>

                {products.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategory('all');
                      setTag('all');
                      setActiveTab('all');
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="vdh-results-line">
                  <span>
                    Showing <strong>{filteredProducts.length}</strong> product
                    {filteredProducts.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="vdh-product-grid">
                  {filteredProducts.map((product) =>
                    renderProductCard(product)
                  )}
                </div>
              </>
            )}
          </section>

          {/* STORE PROMISE BANNER */}
          <section className="vdh-bottom-banner">
            <div className="vdh-bottom-icon">
              <ShoppingBag size={35} />
            </div>

            <div>
              <span>THANK YOU FOR SHOPPING WITH US</span>
              <h2>Discover. Choose. Shop.</h2>

              <p>
                Valuedam Online Store: Your one-stop shop for digital and
                physical products.
              </p>
            </div>

            <a href="#vdh-products">
              Continue shopping
              <ArrowRight size={17} />
            </a>
          </section>
        </div>
      </main>

      <StoreFooter />
    </>
  );
}
