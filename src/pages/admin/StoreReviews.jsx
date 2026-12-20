import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Star,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  ShieldCheck,
  MessageSquare,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

const FILTERS = [
  { value: 'all', label: 'All reviews' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getProductName(product) {
  if (!product) return 'Product no longer available';

  return (
    product.name ||
    product.title ||
    product.product_name ||
    product.slug ||
    'Store product'
  );
}

function StatusBadge({ status }) {
  const styles = {
    pending: {
      background: '#fff7e6',
      color: '#9a6700',
      label: 'Pending',
    },
    approved: {
      background: '#eaf8ef',
      color: '#16703b',
      label: 'Approved',
    },
    rejected: {
      background: '#fff0f0',
      color: '#b42318',
      label: 'Rejected',
    },
  };

  const item = styles[status] || styles.pending;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '5px 9px',
        borderRadius: 20,
        background: item.background,
        color: item.color,
        fontSize: 11,
        fontWeight: 800,
      }}
    >
      {item.label}
    </span>
  );
}

function RatingStars({ rating }) {
  return (
    <div
      aria-label={`${rating} out of 5 stars`}
      style={{ display: 'flex', gap: 3, alignItems: 'center' }}
    >
      {[1, 2, 3, 4, 5].map((number) => (
        <Star
          key={number}
          size={16}
          fill={number <= Number(rating) ? '#f5b82e' : 'none'}
          color={number <= Number(rating) ? '#d99a12' : '#cbd5e1'}
        />
      ))}
      <span style={{ marginLeft: 5, fontSize: 12, fontWeight: 800 }}>
        {rating}/5
      </span>
    </div>
  );
}

export default function StoreReviews() {
  const [reviews, setReviews] = useState([]);
  const [products, setProducts] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('pending');
  const [search, setSearch] = useState('');
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadReviews = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      const { data, error: reviewError } = await supabase
        .from('store_product_reviews')
        .select('*')
        .order('created_at', { ascending: false });

      if (reviewError) throw reviewError;

      const reviewRows = data || [];
      setReviews(reviewRows);

      const productIds = [
        ...new Set(reviewRows.map((review) => review.product_id).filter(Boolean)),
      ];

      if (productIds.length > 0) {
        const { data: productRows, error: productError } = await supabase
          .from('store_products')
          .select('*')
          .in('id', productIds);

        if (productError) {
          console.warn('Could not load review product details:', productError);
          setProducts({});
        } else {
          const productMap = {};

          (productRows || []).forEach((product) => {
            productMap[product.id] = product;
          });

          setProducts(productMap);
        }
      } else {
        setProducts({});
      }
    } catch (loadError) {
      console.error('Could not load product reviews:', loadError);
      setError(
        loadError?.message || 'Could not load product reviews. Please try again.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const counts = useMemo(() => {
    return {
      all: reviews.length,
      pending: reviews.filter((review) => review.status === 'pending').length,
      approved: reviews.filter((review) => review.status === 'approved').length,
      rejected: reviews.filter((review) => review.status === 'rejected').length,
    };
  }, [reviews]);

  const visibleReviews = useMemo(() => {
    const term = search.trim().toLowerCase();

    return reviews.filter((review) => {
      if (filter !== 'all' && review.status !== filter) return false;

      if (!term) return true;

      const product = products[review.product_id];
      const productName = getProductName(product);

      return [
        review.customer_display_name,
        review.title,
        review.review_text,
        productName,
        review.status,
        review.order_id,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [reviews, products, filter, search]);

  async function moderateReview(review, status) {
    if (!review?.id || !['approved', 'rejected'].includes(status)) return;

    let moderationNotes = null;

    if (status === 'rejected') {
      moderationNotes =
        window.prompt(
          'Optional: enter a reason or moderation note for rejecting this review.'
        ) || null;
    }

    const confirmed = window.confirm(
      status === 'approved'
        ? 'Approve this review? It will become visible on the public product page.'
        : 'Reject this review? It will remain hidden from the public product page.'
    );

    if (!confirmed) return;

    setProcessingId(review.id);
    setError('');
    setSuccess('');

    try {
      const { error: moderationError } = await supabase.rpc(
        'store_admin_moderate_product_review',
        {
          p_review_id: review.id,
          p_status: status,
          p_moderation_notes: moderationNotes,
        }
      );

      if (moderationError) throw moderationError;

      setSuccess(
        status === 'approved'
          ? 'Review approved. It can now appear on the product page.'
          : 'Review rejected. It will remain hidden from the public.'
      );

      await loadReviews(true);
    } catch (moderationError) {
      console.error('Review moderation failed:', moderationError);
      setError(
        moderationError?.message ||
          'The review could not be updated. Please try again.'
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="vd-reviews-page">
      <div className="vd-reviews-heading">
        <div>
          <span className="vd-reviews-eyebrow">VALUEDAM STORE</span>
          <h2>Product Reviews</h2>
          <p>
            Review customer feedback and moderate what appears on your product
            pages.
          </p>
        </div>

        <button
          type="button"
          className="vd-reviews-refresh"
          onClick={() => loadReviews(true)}
          disabled={refreshing || loading}
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'vd-reviews-spinning' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="vd-reviews-stats">
        <div className="vd-reviews-stat">
          <span>Total reviews</span>
          <strong>{counts.all}</strong>
        </div>

        <div className="vd-reviews-stat pending">
          <span>Pending</span>
          <strong>{counts.pending}</strong>
        </div>

        <div className="vd-reviews-stat approved">
          <span>Approved</span>
          <strong>{counts.approved}</strong>
        </div>

        <div className="vd-reviews-stat rejected">
          <span>Rejected</span>
          <strong>{counts.rejected}</strong>
        </div>
      </div>

      {error && (
        <div className="vd-reviews-alert error">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="vd-reviews-alert success">
          <CheckCircle2 size={17} />
          <span>{success}</span>
        </div>
      )}

      <div className="vd-reviews-toolbar">
        <div className="vd-reviews-filters">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.value}
              className={filter === item.value ? 'active' : ''}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              <span>{counts[item.value]}</span>
            </button>
          ))}
        </div>

        <label className="vd-reviews-search">
          <Search size={17} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search reviews..."
          />
        </label>
      </div>

      {loading ? (
        <div className="vd-reviews-state">
          <RefreshCw className="vd-reviews-spinning" size={23} />
          <span>Loading product reviews...</span>
        </div>
      ) : visibleReviews.length === 0 ? (
        <div className="vd-reviews-state">
          <MessageSquare size={30} />
          <strong>No reviews found</strong>
          <span>
            {filter === 'pending'
              ? 'There are no reviews waiting for moderation.'
              : 'No reviews match this filter or search.'}
          </span>
        </div>
      ) : (
        <div className="vd-reviews-list">
          {visibleReviews.map((review) => {
            const product = products[review.product_id];
            const isProcessing = processingId === review.id;

            return (
              <article className="vd-review-card" key={review.id}>
                <div className="vd-review-card-top">
                  <div className="vd-review-customer">
                    <div className="vd-review-avatar">
                      {(review.customer_display_name || 'C')
                        .trim()
                        .charAt(0)
                        .toUpperCase()}
                    </div>

                    <div>
                      <strong>
                        {review.customer_display_name || 'Customer'}
                      </strong>
                      <span>{formatDate(review.created_at)}</span>
                    </div>
                  </div>

                  <StatusBadge status={review.status} />
                </div>

                <div className="vd-review-product">
                  <span>PRODUCT</span>
                  <strong>{getProductName(product)}</strong>
                </div>

                <div className="vd-review-rating">
                  <RatingStars rating={review.rating} />

                  {review.verified_purchase && (
                    <span className="vd-review-verified">
                      <ShieldCheck size={14} />
                      Verified purchase
                    </span>
                  )}
                </div>

                {review.title && (
                  <h3 className="vd-review-title">{review.title}</h3>
                )}

                <p className="vd-review-text">{review.review_text}</p>

                {review.moderation_notes && (
                  <div className="vd-review-notes">
                    <strong>Moderation note:</strong> {review.moderation_notes}
                  </div>
                )}

                <div className="vd-review-meta">
                  <span>
                    <strong>Order:</strong>{' '}
                    {review.order_id
                      ? `${String(review.order_id).slice(0, 8)}…`
                      : '—'}
                  </span>
                  <span>
                    <strong>Review ID:</strong>{' '}
                    {String(review.id).slice(0, 8)}…
                  </span>
                </div>

                {review.status === 'pending' && (
                  <div className="vd-review-actions">
                    <button
                      type="button"
                      className="vd-review-approve"
                      onClick={() => moderateReview(review, 'approved')}
                      disabled={isProcessing}
                    >
                      <CheckCircle2 size={16} />
                      {isProcessing ? 'Processing...' : 'Approve review'}
                    </button>

                    <button
                      type="button"
                      className="vd-review-reject"
                      onClick={() => moderateReview(review, 'rejected')}
                      disabled={isProcessing}
                    >
                      <XCircle size={16} />
                      Reject
                    </button>
                  </div>
                )}

                {review.status === 'approved' && (
                  <div className="vd-review-approved-note">
                    <CheckCircle2 size={15} />
                    This review is approved for public display.
                  </div>
                )}

                {review.status === 'rejected' && (
                  <div className="vd-review-rejected-note">
                    <XCircle size={15} />
                    This review is hidden from the public.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <style>{`
        .vd-reviews-page {
          width: 100%;
          color: #172033;
        }

        .vd-reviews-page * {
          box-sizing: border-box;
        }

        .vd-reviews-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 22px;
        }

        .vd-reviews-eyebrow {
          color: #8a6a20;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 1.3px;
        }

        .vd-reviews-heading h2 {
          margin: 6px 0;
          color: #111827;
          font-size: clamp(22px, 3vw, 29px);
          font-weight: 850;
          letter-spacing: -0.8px;
        }

        .vd-reviews-heading p {
          max-width: 620px;
          margin: 0;
          color: #737e90;
          font-size: 13px;
          line-height: 1.6;
        }

        .vd-reviews-refresh {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 40px;
          padding: 9px 13px;
          border: 1px solid #dce2ea;
          border-radius: 9px;
          background: #fff;
          color: #344054;
          cursor: pointer;
          font-size: 12px;
          font-weight: 750;
        }

        .vd-reviews-refresh:disabled {
          cursor: not-allowed;
          opacity: 0.6;
        }

        .vd-reviews-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 20px;
        }

        .vd-reviews-stat {
          min-width: 0;
          padding: 16px;
          border: 1px solid #e6eaf0;
          border-radius: 12px;
          background: #fff;
        }

        .vd-reviews-stat span {
          display: block;
          color: #7b8495;
          font-size: 11px;
          font-weight: 700;
        }

        .vd-reviews-stat strong {
          display: block;
          margin-top: 7px;
          color: #172033;
          font-size: 25px;
          font-weight: 850;
        }

        .vd-reviews-stat.pending strong {
          color: #a66b00;
        }

        .vd-reviews-stat.approved strong {
          color: #168044;
        }

        .vd-reviews-stat.rejected strong {
          color: #b42318;
        }

        .vd-reviews-alert {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          margin-bottom: 15px;
          padding: 12px 14px;
          border-radius: 9px;
          font-size: 12px;
          line-height: 1.5;
        }

        .vd-reviews-alert.error {
          border: 1px solid #fecaca;
          background: #fff1f2;
          color: #991b1b;
        }

        .vd-reviews-alert.success {
          border: 1px solid #bbf7d0;
          background: #f0fdf4;
          color: #166534;
        }

        .vd-reviews-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          margin-bottom: 17px;
        }

        .vd-reviews-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }

        .vd-reviews-filters button {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-height: 35px;
          padding: 7px 10px;
          border: 1px solid #e0e5ec;
          border-radius: 8px;
          background: #fff;
          color: #596579;
          cursor: pointer;
          font-size: 11px;
          font-weight: 750;
        }

        .vd-reviews-filters button.active {
          border-color: #f5b82e;
          background: #fff8e7;
          color: #775000;
        }

        .vd-reviews-filters button span {
          display: inline-grid;
          min-width: 19px;
          height: 19px;
          place-items: center;
          padding: 0 5px;
          border-radius: 20px;
          background: #eef1f5;
          color: #596579;
          font-size: 10px;
        }

        .vd-reviews-filters button.active span {
          background: #f5b82e;
          color: #332300;
        }

        .vd-reviews-search {
          display: flex;
          align-items: center;
          gap: 8px;
          width: min(100%, 240px);
          min-height: 38px;
          padding: 0 11px;
          border: 1px solid #e0e5ec;
          border-radius: 9px;
          background: #fff;
          color: #8490a1;
        }

        .vd-reviews-search input {
          width: 100%;
          min-width: 0;
          border: 0;
          outline: 0;
          background: transparent;
          color: #172033;
          font: inherit;
          font-size: 12px;
        }

        .vd-reviews-list {
          display: grid;
          gap: 13px;
        }

        .vd-review-card {
          min-width: 0;
          padding: 18px;
          border: 1px solid #e5e9f0;
          border-radius: 13px;
          background: #fff;
          box-shadow: 0 3px 12px rgba(16, 24, 40, 0.025);
        }

        .vd-review-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .vd-review-customer {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .vd-review-avatar {
          display: grid;
          flex: 0 0 38px;
          width: 38px;
          height: 38px;
          place-items: center;
          border-radius: 50%;
          background: #fff2cf;
          color: #79520a;
          font-size: 15px;
          font-weight: 850;
        }

        .vd-review-customer strong,
        .vd-review-customer span {
          display: block;
        }

        .vd-review-customer strong {
          color: #202b3c;
          font-size: 13px;
          font-weight: 800;
        }

        .vd-review-customer span {
          margin-top: 3px;
          color: #8791a1;
          font-size: 10px;
        }

        .vd-review-product {
          display: flex;
          flex-direction: column;
          gap: 4px;
          margin-top: 16px;
        }

        .vd-review-product span {
          color: #8791a1;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .vd-review-product strong {
          color: #344054;
          font-size: 12px;
          font-weight: 750;
          overflow-wrap: anywhere;
        }

        .vd-review-rating {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 12px;
          margin-top: 13px;
        }

        .vd-review-verified {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #16703b;
          font-size: 10px;
          font-weight: 800;
        }

        .vd-review-title {
          margin: 13px 0 5px;
          color: #202b3c;
          font-size: 15px;
          font-weight: 800;
          overflow-wrap: anywhere;
        }

        .vd-review-text {
          margin: 9px 0 0;
          color: #536074;
          font-size: 13px;
          line-height: 1.75;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        .vd-review-notes {
          margin-top: 13px;
          padding: 10px 12px;
          border-radius: 8px;
          background: #f5f7fa;
          color: #596579;
          font-size: 11px;
          line-height: 1.6;
        }

        .vd-review-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 8px 18px;
          margin-top: 15px;
          padding-top: 12px;
          border-top: 1px solid #edf0f4;
          color: #8791a1;
          font-size: 10px;
        }

        .vd-review-meta strong {
          color: #647084;
        }

        .vd-review-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 15px;
        }

        .vd-review-actions button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 38px;
          padding: 9px 13px;
          border: 1px solid transparent;
          border-radius: 8px;
          cursor: pointer;
          font-size: 11px;
          font-weight: 800;
        }

        .vd-review-actions button:disabled {
          cursor: not-allowed;
          opacity: 0.55;
        }

        .vd-review-approve {
          background: #168044;
          color: #fff;
        }

        .vd-review-approve:hover:not(:disabled) {
          background: #116a38;
        }

        .vd-review-reject {
          border-color: #f3c5c5 !important;
          background: #fff;
          color: #b42318;
        }

        .vd-review-reject:hover:not(:disabled) {
          background: #fff1f2;
        }

        .vd-review-approved-note,
        .vd-review-rejected-note {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 14px;
          font-size: 11px;
          font-weight: 750;
        }

        .vd-review-approved-note {
          color: #168044;
        }

        .vd-review-rejected-note {
          color: #b42318;
        }

        .vd-reviews-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 10px;
          min-height: 220px;
          padding: 30px 18px;
          border: 1px dashed #dce2ea;
          border-radius: 12px;
          background: #fff;
          color: #8791a1;
          text-align: center;
          font-size: 12px;
        }

        .vd-reviews-state strong {
          color: #344054;
          font-size: 14px;
        }

        .vd-reviews-spinning {
          animation: vd-reviews-spin 0.8s linear infinite;
        }

        @keyframes vd-reviews-spin {
          to { transform: rotate(360deg); }
        }

        @media (max-width: 760px) {
          .vd-reviews-stats {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .vd-reviews-toolbar {
            align-items: stretch;
            flex-direction: column;
          }

          .vd-reviews-search {
            width: 100%;
          }
        }

        @media (max-width: 480px) {
          .vd-reviews-heading {
            align-items: flex-start;
          }

          .vd-reviews-refresh {
            min-width: 40px;
            padding: 9px;
            font-size: 0;
          }

          .vd-reviews-refresh svg {
            flex: 0 0 auto;
          }

          .vd-review-card {
            padding: 14px;
          }

          .vd-review-actions button {
            flex: 1 1 auto;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .vd-reviews-spinning {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}