
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Image as ImageIcon,
  Heart,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
  ChevronDown,
  Share2,
  Copy,
  MessageCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { sanitizeProductDescription } from './productDescription';
import './store.css';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';

const BUCKET = 'store-product-images';
const CART_KEY = 'valuedam_store_cart';
const RECENT_KEY = 'valuedam_store_recently_viewed';

function formatPrice(value) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function getImageUrl(image) {
  if (image?.external_url) return image.external_url;

  if (image?.storage_path && supabase) {
    return supabase.storage
      .from(BUCKET)
      .getPublicUrl(image.storage_path).data.publicUrl;
  }

  return '';
}


async function attachProductImages(productRows) {
  const rows = Array.isArray(productRows) ? productRows : [];
  if (!rows.length || !supabase) return rows;

  const productIds = rows.map((item) => item?.id).filter(Boolean);
  if (!productIds.length) return rows;

  try {
    const { data: imageRows, error } = await supabase
      .from('store_product_images')
      .select('product_id, storage_path, external_url, is_primary, sort_order')
      .in('product_id', productIds)
      .order('is_primary', { ascending: false })
      .order('sort_order', { ascending: true });

    if (error) {
      console.warn('Recommendation product images could not be loaded:', error);
      return rows;
    }

    const imageByProduct = new Map();
    (imageRows || []).forEach((image) => {
      const url = getImageUrl(image);
      if (url && !imageByProduct.has(image.product_id)) {
        imageByProduct.set(image.product_id, url);
      }
    });

    return rows.map((item) => ({
      ...item,
      image_url: imageByProduct.get(item.id) || item.image_url || '',
    }));
  } catch (error) {
    console.warn('Recommendation product images could not be loaded:', error);
    return rows;
  }
}

function getSafeAffiliateUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function ProductImage({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className={`store-detail-placeholder ${className}`}>
        <ImageIcon size={42} strokeWidth={1.4} />
        <span>Product image unavailable</span>
      </div>
    );
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt || 'Valuedam Store product'}
      onError={() => setFailed(true)}
    />
  );
}

function RecommendationCard({ item, label = '' }) {
  const image = item?.image_url || '';

  return (
    <Link to={`/store/product/${item.slug}`} className="valuedam-recommendation-card">
      <div className="valuedam-recommendation-image">
        {image ? (
          <img src={image} alt={item.name || 'Product'} loading="lazy" />
        ) : (
          <div className="valuedam-recommendation-no-image">
            <ImageIcon size={28} />
            <span>Image unavailable</span>
          </div>
        )}
        {label && <span className="valuedam-recommendation-label">{label}</span>}
      </div>
      <div className="valuedam-recommendation-copy">
        <h3>{item.name}</h3>
        <div className="valuedam-recommendation-price">
          <strong>{formatPrice(item.price)}</strong>
          {Number(item.compare_at_price || 0) > Number(item.price || 0) && (
            <del>{formatPrice(item.compare_at_price)}</del>
          )}
        </div>
      </div>
    </Link>
  );
}

function StarRating({ rating = 0, size = 16, showValue = false }) {
  const roundedRating = Math.round(Number(rating) || 0);

  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}
      aria-label={`${Number(rating || 0).toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          fill={star <= roundedRating ? '#f5b82e' : 'none'}
          color={star <= roundedRating ? '#d99a00' : '#cbd5e1'}
          strokeWidth={1.8}
        />
      ))}

      {showValue && (
        <strong style={{ marginLeft: 6, color: '#334155', fontSize: 14 }}>
          {Number(rating || 0).toFixed(1)}
        </strong>
      )}
    </span>
  );
}

function formatReviewDate(value) {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function readCart() {
  try {
    const saved = localStorage.getItem(CART_KEY);
    const parsed = saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function StoreProduct() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [affiliateDetails, setAffiliateDetails] = useState(null);
  const [affiliateLookupFailed, setAffiliateLookupFailed] = useState(false);
  const [categoryInfo, setCategoryInfo] = useState(null);
  const [productTags, setProductTags] = useState([]);
  const [images, setImages] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cartMessage, setCartMessage] = useState('');
  const [buyNowText, setBuyNowText] = useState('Buy Now');
  const [wishlistSaved, setWishlistSaved] = useState(false);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [wishlistMessage, setWishlistMessage] = useState('');
  const [shareMessage, setShareMessage] = useState('');

  // Description starts compact. Customers can expand it when needed.
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [recentProducts, setRecentProducts] = useState([]);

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

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProduct() {
      setLoading(true);
      setError('');
      setProduct(null);
      setAffiliateDetails(null);
      setAffiliateLookupFailed(false);
      setCategoryInfo(null);
      setProductTags([]);
      setImages([]);
      setReviews([]);
      setReviewsLoading(true);
      setSelectedImage('');
      setQuantity(1);
      setCartMessage('');
      setWishlistSaved(false);
      setWishlistMessage('');
      setShareMessage('');
      setDescriptionExpanded(false);
      setRelatedProducts([]);
      setRecentProducts([]);

      if (!supabase) {
        setError(
          'The store connection is not configured. Please try again later.'
        );
        setLoading(false);
        return;
      }

      try {
        const { data, error: productError } = await supabase
          .from('store_products')
          .select('*')
          .eq('slug', slug)
          .eq('status', 'active')
          .maybeSingle();

        if (cancelled) return;

        if (productError) {
          console.error('Store product loading error:', productError);
          setError('We could not load this product. Please try again.');
          setLoading(false);
          return;
        }

        if (!data) {
          setError(
            'This product could not be found or is no longer available.'
          );
          setLoading(false);
          return;
        }

        setProduct(data);

        // Load related products. Prefer the same category, then fall back
        // to other active products so the recommendation shelf is not hidden
        // just because this product has no category or category peers.
        let relatedRows = [];
        let relatedError = null;

        if (data.category_id) {
          const result = await supabase
            .from('store_products')
            .select('id, name, slug, price, compare_at_price, image_url, category_id')
            .eq('status', 'active')
            .eq('category_id', data.category_id)
            .neq('id', data.id)
            .limit(8);
          relatedRows = result.data || [];
          relatedError = result.error;
        }

        if (!relatedError && (!relatedRows || relatedRows.length === 0)) {
          const fallbackResult = await supabase
            .from('store_products')
            .select('id, name, slug, price, compare_at_price, image_url, category_id')
            .eq('status', 'active')
            .neq('id', data.id)
            .order('created_at', { ascending: false })
            .limit(8);
          relatedRows = fallbackResult.data || [];
          relatedError = fallbackResult.error;
        }

        if (!cancelled) {
          if (relatedError) {
            console.warn('Product recommendations could not be loaded:', relatedError);
            setRelatedProducts([]);
          } else {
            const relatedWithImages = await attachProductImages(relatedRows || []);
            if (!cancelled) setRelatedProducts(relatedWithImages);
          }
        }

        // Check wishlist state for signed-in customers.
        try {
          const { data: authData } = await supabase.auth.getUser();
          const customer = authData?.user;

          if (customer && !cancelled) {
            const { data: savedRow, error: wishlistError } = await supabase
              .from('store_customer_wishlist_items')
              .select('id')
              .eq('user_id', customer.id)
              .eq('product_id', data.id)
              .maybeSingle();

            if (!wishlistError && !cancelled) {
              setWishlistSaved(Boolean(savedRow));
            }
          }
        } catch (wishlistLoadError) {
          console.warn(
            'Wishlist status could not be checked:',
            wishlistLoadError
          );
        }

        const [categoryResult, tagsResult, affiliateResult] =
          await Promise.all([
            data.category_id
              ? supabase
                  .from('store_categories')
                  .select('id,name,slug')
                  .eq('id', data.category_id)
                  .maybeSingle()
              : Promise.resolve({ data: null, error: null }),

            supabase
              .from('store_product_tags')
              .select('tag_id,store_tags(id,name,slug)')
              .eq('product_id', data.id),

            supabase
              .from('store_product_affiliate_details')
              .select('product_id, partner_name, affiliate_url, button_text')
              .eq('product_id', data.id)
              .maybeSingle(),
          ]);

        if (!cancelled) {
          if (!categoryResult.error) {
            setCategoryInfo(categoryResult.data || null);
          }

          if (!tagsResult.error) {
            setProductTags(
              (tagsResult.data || [])
                .map((row) =>
                  Array.isArray(row.store_tags)
                    ? row.store_tags[0]
                    : row.store_tags
                )
                .filter(Boolean)
            );
          }

          if (affiliateResult.error) {
            console.error(
              'Affiliate product details could not be verified:',
              affiliateResult.error
            );
            setAffiliateLookupFailed(true);
          } else {
            setAffiliateDetails(affiliateResult.data || null);
          }
        }

        const { data: imageRows, error: imageError } = await supabase
          .from('store_product_images')
          .select(
            'id, product_id, storage_path, external_url, alt_text, is_primary, sort_order'
          )
          .eq('product_id', data.id)
          .order('is_primary', { ascending: false })
          .order('sort_order', { ascending: true });

        if (cancelled) return;

        if (imageError) {
          console.error(
            'Store product images loading error:',
            imageError
          );
        }

        const usableImages = (imageRows || [])
          .map((image) => ({
            ...image,
            url: getImageUrl(image),
          }))
          .filter((image) => image.url);

        setImages(usableImages);

        const fallbackImage =
          typeof data.image_url === 'string' ? data.image_url : '';

        setSelectedImage(usableImages[0]?.url || fallbackImage);

        // Save the resolved primary image so recently viewed cards retain
        // thumbnails even when images live in store_product_images.
        try {
          const previous = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
          const safePrevious = Array.isArray(previous) ? previous : [];
          const recentEntry = {
            id: data.id,
            slug: data.slug,
            name: data.name,
            price: Number(data.price || 0),
            image_url: usableImages[0]?.url || fallbackImage || '',
            viewed_at: new Date().toISOString(),
          };
          const nextRecent = [
            recentEntry,
            ...safePrevious.filter((item) => item?.id !== data.id),
          ].slice(0, 12);
          const previousEntries = nextRecent.filter(
            (item) => item?.id !== data.id && item?.slug && item?.name
          );
          const recentWithImages = await attachProductImages(previousEntries);
          if (cancelled) return;
          const imageMap = new Map(
            recentWithImages.map((item) => [item.id, item.image_url || ''])
          );
          const hydratedRecent = nextRecent.map((item) => ({
            ...item,
            image_url: item.id === data.id
              ? recentEntry.image_url
              : imageMap.get(item.id) || item.image_url || '',
          }));
          localStorage.setItem(RECENT_KEY, JSON.stringify(hydratedRecent));
          setRecentProducts(
            hydratedRecent
              .filter((item) => item?.id !== data.id && item?.slug && item?.name)
              .slice(0, 8)
          );
        } catch (recentError) {
          console.warn('Recently viewed history could not be saved:', recentError);
        }

        // Only approved reviews are visible to shoppers.
        const { data: reviewRows, error: reviewsError } = await supabase
          .from('store_product_reviews')
          .select(
            'id, customer_display_name, rating, title, review_text, verified_purchase, created_at'
          )
          .eq('product_id', data.id)
          .eq('status', 'approved')
          .order('created_at', { ascending: false });

        if (cancelled) return;

        if (reviewsError) {
          console.warn(
            'Product reviews could not be loaded:',
            reviewsError
          );
          setReviews([]);
        } else {
          setReviews(reviewRows || []);
        }

        setReviewsLoading(false);
        setLoading(false);
      } catch (loadError) {
        if (cancelled) return;

        console.error(
          'Unexpected store product loading error:',
          loadError
        );

        setError('We could not load this product. Please try again.');
        setLoading(false);
      }
    }

    loadProduct();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const isAffiliateProduct = Boolean(affiliateDetails);
  const affiliateUrl = getSafeAffiliateUrl(affiliateDetails?.affiliate_url);

  const isOutOfStock = Boolean(
    !isAffiliateProduct &&
      product?.track_inventory &&
      Number(product?.stock_quantity || 0) < 1
  );

  const availableQuantity = product?.track_inventory
    ? Math.max(0, Number(product.stock_quantity || 0))
    : 99;

  const productDescription = useMemo(
    () =>
      product?.description ||
      product?.long_description ||
      product?.short_description ||
      'Product information will be updated soon.',
    [product]
  );

  const safeProductDescription = useMemo(
    () => sanitizeProductDescription(productDescription),
    [productDescription]
  );

  async function toggleWishlist() {
    if (!product || wishlistBusy) return;

    setWishlistBusy(true);
    setWishlistMessage('');

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const customer = authData?.user;

      if (!customer) {
        navigate('/store/login');
        return;
      }

      if (wishlistSaved) {
        const { error: removeError } = await supabase
          .from('store_customer_wishlist_items')
          .delete()
          .eq('user_id', customer.id)
          .eq('product_id', product.id);

        if (removeError) throw removeError;

        setWishlistSaved(false);
        setWishlistMessage('Removed from your wishlist.');
      } else {
        const { error: addError } = await supabase
          .from('store_customer_wishlist_items')
          .insert({
            user_id: customer.id,
            product_id: product.id,
          });

        if (addError && addError.code !== '23505') throw addError;

        setWishlistSaved(true);
        setWishlistMessage('Saved to your wishlist.');
      }
    } catch (wishlistError) {
      setWishlistMessage(
        wishlistError.message ||
          'We could not update your wishlist. Please try again.'
      );
    } finally {
      setWishlistBusy(false);
    }
  }

  function getProductShareUrl() {
    if (typeof window === 'undefined') return '';
    return window.location.href;
  }

  async function copyProductLink() {
    const url = getProductShareUrl();
    if (!url) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const field = document.createElement('textarea');
        field.value = url;
        field.setAttribute('readonly', '');
        field.style.position = 'absolute';
        field.style.left = '-9999px';
        document.body.appendChild(field);
        field.select();
        document.execCommand('copy');
        field.remove();
      }
      setShareMessage('Product link copied. Share it with anyone.');
    } catch (shareError) {
      setShareMessage('Unable to copy automatically. You can copy the page address from your browser.');
    }
  }

  async function shareProduct() {
    const url = getProductShareUrl();
    if (!url) return;
    const shareData = {
      title: product?.name || 'Valuedam Store product',
      text: `Check out ${product?.name || 'this product'} on Valuedam Online Store.`,
      url,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await copyProductLink();
      }
    } catch (shareError) {
      if (shareError?.name !== 'AbortError') {
        setShareMessage('Sharing is unavailable on this browser. Use one of the share links below.');
      }
    }
  }

  function addToCart(goToCheckout = false) {
    if (
      !product ||
      isAffiliateProduct ||
      affiliateLookupFailed ||
      isOutOfStock
    ) {
      return;
    }

    try {
      const cart = readCart();

      const existingIndex = cart.findIndex(
        (item) => item.product_id === product.id
      );

      const existingQuantity =
        existingIndex >= 0
          ? Number(cart[existingIndex].quantity || 0)
          : 0;

      const nextQuantity = existingQuantity + quantity;

      if (
        product.track_inventory &&
        nextQuantity > Number(product.stock_quantity || 0)
      ) {
        setCartMessage(
          `Only ${product.stock_quantity} item(s) are currently available.`
        );
        return;
      }

      const imageUrl = selectedImage || '';

      if (existingIndex >= 0) {
        cart[existingIndex] = {
          ...cart[existingIndex],
          slug: product.slug,
          name: product.name,
          price: Number(product.price || 0),
          quantity: nextQuantity,
          image_url: imageUrl,
        };
      } else {
        cart.push({
          product_id: product.id,
          slug: product.slug,
          name: product.name,
          price: Number(product.price || 0),
          quantity,
          image_url: imageUrl,
        });
      }

      localStorage.setItem(CART_KEY, JSON.stringify(cart));

      window.dispatchEvent(new Event('valuedam-cart-updated'));

      setCartMessage('Added to your cart successfully.');

      if (goToCheckout) {
        navigate('/store/checkout');
      }
    } catch (cartError) {
      console.error('Unable to save store cart:', cartError);

      setCartMessage(
        'We could not save your cart. Please check your browser settings.'
      );
    }
  }

  if (loading) {
    return (
      <>
        <StoreHeader />

        <main className="store-detail-page">
          <div className="store-detail-status">
            <span className="store-detail-spinner" />
            <p>Loading product details...</p>
          </div>
        </main>

        <StoreFooter />
      </>
    );
  }

  if (error || !product) {
    return (
      <>
        <StoreHeader />

        <main className="store-detail-page">
          <Link to="/store" className="store-detail-back">
            <ArrowLeft size={18} /> Back to store
          </Link>

          <div className="store-detail-status store-detail-error">
            <Package size={36} />
            <h1>Product unavailable</h1>
            <p>{error || 'This product is not available.'}</p>

            <Link to="/store" className="store-detail-primary-link">
              Browse the store
            </Link>
          </div>
        </main>

        <StoreFooter />
      </>
    );
  }

  const comparePrice = Number(product.compare_at_price || 0);
  const currentPrice = Number(product.price || 0);
  const hasDiscount = comparePrice > currentPrice;

  const categoryName =
    categoryInfo?.name ||
    product.category_name ||
    product.category ||
    'Store product';

  const averageRating = reviews.length
    ? reviews.reduce(
        (sum, review) => sum + Number(review.rating || 0),
        0
      ) / reviews.length
    : 0;

  return (
    <>
      <StoreHeader />

      <main className="store-detail-page valuedam-product-page">
        <nav className="store-detail-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <ChevronRight size={15} />
          <Link to="/store">Valuedam Store</Link>
          <ChevronRight size={15} />
          <span>{product.name}</span>
        </nav>

        <Link to="/store" className="store-detail-back">
          <ArrowLeft size={18} /> Continue shopping
        </Link>

        <section className="store-detail-layout valuedam-product-layout">
          {/* Product image gallery */}
          <div className="store-detail-gallery valuedam-product-gallery">
            <div className="store-detail-main-image valuedam-main-image">
              <ProductImage src={selectedImage} alt={product.name} />

              {product.featured && (
                <span className="store-detail-featured">Featured</span>
              )}

              {isAffiliateProduct && (
                <span className="valuedam-affiliate-badge">
                  Affiliate Product
                </span>
              )}
            </div>

            {images.length > 1 && (
              <div
                className="store-detail-thumbnails valuedam-product-thumbnails"
                aria-label="Product images"
              >
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={image.id}
                    className={
                      selectedImage === image.url
                        ? 'store-detail-thumb active'
                        : 'store-detail-thumb'
                    }
                    onClick={() => setSelectedImage(image.url)}
                    aria-label={`View product image ${index + 1}`}
                    aria-pressed={selectedImage === image.url}
                  >
                    <ProductImage
                      src={image.url}
                      alt={image.alt_text || product.name}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Compact product information and purchase area */}
          <div className="store-detail-info valuedam-product-info">
            <p className="store-detail-category">
              {categoryInfo?.slug ? (
                <Link
                  to={`/store?category=${encodeURIComponent(
                    categoryInfo.slug
                  )}`}
                >
                  {categoryName}
                </Link>
              ) : (
                categoryName
              )}
            </p>

            {productTags.length > 0 && (
              <div className="store-detail-tags">
                {productTags.map((item) => (
                  <Link
                    key={item.id}
                    to={`/store?tag=${encodeURIComponent(item.slug)}`}
                  >
                    #{item.name}
                  </Link>
                ))}
              </div>
            )}

            <h1 className="valuedam-product-title">{product.name}</h1>

            <div className="valuedam-product-social-row">
              {!reviewsLoading && (
                <a href="#product-reviews" className="valuedam-rating-link">
                  {reviews.length > 0 ? (
                    <>
                      <StarRating rating={averageRating} size={15} />
                      <strong>{averageRating.toFixed(1)}</strong>
                      <span>
                        ({reviews.length}{' '}
                        {reviews.length === 1 ? 'review' : 'reviews'})
                      </span>
                    </>
                  ) : (
                    <span>No reviews yet · Be the first to review</span>
                  )}
                </a>
              )}

              <span className="valuedam-social-divider" />

              <button
                type="button"
                onClick={toggleWishlist}
                disabled={wishlistBusy}
                aria-pressed={wishlistSaved}
                className={
                  wishlistSaved
                    ? 'valuedam-wishlist-button saved'
                    : 'valuedam-wishlist-button'
                }
              >
                <Heart
                  size={17}
                  fill={wishlistSaved ? 'currentColor' : 'none'}
                />
                {wishlistBusy
                  ? 'Saving...'
                  : wishlistSaved
                    ? 'Saved'
                    : 'Wishlist'}
              </button>

              <div className="valuedam-share-actions" aria-label="Share this product">
                <button type="button" onClick={shareProduct} className="valuedam-share-button" title="Share product">
                  <Share2 size={16} /> <span>Share</span>
                </button>
                <button type="button" onClick={copyProductLink} className="valuedam-share-button" title="Copy product link">
                  <Copy size={15} /> <span>Copy link</span>
                </button>
                <a
                  className="valuedam-share-button"
                  href={`https://wa.me/?text=${encodeURIComponent(`Check out ${product.name} on Valuedam Online Store: ${typeof window !== 'undefined' ? window.location.href : ''}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share on WhatsApp"
                >
                  <MessageCircle size={16} /> <span>WhatsApp</span>
                </a>
                <a
                  className="valuedam-share-button valuedam-share-letter"
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(typeof window !== 'undefined' ? window.location.href : '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share on Facebook"
                >FB</a>
                <a
                  className="valuedam-share-button valuedam-share-letter"
                  href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(typeof window !== 'undefined' ? window.location.href : '')}&text=${encodeURIComponent(product.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Share on X"
                >X</a>
              </div>
            </div>

            {shareMessage && <p className="valuedam-share-message" role="status">{shareMessage}</p>}

            {wishlistMessage && (
              <p className="valuedam-inline-message" role="status">
                {wishlistMessage}
              </p>
            )}

            {product.short_description && (
              <p className="store-detail-short-description valuedam-short-description">
                {product.short_description}
              </p>
            )}

            {affiliateLookupFailed && (
              <div className="valuedam-warning" role="alert">
                We could not verify the purchase destination for this product.
                Purchasing is temporarily unavailable. Please try again later.
              </div>
            )}

            {isAffiliateProduct && (
              <div className="valuedam-affiliate-notice">
                <strong>
                  Affiliate product
                  {affiliateDetails.partner_name
                    ? ` · ${affiliateDetails.partner_name}`
                    : ''}
                </strong>
                <p>
                  Payment, order fulfilment and delivery are handled by the
                  partner, not Valuedam. Your purchase will be completed on
                  the partner's website.
                </p>
              </div>
            )}

            <div className="store-detail-price-row valuedam-price-row">
              <strong>{formatPrice(currentPrice)}</strong>

              {hasDiscount && (
                <>
                  <del>{formatPrice(comparePrice)}</del>
                  <span className="store-detail-discount">
                    Save{' '}
                    {Math.round(
                      ((comparePrice - currentPrice) / comparePrice) * 100
                    )}
                    %
                  </span>
                </>
              )}
            </div>

            {!isAffiliateProduct && (
              <div
                className={
                  isOutOfStock
                    ? 'store-detail-stock unavailable'
                    : 'store-detail-stock'
                }
              >
                <span className="store-detail-stock-dot" />

                {isOutOfStock
                  ? 'Currently out of stock'
                  : product.track_inventory
                    ? `${product.stock_quantity} available`
                    : 'Available to order'}
              </div>
            )}

            {/* Purchase actions */}
            {isAffiliateProduct ? (
              <div className="store-detail-purchase valuedam-purchase-area">
                {affiliateUrl ? (
                  <a
                    className="store-detail-buy-button"
                    href={affiliateUrl}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textDecoration: 'none',
                      textAlign: 'center',
                    }}
                  >
                    {String(
                      affiliateDetails.button_text || 'View Offer'
                    ).trim().slice(0, 60) || 'View Offer'}
                  </a>
                ) : (
                  <button
                    type="button"
                    className="store-detail-buy-button"
                    disabled
                    aria-disabled="true"
                  >
                    Offer unavailable
                  </button>
                )}
              </div>
            ) : affiliateLookupFailed ? (
              <div className="store-detail-purchase valuedam-purchase-area">
                <button
                  type="button"
                  className="store-detail-buy-button"
                  disabled
                  aria-disabled="true"
                >
                  Purchase temporarily unavailable
                </button>
              </div>
            ) : !isOutOfStock ? (
              <div className="store-detail-purchase valuedam-purchase-area">
                <div className="store-detail-quantity">
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((value) => Math.max(1, value - 1))
                    }
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus size={16} />
                  </button>

                  <span aria-live="polite">{quantity}</span>

                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((value) =>
                        Math.min(availableQuantity, value + 1)
                      )
                    }
                    disabled={quantity >= availableQuantity}
                    aria-label="Increase quantity"
                  >
                    <Plus size={16} />
                  </button>
                </div>

                <button
                  type="button"
                  className="store-detail-add-button"
                  onClick={() => addToCart(false)}
                >
                  <ShoppingCart size={19} />
                  Add to cart
                </button>

                <button
                  type="button"
                  className="store-detail-buy-button"
                  onClick={() => addToCart(true)}
                >
                  {buyNowText}
                </button>
              </div>
            ) : null}

            {cartMessage && (
              <p className="store-detail-cart-message" role="status">
                {cartMessage}
              </p>
            )}

            {/* Shopping assurances */}
            <div className="store-detail-assurances valuedam-assurances">
              {isAffiliateProduct ? (
                <>
                  <div>
                    <ShieldCheck size={21} />
                    <span>
                      <strong>Partner website</strong>
                      <small>Review the partner's terms before purchase</small>
                    </span>
                  </div>

                  <div>
                    <Truck size={21} />
                    <span>
                      <strong>Partner fulfilment</strong>
                      <small>Delivery is arranged by the partner</small>
                    </span>
                  </div>

                  <div>
                    <Check size={21} />
                    <span>
                      <strong>Partner order support</strong>
                      <small>Contact the partner about your order</small>
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <ShieldCheck size={21} />
                    <span>
                      <strong>Trusted shopping</strong>
                      <small>Shop with confidence</small>
                    </span>
                  </div>

                  <div>
                    <Truck size={21} />
                    <span>
                      <strong>Delivery information</strong>
                      <small>Confirmed during checkout</small>
                    </span>
                  </div>

                  <div>
                    <Check size={21} />
                    <span>
                      <strong>Order support</strong>
                      <small>Help when you need it</small>
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Compact expandable product description */}
            <section className="valuedam-description-card">
              <div className="valuedam-description-heading">
                <h2>Product details</h2>
                <span>About this item</span>
              </div>

              <div
                className={
                  descriptionExpanded
                    ? 'valuedam-description-content expanded'
                    : 'valuedam-description-content collapsed'
                }
              >
                <div
                  className="store-detail-rich-description"
                  dangerouslySetInnerHTML={{
                    __html: safeProductDescription,
                  }}
                />
              </div>

              <button
                type="button"
                className="valuedam-description-toggle"
                onClick={() =>
                  setDescriptionExpanded((current) => !current)
                }
                aria-expanded={descriptionExpanded}
              >
                {descriptionExpanded ? 'Show less' : 'Read more'}
                <ChevronDown
                  size={17}
                  className={
                    descriptionExpanded
                      ? 'valuedam-description-chevron rotated'
                      : 'valuedam-description-chevron'
                  }
                />
              </button>
            </section>

          </div>
        </section>

        {/* Customer reviews */}
        <section
          id="product-reviews"
          aria-labelledby="product-reviews-heading"
          className="valuedam-reviews-section"
        >
          <div className="valuedam-reviews-heading">
            <div>
              <h2 id="product-reviews-heading">Customer reviews</h2>

              {reviewsLoading ? (
                <p>Loading customer reviews...</p>
              ) : reviews.length > 0 ? (
                <div className="valuedam-review-summary">
                  <StarRating
                    rating={averageRating}
                    size={19}
                    showValue
                  />
                  <span>
                    Based on {reviews.length}{' '}
                    {reviews.length === 1 ? 'review' : 'reviews'}
                  </span>
                </div>
              ) : (
                <p>This product has no approved reviews yet.</p>
              )}
            </div>
          </div>

          {!reviewsLoading && reviews.length > 0 && (
            <div className="valuedam-review-list">
              {reviews.map((review) => (
                <article key={review.id} className="valuedam-review-card">
                  <div className="valuedam-review-top">
                    <div>
                      <strong>
                        {review.customer_display_name || 'Verified Customer'}
                      </strong>

                      {review.verified_purchase && (
                        <span className="valuedam-verified-badge">
                          Verified purchase
                        </span>
                      )}
                    </div>

                    <time dateTime={review.created_at}>
                      {formatReviewDate(review.created_at)}
                    </time>
                  </div>

                  <div className="valuedam-review-stars">
                    <StarRating rating={review.rating} size={16} />
                  </div>

                  {review.title && <h3>{review.title}</h3>}

                  <p>{review.review_text}</p>
                </article>
              ))}
            </div>
          )}
        </section>

        {(relatedProducts.length > 0 || recentProducts.length > 0) && (
          <section className="valuedam-recommendations">
            {relatedProducts.length > 0 && (
              <div className="valuedam-recommendation-section">
                <div className="valuedam-recommendation-heading">
                  <div>
                    <span>MORE TO EXPLORE</span>
                    <h2>Related products</h2>
                    <p>Discover more products in this category.</p>
                  </div>
                  {categoryInfo?.slug && (
                    <Link to={`/store?category=${encodeURIComponent(categoryInfo.slug)}`}>
                      View category <ChevronRight size={16} />
                    </Link>
                  )}
                </div>
                <div className="valuedam-recommendation-grid">
                  {relatedProducts.map((item) => (
                    <RecommendationCard key={item.id} item={item} />
                  ))}
                </div>
              </div>
            )}

            {recentProducts.length > 0 && (
              <div className="valuedam-recommendation-section">
                <div className="valuedam-recommendation-heading">
                  <div>
                    <span>YOUR SHOPPING JOURNEY</span>
                    <h2>Recently viewed</h2>
                    <p>Pick up where you left off.</p>
                  </div>
                  <Link to="/store">Continue shopping <ChevronRight size={16} /></Link>
                </div>
                <div className="valuedam-recommendation-grid">
                  {recentProducts.map((item) => (
                    <RecommendationCard key={item.id} item={item} label="Viewed" />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      <StoreFooter />

      <style>{`
        /* AliExpress-inspired compact product layout */
        .valuedam-product-page {
          max-width: 1440px;
          margin: 0 auto;
          padding: 18px 24px 55px;
          color: #172033;
        }

        .valuedam-product-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
          align-items: start;
          gap: 34px;
          margin-top: 12px;
        }

        .valuedam-product-gallery {
          min-width: 0;
        }

        .valuedam-main-image {
          min-height: 390px;
          height: min(48vw, 510px);
          background: #f8f9fb;
          border: 1px solid #edf0f4;
          border-radius: 14px;
          overflow: hidden;
        }

        .valuedam-main-image img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .valuedam-affiliate-badge {
          position: absolute;
          top: 12px;
          left: 12px;
          z-index: 2;
          padding: 7px 11px;
          border-radius: 20px;
          background: #111827;
          color: #fff;
          font-size: 12px;
          font-weight: 700;
        }

        .valuedam-product-thumbnails {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          margin-top: 12px;
        }

        .valuedam-product-thumbnails .store-detail-thumb {
          width: 66px;
          height: 66px;
          border-radius: 9px;
          overflow: hidden;
          border: 1px solid #e5e7eb;
          background: #fff;
        }

        .valuedam-product-thumbnails .store-detail-thumb.active {
          border: 2px solid #e4a900;
        }

        .valuedam-product-thumbnails img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .valuedam-product-info {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .valuedam-product-info .store-detail-category {
          margin: 0;
          font-size: 12px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: .045em;
          color: #8a6500;
        }

        .valuedam-product-title {
          margin: 0;
          color: #172033;
          font-size: clamp(21px, 2.1vw, 29px);
          line-height: 1.3;
          font-weight: 800;
          overflow-wrap: anywhere;
        }

        .valuedam-product-social-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          min-height: 32px;
        }

        .valuedam-rating-link {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          color: #596579;
          text-decoration: none;
          font-size: 12px;
        }

        .valuedam-rating-link strong {
          color: #172033;
        }

        .valuedam-social-divider {
          width: 1px;
          height: 19px;
          background: #e1e5eb;
        }

        .valuedam-share-actions {
          display: inline-flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }

        .valuedam-share-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-height: 33px;
          padding: 6px 9px;
          border: 1px solid #e2e6ed;
          border-radius: 8px;
          background: #fff;
          color: #475467;
          font: inherit;
          font-size: 11px;
          font-weight: 750;
          text-decoration: none;
          cursor: pointer;
        }

        .valuedam-share-button:hover {
          border-color: #e5bd55;
          background: #fffbef;
          color: #805900;
        }

        .valuedam-share-letter {
          min-width: 33px;
          padding-inline: 8px;
          font-weight: 900;
        }

        .valuedam-share-message {
          margin: -3px 0 0;
          color: #667085;
          font-size: 11px;
          line-height: 1.5;
        }

        .valuedam-wishlist-button {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-height: 34px;
          padding: 6px 10px;
          border: 1px solid #e2e6ed;
          border-radius: 8px;
          background: #fff;
          color: #475467;
          font-size: 12px;
          font-weight: 750;
          cursor: pointer;
        }

        .valuedam-wishlist-button.saved {
          background: #fff4d6;
          border-color: #f0d58c;
          color: #8a5c00;
        }

        .valuedam-inline-message {
          margin: 0;
          color: #647084;
          font-size: 12px;
        }

        .valuedam-short-description {
          margin: 0;
          color: #596579;
          font-size: 13px;
          line-height: 1.55;
        }

        .valuedam-price-row {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 11px;
          margin-top: 3px;
        }

        .valuedam-price-row > strong {
          color: #d18b00;
          font-size: clamp(25px, 3vw, 34px);
          line-height: 1.2;
          font-weight: 900;
        }

        .valuedam-price-row del {
          color: #929baa;
          font-size: 14px;
        }

        .valuedam-price-row .store-detail-discount {
          padding: 5px 8px;
          border-radius: 5px;
          background: #fff0cf;
          color: #936000;
          font-size: 11px;
          font-weight: 800;
        }

        .valuedam-product-info .store-detail-stock {
          margin: 0;
          font-size: 12px;
        }

        /* Description is deliberately restricted in its initial state. */
        .valuedam-description-card {
          margin-top: 5px;
          padding: 14px 15px 10px;
          border: 1px solid #e8ebf0;
          border-radius: 11px;
          background: #fff;
        }

        .valuedam-description-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 9px;
        }

        .valuedam-description-heading h2 {
          margin: 0;
          color: #172033;
          font-size: 15px;
          font-weight: 850;
        }

        .valuedam-description-heading span {
          color: #8992a1;
          font-size: 11px;
        }

        .valuedam-description-content {
          position: relative;
          overflow: hidden;
          color: #596579;
          font-size: 14px;
          line-height: 1.75;
          overflow-wrap: anywhere;
          color: #475467;
          transition: max-height .25s ease;
        }

        .valuedam-description-content.collapsed {
          max-height: 125px;
        }

        .valuedam-description-content.collapsed::after {
          content: '';
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 42px;
          background: linear-gradient(transparent, #fff);
          pointer-events: none;
        }

        .valuedam-description-content.expanded {
          max-height: 5000px;
        }

        .valuedam-description-content .store-detail-rich-description {
          margin: 0;
          padding: 0;
        }

        .valuedam-description-content p {
          margin: 0 0 12px;
          color: #475467;
        }

        .valuedam-description-content strong,
        .valuedam-description-content b {
          color: #263247;
          font-weight: 750;
        }

        .valuedam-description-content li {
          margin: 0 0 6px;
          padding-left: 2px;
        }

        .valuedam-description-content a {
          color: #9a6a00;
          text-decoration: underline;
          text-underline-offset: 2px;
        }

        .valuedam-description-content blockquote {
          margin: 12px 0;
          padding: 10px 14px;
          border-left: 3px solid #f5b82e;
          background: #fffbef;
          color: #475467;
        }

        .valuedam-description-content h1,
        .valuedam-description-content h2,
        .valuedam-description-content h3,
        .valuedam-description-content h4 {
          margin: 10px 0 5px;
          color: #273449;
          font-size: 15px;
          font-weight: 750;
          line-height: 1.45;
        }

        .valuedam-description-content ul,
        .valuedam-description-content ol {
          margin: 5px 0 9px;
          padding-left: 20px;
        }

        .valuedam-description-content img {
          max-width: 100%;
          height: auto;
          border-radius: 7px;
        }

        .valuedam-description-content table {
          display: block;
          max-width: 100%;
          overflow-x: auto;
          border-collapse: collapse;
        }

        .valuedam-description-toggle {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          margin-top: 7px;
          padding: 5px 0;
          border: 0;
          background: transparent;
          color: #9a6a00;
          font-size: 12px;
          font-weight: 850;
          cursor: pointer;
        }

        .valuedam-description-chevron {
          transition: transform .2s ease;
        }

        .valuedam-description-chevron.rotated {
          transform: rotate(180deg);
        }

        .valuedam-purchase-area {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 3px;
        }

        .valuedam-purchase-area .store-detail-quantity {
          margin: 0;
        }

        .valuedam-purchase-area .store-detail-add-button,
        .valuedam-purchase-area .store-detail-buy-button {
          min-height: 45px;
          flex: 1 1 130px;
          border-radius: 8px;
          font-weight: 850;
        }

        .valuedam-purchase-area .store-detail-add-button {
          background: #fff4d6;
          border: 1px solid #edc75e;
          color: #755000;
        }

        .valuedam-purchase-area .store-detail-buy-button {
          background: #f5b82e;
          border: 1px solid #e7aa16;
          color: #241a05;
        }

        .valuedam-purchase-area button:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .valuedam-assurances {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          margin-top: 7px;
          padding: 13px 0;
          border-top: 1px solid #edf0f4;
          border-bottom: 1px solid #edf0f4;
        }

        .valuedam-assurances > div {
          display: flex;
          align-items: flex-start;
          gap: 7px;
          color: #9a6a00;
        }

        .valuedam-assurances span {
          display: grid;
          gap: 3px;
          min-width: 0;
        }

        .valuedam-assurances strong {
          color: #344054;
          font-size: 10px;
        }

        .valuedam-assurances small {
          color: #8992a1;
          font-size: 9px;
          line-height: 1.4;
        }

        .valuedam-warning,
        .valuedam-affiliate-notice {
          padding: 12px;
          border-radius: 9px;
          font-size: 12px;
          line-height: 1.6;
        }

        .valuedam-warning {
          border: 1px solid #fecaca;
          background: #fef2f2;
          color: #991b1b;
        }

        .valuedam-affiliate-notice {
          border: 1px solid #f5d98a;
          background: #fffbeb;
          color: #78350f;
        }

        .valuedam-affiliate-notice p {
          margin: 4px 0 0;
        }

        /* Reviews */
        .valuedam-reviews-section {
          margin-top: 35px;
          padding: 25px 0;
          border-top: 1px solid #e5e7eb;
        }

        .valuedam-reviews-heading h2 {
          margin: 0 0 8px;
          color: #111827;
          font-size: 22px;
        }

        .valuedam-reviews-heading p {
          margin: 0;
          color: #64748b;
          font-size: 13px;
        }

        .valuedam-review-summary {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .valuedam-review-summary span {
          color: #64748b;
          font-size: 13px;
        }

        .valuedam-review-list {
          display: grid;
          gap: 12px;
          margin-top: 18px;
        }

        .valuedam-review-card {
          padding: 17px;
          border: 1px solid #e5e7eb;
          border-radius: 11px;
          background: #fff;
        }

        .valuedam-review-top {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          flex-wrap: wrap;
        }

        .valuedam-review-top strong {
          color: #111827;
          font-size: 13px;
        }

        .valuedam-review-top time {
          color: #64748b;
          font-size: 12px;
        }

        .valuedam-verified-badge {
          display: inline-block;
          margin-left: 9px;
          padding: 3px 8px;
          border-radius: 20px;
          background: #ecfdf5;
          color: #047857;
          font-size: 10px;
          font-weight: 700;
        }

        .valuedam-review-stars {
          margin: 8px 0;
        }

        .valuedam-review-card h3 {
          margin: 0 0 6px;
          color: #111827;
          font-size: 14px;
        }

        .valuedam-review-card p {
          margin: 0;
          color: #475569;
          font-size: 13px;
          line-height: 1.7;
          white-space: pre-wrap;
        }

        /* Related and recently viewed product shelves */
        .valuedam-recommendations {
          display: grid;
          gap: 34px;
          margin-top: 38px;
        }

        .valuedam-recommendation-section {
          padding-top: 24px;
          border-top: 1px solid #e8ebf0;
        }

        .valuedam-recommendation-heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 16px;
        }

        .valuedam-recommendation-heading span {
          display: block;
          margin-bottom: 5px;
          color: #9a6a00;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: .12em;
        }

        .valuedam-recommendation-heading h2 {
          margin: 0;
          color: #172033;
          font-size: 21px;
          line-height: 1.25;
          font-weight: 850;
        }

        .valuedam-recommendation-heading p {
          margin: 5px 0 0;
          color: #667085;
          font-size: 13px;
          line-height: 1.5;
        }

        .valuedam-recommendation-heading > a {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          flex-shrink: 0;
          color: #8a6100;
          font-size: 12px;
          font-weight: 800;
          text-decoration: none;
        }

        .valuedam-recommendation-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 14px;
        }

        .valuedam-recommendation-card {
          min-width: 0;
          overflow: hidden;
          border: 1px solid #e8ebf0;
          border-radius: 11px;
          background: #fff;
          color: inherit;
          text-decoration: none;
          transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
        }

        .valuedam-recommendation-card:hover {
          transform: translateY(-3px);
          border-color: #e8c76f;
          box-shadow: 0 8px 22px rgba(16, 24, 40, .08);
        }

        .valuedam-recommendation-image {
          position: relative;
          display: grid;
          place-items: center;
          aspect-ratio: 1 / 1;
          overflow: hidden;
          background: #f7f8fa;
        }

        .valuedam-recommendation-image img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          mix-blend-mode: multiply;
        }

        .valuedam-recommendation-no-image {
          display: grid;
          justify-items: center;
          gap: 6px;
          color: #98a2b3;
          font-size: 10px;
        }

        .valuedam-recommendation-label {
          position: absolute;
          top: 8px;
          left: 8px;
          padding: 4px 7px;
          border-radius: 5px;
          background: #111827;
          color: #fff;
          font-size: 9px;
          font-weight: 800;
        }

        .valuedam-recommendation-copy {
          display: grid;
          gap: 9px;
          padding: 11px;
        }

        .valuedam-recommendation-copy h3 {
          display: -webkit-box;
          min-height: 38px;
          margin: 0;
          overflow: hidden;
          color: #344054;
          font-size: 12px;
          font-weight: 650;
          line-height: 1.5;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
        }

        .valuedam-recommendation-price {
          display: flex;
          align-items: baseline;
          flex-wrap: wrap;
          gap: 7px;
        }

        .valuedam-recommendation-price strong {
          color: #172033;
          font-size: 14px;
          font-weight: 850;
        }

        .valuedam-recommendation-price del {
          color: #98a2b3;
          font-size: 10px;
        }

        @media(max-width: 850px) {
          .valuedam-product-layout {
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
            gap: 20px;
          }

          .valuedam-main-image {
            min-height: 300px;
            height: 42vw;
          }

          .valuedam-assurances {
            grid-template-columns: 1fr;
          }

          .valuedam-recommendation-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
          }
        }

        @media(max-width: 650px) {
          .valuedam-product-page {
            padding: 12px 13px 35px;
          }

          .valuedam-product-layout {
            grid-template-columns: minmax(0, 1fr);
            gap: 18px;
          }

          .valuedam-main-image {
            height: min(90vw, 410px);
            min-height: 260px;
          }

          .valuedam-product-info {
            gap: 9px;
          }

          .valuedam-product-title {
            font-size: 21px;
          }

          .valuedam-share-actions {
            width: 100%;
          }

          .valuedam-price-row > strong {
            font-size: 27px;
          }

          .valuedam-description-card {
            padding: 12px;
          }

          .valuedam-purchase-area {
            display: grid;
            grid-template-columns: 1fr 1fr;
          }

          .valuedam-purchase-area .store-detail-quantity {
            grid-column: 1 / -1;
            justify-self: start;
          }

          .valuedam-purchase-area .store-detail-add-button,
          .valuedam-purchase-area .store-detail-buy-button {
            width: 100%;
            min-width: 0;
          }

          .valuedam-assurances {
            grid-template-columns: 1fr;
          }

          .valuedam-reviews-section {
            margin-top: 25px;
          }

          .valuedam-recommendation-heading {
            align-items: flex-start;
          }

          .valuedam-recommendation-heading h2 {
            font-size: 18px;
          }

          .valuedam-recommendation-heading > a {
            font-size: 11px;
          }

          .valuedam-recommendation-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
          }

          .valuedam-recommendation-copy {
            padding: 9px;
          }

          .valuedam-recommendation-copy h3 {
            font-size: 11px;
          }

          .valuedam-recommendation-price strong {
            font-size: 13px;
          }
        }
      `}</style>
    </>
  );
}
