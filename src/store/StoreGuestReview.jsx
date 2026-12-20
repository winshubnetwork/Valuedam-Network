
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LoaderCircle, Star } from 'lucide-react';
import { supabase } from '../lib/supabase';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';

const styles = `
  .vd-review-page {
    min-height: 65vh;
    background: #f8fafc;
    padding: 34px 18px 64px;
    color: #111827;
  }
  .vd-review-wrap { max-width: 820px; margin: 0 auto; }
  .vd-review-back {
    display: inline-flex; align-items: center; gap: 8px;
    color: #475569; text-decoration: none; font-weight: 650;
    margin: 0 0 20px;
  }
  .vd-review-card {
    background: #fff; border: 1px solid #e5e7eb; border-radius: 20px;
    padding: clamp(22px, 4vw, 38px);
    box-shadow: 0 12px 35px rgba(15, 23, 42, .06);
  }
  .vd-review-kicker {
    display: inline-flex; align-items: center; gap: 7px;
    background: #fff7df; color: #8a5b00; border-radius: 999px;
    padding: 7px 12px; font-size: 12px; font-weight: 800;
    letter-spacing: .04em; text-transform: uppercase;
  }
  .vd-review-card h1 {
    margin: 15px 0 8px;
    font-size: clamp(26px, 4vw, 36px);
    line-height: 1.15;
  }
  .vd-review-intro {
    color: #64748b; line-height: 1.65; margin: 0 0 25px;
  }
  .vd-review-product-list {
    display: grid; gap: 12px; margin: 22px 0;
  }
  .vd-review-product {
    border: 1px solid #e2e8f0; border-radius: 13px;
    padding: 15px 17px; display: flex; align-items: center;
    justify-content: space-between; gap: 14px;
  }
  .vd-review-product strong { display: block; color: #111827; }
  .vd-review-product small {
    display: block; color: #64748b; margin-top: 4px;
  }
  .vd-review-done {
    display: inline-flex; align-items: center; gap: 6px;
    color: #15803d; font-size: 13px; font-weight: 750;
    white-space: nowrap;
  }
  .vd-review-form {
    margin-top: 25px; padding-top: 24px;
    border-top: 1px solid #e5e7eb;
  }
  .vd-review-form label {
    display: block; color: #334155; font-size: 14px;
    font-weight: 750; margin: 17px 0 8px;
  }
  .vd-review-form select,
  .vd-review-form input,
  .vd-review-form textarea {
    width: 100%; box-sizing: border-box;
    border: 1px solid #cbd5e1; border-radius: 10px;
    padding: 12px 13px; background: #fff;
    color: #111827; font: inherit; outline: none;
  }
  .vd-review-form select:focus,
  .vd-review-form input:focus,
  .vd-review-form textarea:focus {
    border-color: #d69e00;
    box-shadow: 0 0 0 3px rgba(245,184,46,.18);
  }
  .vd-review-form textarea {
    min-height: 140px; resize: vertical; line-height: 1.55;
  }
  .vd-review-stars { display: flex; gap: 7px; flex-wrap: wrap; }
  .vd-review-star {
    border: 0; background: transparent; padding: 3px;
    cursor: pointer; color: #cbd5e1; line-height: 1;
  }
  .vd-review-star.active { color: #e3a008; }
  .vd-review-star:focus-visible {
    outline: 2px solid #d69e00; outline-offset: 3px;
    border-radius: 5px;
  }
  .vd-review-submit {
    display: inline-flex; align-items: center;
    justify-content: center; gap: 9px; width: 100%;
    border: 0; border-radius: 11px; padding: 14px 18px;
    margin-top: 20px; background: #f5b82e;
    color: #111827; font-weight: 850; font-size: 15px;
    cursor: pointer;
  }
  .vd-review-submit:disabled { opacity: .6; cursor: not-allowed; }
  .vd-review-alert {
    display: flex; align-items: flex-start; gap: 10px;
    border-radius: 11px; padding: 13px 14px;
    margin: 16px 0; font-size: 14px; line-height: 1.5;
  }
  .vd-review-alert.error {
    background: #fef2f2; color: #991b1b;
    border: 1px solid #fecaca;
  }
  .vd-review-alert.success {
    background: #f0fdf4; color: #166534;
    border: 1px solid #bbf7d0;
  }
  .vd-review-empty {
    text-align: center; padding: 25px 8px; color: #64748b;
  }
  .vd-review-empty svg { color: #16a34a; }
  .vd-review-footnote {
    color: #64748b; font-size: 12px;
    line-height: 1.55; margin: 15px 0 0;
  }
  @media (max-width: 560px) {
    .vd-review-product {
      align-items: flex-start; flex-direction: column;
    }
    .vd-review-done { white-space: normal; }
  }
`;

export default function StoreGuestReview() {
  const { token = '' } = useParams();

  const [items, setItems] = useState([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;

    async function loadReviewItems() {
      setLoading(true);
      setError('');

      if (!supabase) {
        if (active) {
          setError(
            'The store connection is unavailable. Please try again later.'
          );
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error: rpcError } = await supabase.rpc(
          'store_get_reviewable_order_items',
          { p_token: token }
        );

        if (rpcError) throw rpcError;
        if (!active) return;

        const rows = Array.isArray(data) ? data : [];
        setItems(rows);

        const firstUnreviewed = rows.find(
          (item) => !item.already_reviewed
        );

        setSelectedItemId(firstUnreviewed?.order_item_id || '');
      } catch (loadError) {
        console.error('Guest review link loading failed:', loadError);

        if (active) {
          setError(
            loadError?.message?.includes('Invalid or expired')
              ? 'This review link is invalid or has expired. Please contact Valuedam Store for assistance.'
              : loadError?.message ||
                'We could not load this review link. Please try again.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    if (!token || !/^[0-9a-fA-F]{64}$/.test(token)) {
      setError('This review link is invalid or incomplete.');
      setLoading(false);
    } else {
      loadReviewItems();
    }

    return () => {
      active = false;
    };
  }, [token]);

  const selectedItem = useMemo(
    () =>
      items.find((item) => item.order_item_id === selectedItemId) || null,
    [items, selectedItemId]
  );

  const remainingItems = items.filter(
    (item) => !item.already_reviewed
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!selectedItemId) {
      setError('Please select a product to review.');
      return;
    }

    if (!rating || rating < 1 || rating > 5) {
      setError('Please select a star rating.');
      return;
    }

    if (reviewText.trim().length < 5) {
      setError(
        'Please write at least 5 characters about your experience.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const { error: submitError } = await supabase.rpc(
        'store_submit_guest_product_review',
        {
          p_token: token,
          p_order_item_id: selectedItemId,
          p_rating: rating,
          p_title: title.trim() || null,
          p_review_text: reviewText.trim(),
        }
      );

      if (submitError) throw submitError;

      setItems((current) =>
        current.map((item) =>
          item.order_item_id === selectedItemId
            ? { ...item, already_reviewed: true }
            : item
        )
      );

      setSuccess(
        'Thank you! Your review has been submitted and is awaiting moderation.'
      );

      setTitle('');
      setReviewText('');
      setRating(5);

      const nextItem = items.find(
        (item) =>
          item.order_item_id !== selectedItemId &&
          !item.already_reviewed
      );

      if (nextItem) {
        setSelectedItemId(nextItem.order_item_id);
      } else {
        setSelectedItemId('');
      }
    } catch (submitError) {
      console.error('Guest product review submission failed:', submitError);

      setError(
        submitError?.message?.includes('already reviewed')
          ? 'You have already reviewed this product for this order.'
          : submitError?.message ||
            'Your review could not be submitted. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <style>{styles}</style>

      <StoreHeader />

      <main className="vd-review-page">
        <div className="vd-review-wrap">
          <Link to="/store" className="vd-review-back">
            ← Back to Valuedam Store
          </Link>

          <section className="vd-review-card">
            <span className="vd-review-kicker">
              <Star size={14} fill="currentColor" />
              Customer feedback
            </span>

            <h1>Share your shopping experience</h1>

            <p className="vd-review-intro">
              Your feedback helps other customers make informed decisions
              and helps Valuedam improve.
            </p>

            {loading && (
              <div className="vd-review-empty">
                <LoaderCircle size={28} className="animate-spin" />
                <p>Checking your secure review link...</p>
              </div>
            )}

            {!loading && error && (
              <div className="vd-review-alert error" role="alert">
                <AlertCircle size={19} />
                <span>{error}</span>
              </div>
            )}

            {!loading && !error && items.length === 0 && (
              <div className="vd-review-empty">
                <CheckCircle2 size={34} />
                <h2>No products are available to review</h2>
                <p>
                  This order may already have been reviewed or may not
                  contain reviewable products.
                </p>
              </div>
            )}

            {!loading && !error && items.length > 0 && (
              <>
                <div className="vd-review-product-list">
                  {items.map((item) => (
                    <div
                      className="vd-review-product"
                      key={item.order_item_id}
                    >
                      <div>
                        <strong>{item.product_name}</strong>
                        <small>Purchased product</small>
                      </div>

                      {item.already_reviewed ? (
                        <span className="vd-review-done">
                          <CheckCircle2 size={16} />
                          Review submitted
                        </span>
                      ) : (
                        <span
                          style={{
                            color: '#64748b',
                            fontSize: 13,
                          }}
                        >
                          Review available
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {remainingItems.length === 0 ? (
                  <div className="vd-review-alert success">
                    <CheckCircle2 size={19} />
                    <span>
                      You've reviewed every product in this order.
                      Thank you for your feedback!
                    </span>
                  </div>
                ) : (
                  <form
                    className="vd-review-form"
                    onSubmit={handleSubmit}
                  >
                    {success && (
                      <div
                        className="vd-review-alert success"
                        role="status"
                      >
                        <CheckCircle2 size={19} />
                        <span>{success}</span>
                      </div>
                    )}

                    <label htmlFor="vd-review-product">
                      Choose a product
                    </label>

                    <select
                      id="vd-review-product"
                      value={selectedItemId}
                      onChange={(event) => {
                        setSelectedItemId(event.target.value);
                        setSuccess('');
                      }}
                    >
                      {remainingItems.map((item) => (
                        <option
                          key={item.order_item_id}
                          value={item.order_item_id}
                        >
                          {item.product_name}
                        </option>
                      ))}
                    </select>

                    <label>How would you rate this product?</label>

                    <div
                      className="vd-review-stars"
                      role="radiogroup"
                      aria-label="Product rating"
                    >
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={`vd-review-star ${
                            value <= rating ? 'active' : ''
                          }`}
                          onClick={() => setRating(value)}
                          aria-label={`${value} star${
                            value === 1 ? '' : 's'
                          }`}
                          aria-pressed={rating === value}
                        >
                          <Star
                            size={32}
                            fill={
                              value <= rating
                                ? 'currentColor'
                                : 'none'
                            }
                          />
                        </button>
                      ))}
                    </div>

                    <label htmlFor="vd-review-title">
                      Review title (optional)
                    </label>

                    <input
                      id="vd-review-title"
                      type="text"
                      maxLength={150}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="Summarise your experience"
                    />

                    <label htmlFor="vd-review-text">
                      Your review
                    </label>

                    <textarea
                      id="vd-review-text"
                      minLength={5}
                      maxLength={3000}
                      required
                      value={reviewText}
                      onChange={(event) =>
                        setReviewText(event.target.value)
                      }
                      placeholder="What did you like or dislike about this product?"
                    />

                    <small style={{ color: '#64748b' }}>
                      {reviewText.length}/3000 characters
                    </small>

                    <button
                      className="vd-review-submit"
                      type="submit"
                      disabled={submitting}
                    >
                      {submitting ? (
                        <LoaderCircle
                          size={18}
                          className="animate-spin"
                        />
                      ) : (
                        <Star size={18} />
                      )}

                      {submitting
                        ? 'Submitting review...'
                        : 'Submit review'}
                    </button>

                    <p className="vd-review-footnote">
                      Reviews are checked by Valuedam before they appear
                      publicly. Your review is linked to a completed
                      purchase.
                    </p>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      <StoreFooter />
    </>
  );
}
