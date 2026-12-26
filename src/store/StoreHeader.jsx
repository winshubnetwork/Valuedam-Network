
import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  ShoppingCart,
  ChevronDown,
  UserRound,
  LogIn,
  LogOut
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import './store.css';

const CART_KEY = 'valuedam_store_cart';

function cartCount() {
  try {
    return (JSON.parse(localStorage.getItem(CART_KEY) || '[]') || [])
      .reduce(
        (n, item) => n + Math.max(0, Number(item.quantity) || 0),
        0
      );
  } catch {
    return 0;
  }
}

function ValuedamStoreIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        width="64"
        height="64"
        rx="15"
        fill="#f5b82e"
      />
      <g
        transform="translate(10 10) scale(1.83)"
        fill="none"
        stroke="#111827"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M16 10a4 4 0 0 1-8 0" />
        <path d="M3.103 6.034h17.794l1.057 14.08a2 2 0 0 1-1.995 2.15H4.041a2 2 0 0 1-1.995-2.15L3.103 6.034Z" />
        <path d="M7 6V5a5 5 0 0 1 10 0v1" />
      </g>
    </svg>
  );
}

export default function StoreHeader() {
  const location = useLocation();

  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [count, setCount] = useState(cartCount);
  const [open, setOpen] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadTaxonomy() {
      if (!supabase) return;

      const [c, t] = await Promise.all([
        supabase
          .from('store_categories')
          .select('id,name,slug')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .limit(30),

        supabase
          .from('store_tags')
          .select('id,name,slug')
          .eq('is_active', true)
          .order('name', { ascending: true })
          .limit(30)
      ]);

      if (!active) return;

      if (!c.error) setCategories(c.data || []);
      if (!t.error) setTags(t.data || []);
    }

    loadTaxonomy();

    const sync = () => setCount(cartCount());

    window.addEventListener('storage', sync);
    window.addEventListener('valuedam-cart-updated', sync);

    return () => {
      active = false;
      window.removeEventListener('storage', sync);
      window.removeEventListener('valuedam-cart-updated', sync);
    };
  }, [location.pathname]);

  // VALUEDAM STORE CUSTOMER AUTHENTICATION START
  useEffect(() => {
    if (!supabase) return;

    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setCustomer(data.session?.user || null);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setCustomer(session?.user || null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);
  // VALUEDAM STORE CUSTOMER AUTHENTICATION END

  useEffect(() => {
    setOpen(false);
    setCount(cartCount());
  }, [location.pathname, location.search]);

  // VALUEDAM STORE CUSTOMER LOGOUT START
  async function handleLogout() {
    if (!supabase || loggingOut) return;

    setLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    setLoggingOut(false);

    if (error) {
      alert(error.message);
      return;
    }

    setOpen(false);
    window.location.href = '/store/login';
  }
  // VALUEDAM STORE CUSTOMER LOGOUT END

  return (
    <>
      <header className="valuedam-store-header">
        <div className="vsh-inner">

          {/* VALUEDAM HEADER LOGO - MATCHES STORE FOOTER */}
          <Link
            to="/store"
            className="vsh-brand"
            aria-label="Valuedam Online Store home"
          >
            <span className="vsh-brand-icon">
              <ValuedamStoreIcon />
            </span>

            <span className="vsh-brand-text">
              <strong>Valuedam</strong>
              <small>ONLINE STORE</small>
            </span>
          </Link>

          <button
            className="vsh-mobile-toggle"
            type="button"
            onClick={() => setOpen(v => !v)}
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X /> : <Menu />}
          </button>

          <nav
            className={open ? 'vsh-nav is-open' : 'vsh-nav'}
            aria-label="Store navigation"
          >
            <Link to="/store" className="vsh-link">
              Home
            </Link>

            <div className="vsh-dropdown">
              <button
                type="button"
                className="vsh-link vsh-drop-trigger"
              >
                Categories <ChevronDown size={14} />
              </button>

              <div className="vsh-dropdown-menu">
                <Link to="/store">All products</Link>

                {categories.map(item => (
                  <Link
                    key={item.id}
                    to={`/store?category=${encodeURIComponent(item.slug)}`}
                  >
                    {item.name}
                  </Link>
                ))}

                {!categories.length && (
                  <span className="vsh-empty">
                    Categories will appear here
                  </span>
                )}
              </div>
            </div>

            <div className="vsh-dropdown">
              <button
                type="button"
                className="vsh-link vsh-drop-trigger"
              >
                Shop by tag <ChevronDown size={14} />
              </button>

              <div className="vsh-dropdown-menu vsh-tag-menu">
                {tags.map(item => (
                  <Link
                    key={item.id}
                    to={`/store?tag=${encodeURIComponent(item.slug)}`}
                  >
                    #{item.name}
                  </Link>
                ))}

                {!tags.length && (
                  <span className="vsh-empty">
                    Tags will appear here
                  </span>
                )}
              </div>
            </div>

            <Link to="/store#store-products" className="vsh-link">
              Products
            </Link>

            <Link to="/store/cart" className="vsh-cart-link">
              <ShoppingCart size={18} />
              Cart
              <b>{count}</b>
            </Link>

            {/* VALUEDAM CUSTOMER ACCOUNT MENU START */}
            {customer ? (
              <>
                <Link
                  to="/store/account"
                  className="vsh-account-link"
                >
                  <UserRound size={17} />
                  My Account
                </Link>

                <button
                  type="button"
                  className="vsh-account-logout"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <LogOut size={16} />
                  {loggingOut ? 'Logging out...' : 'Logout'}
                </button>
              </>
            ) : (
              <div className="vsh-auth-links">
                <Link
                  to="/store/login"
                  className="vsh-account-link"
                >
                  <LogIn size={17} />
                  Login
                </Link>

                <Link
                  to="/store/register"
                  className="vsh-register-link"
                >
                  Register
                </Link>
              </div>
            )}
            {/* VALUEDAM CUSTOMER ACCOUNT MENU END */}

          </nav>
        </div>
      </header>

      {/* VALUEDAM STORE LOGO STYLES START */}
      <style>{`
        .vsh-brand {
          display: inline-flex;
          align-items: center;
          gap: 11px;
          color: #111827;
          text-decoration: none;
          flex-shrink: 0;
        }

        .vsh-brand-icon {
          width: 48px;
          height: 48px;
          min-width: 48px;
          display: grid;
          place-items: center;
          overflow: hidden;
          border-radius: 13px;
          background: #f5b82e;
        }

        .vsh-brand-icon svg {
          display: block;
          width: 100%;
          height: 100%;
        }

        .vsh-brand-text {
          display: flex;
          flex-direction: column;
          line-height: 1.1;
        }

        .vsh-brand-text strong {
          color: #111827;
          font-size: 21px;
          font-weight: 900;
          letter-spacing: -0.7px;
        }

        .vsh-brand-text small {
          color: #b8860b;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
          margin-top: 5px;
        }

        @media (max-width: 480px) {
          .vsh-brand {
            gap: 8px;
          }

          .vsh-brand-icon {
            width: 43px;
            height: 43px;
            min-width: 43px;
          }

          .vsh-brand-text strong {
            font-size: 19px;
          }
        }
      `}</style>
      {/* VALUEDAM STORE LOGO STYLES END */}

      {/* VALUEDAM STORE ACCOUNT MENU STYLES START */}
      <style>{`
        .vsh-auth-links {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .vsh-account-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 9px 12px;
          color: #263244;
          font-size: 14px;
          font-weight: 600;
          text-decoration: none;
          border-radius: 7px;
          white-space: nowrap;
        }

        .vsh-account-link:hover {
          background: #f5f5f5;
          color: #111827;
        }

        .vsh-register-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 10px 15px;
          background: #f5b82e;
          color: #111827;
          border-radius: 7px;
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
        }

        .vsh-register-link:hover {
          background: #e8a916;
        }

        .vsh-account-logout {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          padding: 9px 11px;
          border: 1px solid #e5e7eb;
          border-radius: 7px;
          background: #fff;
          color: #64748b;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }

        .vsh-account-logout:hover {
          color: #dc2626;
          border-color: #fecaca;
          background: #fff7f7;
        }

        .vsh-account-logout:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        @media (max-width: 850px) {
          .vsh-auth-links {
            align-items: stretch;
            flex-direction: column;
            gap: 5px;
          }

          .vsh-account-link,
          .vsh-register-link,
          .vsh-account-logout {
            width: 100%;
            justify-content: flex-start;
            box-sizing: border-box;
            padding: 12px;
          }

          .vsh-account-logout {
            margin-bottom: 8px;
          }
        }
      `}</style>
      {/* VALUEDAM STORE ACCOUNT MENU STYLES END */}
    </>
  );
}
