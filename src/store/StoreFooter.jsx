
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Mail,
  ShieldCheck,
  Truck,
  Phone,
} from 'lucide-react';
import { supabase } from '../lib/supabase';

const DEFAULT_FOOTER = {
  footer_title: 'Valuedam Online Store',
  tagline: 'Your One-Stop Shop for Physical and Digital Products',
  copyright_text: 'All rights reserved.',
  columns: [
    {
      title: 'Shop',
      links: [
        { label: 'All Products', url: '/store' },
        { label: 'Browse Categories', url: '/store' },
        { label: 'Explore Products', url: '/store' },
        { label: 'Shopping Cart', url: '/store/cart' },
        { label: 'Checkout', url: '/store/checkout' },
      ],
    },
    {
      title: 'Customer Support',
      links: [
        { label: 'Contact Valuedam', url: '/contact' },
        { label: 'About Valuedam', url: '/about' },
        { label: 'Shopping Information', url: '/store' },
        { label: 'Returns & Refunds', url: '/store' },
        { label: 'Frequently Asked Questions', url: '/store' },
      ],
    },
    {
      title: 'Marketplace',
      links: [
        { label: 'Discover the Store', url: '/store' },
        { label: 'Explore Categories', url: '/store' },
        { label: 'Explore Tags', url: '/store' },
        { label: 'Become a Vendor', url: '/contact' },
        { label: 'Business Enquiries', url: '/contact' },
      ],
    },
  ],
  contact_email: '',
  contact_phone: '',
  whatsapp_number: '',
  social_links: {
    facebook: '',
    instagram: '',
    tiktok: '',
    youtube: '',
    x: '',
  },
};

function ValuedamStoreIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="64" height="64" rx="15" fill="#f5b82e" />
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

function safeExternalUrl(value) {
  const raw = String(value || '').trim();

  if (!raw) return '';

  try {
    const url = new URL(
      raw.startsWith('www.') ? `https://${raw}` : raw
    );

    return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function FooterLink({ label, url }) {
  const destination = String(url || '').trim();

  if (!destination || !label) return null;

  if (
    destination.startsWith('/') &&
    !destination.startsWith('//')
  ) {
    return <Link to={destination}>{label}</Link>;
  }

  const safeUrl = safeExternalUrl(destination);

  if (!safeUrl) return null;

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
    </a>
  );
}

function SocialLink({ platform, value }) {
  const url = safeExternalUrl(value);

  if (!url) return null;

  const socialMarks = {
    facebook: 'f',
    instagram: 'ig',
    youtube: '▶',
    tiktok: '♪',
    x: '𝕏',
  };

  const normalizedPlatform = String(platform || '').toLowerCase();

  const mark =
    socialMarks[normalizedPlatform] ||
    String(platform || '').slice(0, 2).toUpperCase();

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={platform}
      title={platform}
    >
      <span aria-hidden="true">{mark}</span>
    </a>
  );
}

export default function StoreFooter() {
  const year = new Date().getFullYear();
  const [footer, setFooter] = useState(DEFAULT_FOOTER);

  useEffect(() => {
    let active = true;

    async function loadPublishedFooter() {
      if (!supabase) return;

      try {
        const { data, error } = await supabase
          .from('store_cms_documents')
          .select('document_type, payload, status, updated_at')
          .eq('document_type', 'footer')
          .eq('status', 'published')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) throw error;

        if (!active || !data?.payload) return;

        const payload =
          typeof data.payload === 'object' && !Array.isArray(data.payload)
            ? data.payload
            : {};

        setFooter({
          ...DEFAULT_FOOTER,
          ...payload,

          footer_title:
            String(
              payload.footer_title ||
              payload.title ||
              DEFAULT_FOOTER.footer_title
            ).trim(),

          tagline:
            String(
              payload.tagline ||
              DEFAULT_FOOTER.tagline
            ).trim(),

          copyright_text:
            String(
              payload.copyright_text ||
              payload.copyright ||
              DEFAULT_FOOTER.copyright_text
            ).trim(),

          columns: Array.isArray(payload.columns)
            ? payload.columns
            : DEFAULT_FOOTER.columns,

          social_links: {
            ...DEFAULT_FOOTER.social_links,
            ...(payload.social_links &&
            typeof payload.social_links === 'object'
              ? payload.social_links
              : {}),
          },
        });
      } catch (error) {
        console.warn(
          'Published store footer unavailable; using default footer.',
          error
        );
      }
    }

    loadPublishedFooter();

    return () => {
      active = false;
    };
  }, []);

  const footerTitle =
    String(footer.footer_title || '').trim() ||
    DEFAULT_FOOTER.footer_title;

  const tagline =
    String(footer.tagline || '').trim() ||
    DEFAULT_FOOTER.tagline;

  const copyrightText =
    String(footer.copyright_text || '').trim() ||
    DEFAULT_FOOTER.copyright_text;

  const columns = Array.isArray(footer.columns)
    ? footer.columns.filter(
        (column) =>
          column &&
          String(column.title || '').trim() &&
          Array.isArray(column.links)
      )
    : DEFAULT_FOOTER.columns;

  const socialLinks = footer.social_links || {};

  const email = String(footer.contact_email || '').trim();
  const phone = String(footer.contact_phone || '').trim();
  const whatsapp = String(footer.whatsapp_number || '').trim();

  const safeEmail = email
    ? safeExternalUrl(`mailto:${email}`)
    : '';

  const safePhone = phone
    ? safeExternalUrl(`tel:${phone.replace(/\s/g, '')}`)
    : '';

  const whatsappDigits = whatsapp.replace(/\D/g, '');
  const whatsappUrl = whatsappDigits
    ? safeExternalUrl(`https://wa.me/${whatsappDigits}`)
    : '';

  return (
    <footer className="valuedam-store-footer">
      <style>{`
        .valuedam-store-footer {
          background: #111827;
          color: #d1d5db;
          margin-top: 64px;
          font-family: inherit;
        }

        .vsf-container {
          width: min(1200px, calc(100% - 40px));
          margin: 0 auto;
        }

        .vsf-main {
          display: grid;
          grid-template-columns: 1.5fr repeat(3, minmax(0, 1fr));
          gap: 42px;
          padding: 58px 0 46px;
        }

        .vsf-brand {
          max-width: 320px;
        }

        .vsf-logo {
          display: inline-flex;
          align-items: center;
          gap: 11px;
          color: #fff;
          text-decoration: none;
          margin-bottom: 17px;
        }

        .vsf-logo-mark {
          width: 48px;
          height: 48px;
          min-width: 48px;
          display: grid;
          place-items: center;
          overflow: hidden;
          border-radius: 13px;
          background: #f5b82e;
        }

        .vsf-logo-mark svg {
          display: block;
          width: 100%;
          height: 100%;
          max-width: 100%;
          max-height: 100%;
        }

        .vsf-logo-text {
          display: flex;
          flex-direction: column;
          line-height: 1.1;
        }

        .vsf-logo-text strong {
          color: #fff;
          font-size: 21px;
          font-weight: 900;
          letter-spacing: -0.7px;
        }

        .vsf-logo-text small {
          color: #f5b82e;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
          margin-top: 5px;
        }

        .vsf-description {
          color: #9ca3af;
          font-size: 14px;
          line-height: 1.85;
          margin: 0 0 20px;
        }

        .vsf-tagline {
          color: #f5b82e;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: .02em;
          line-height: 1.7;
        }

        .vsf-column h3 {
          color: #fff;
          font-size: 14px;
          font-weight: 800;
          margin: 5px 0 20px;
        }

        .vsf-links {
          display: grid;
          gap: 13px;
        }

        .vsf-links a {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          width: fit-content;
          color: #9ca3af;
          font-size: 13px;
          text-decoration: none;
          transition: color .2s ease, transform .2s ease;
        }

        .vsf-links a:hover {
          color: #f5b82e;
          transform: translateX(3px);
        }

        .vsf-contact {
          display: grid;
          gap: 10px;
          margin-top: 18px;
        }

        .vsf-contact a {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #9ca3af;
          font-size: 12px;
          text-decoration: none;
          overflow-wrap: anywhere;
        }

        .vsf-contact a:hover {
          color: #f5b82e;
        }

        .vsf-socials {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          margin-top: 17px;
        }

        .vsf-socials a {
          width: 34px;
          height: 34px;
          display: grid;
          place-items: center;
          border: 1px solid rgba(255,255,255,.14);
          border-radius: 9px;
          color: #d1d5db;
          font-size: 10px;
          font-weight: 800;
          text-decoration: none;
          text-transform: uppercase;
        }

        .vsf-socials a:hover {
          color: #111827;
          background: #f5b82e;
          border-color: #f5b82e;
        }

        .vsf-promise {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 18px;
          padding: 23px 0;
          border-top: 1px solid rgba(255,255,255,.09);
          border-bottom: 1px solid rgba(255,255,255,.09);
        }

        .vsf-promise-item {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 11px;
          color: #d1d5db;
          font-size: 12px;
          font-weight: 700;
        }

        .vsf-promise-item svg {
          display: block;
          width: 21px !important;
          height: 21px !important;
          min-width: 21px;
          max-width: 21px;
          min-height: 21px;
          max-height: 21px;
          flex: 0 0 21px;
          color: #f5b82e;
        }

        .vsf-bottom {
          min-height: 75px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          flex-wrap: wrap;
          padding: 18px 0;
        }

        .vsf-copyright {
          color: #9ca3af;
          font-size: 12px;
          line-height: 1.6;
        }

        .vsf-bottom-links {
          display: flex;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
        }

        .vsf-bottom-links a {
          color: #9ca3af;
          text-decoration: none;
          font-size: 12px;
        }

        .vsf-bottom-links a:hover {
          color: #f5b82e;
        }

        .vsf-back-top {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #f5b82e !important;
          font-weight: 800;
        }

        @media (max-width: 850px) {
          .vsf-main {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 35px 25px;
          }

          .vsf-brand {
            max-width: 100%;
          }
        }

        @media (max-width: 520px) {
          .vsf-container {
            width: min(100% - 32px, 1200px);
          }

          .vsf-main {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 30px 18px;
            padding: 42px 0 32px;
          }

          .vsf-brand {
            grid-column: 1 / -1;
          }

          .vsf-promise {
            grid-template-columns: 1fr;
            gap: 17px;
            padding: 22px 0;
          }

          .vsf-promise-item {
            justify-content: flex-start;
          }

          .vsf-bottom {
            align-items: flex-start;
            flex-direction: column;
            padding: 22px 0;
          }

          .vsf-bottom-links {
            gap: 15px;
          }
        }
      `}</style>

      <div className="vsf-container">
        <div className="vsf-main">
          <div className="vsf-brand">
            <Link to="/store" className="vsf-logo">
              <span className="vsf-logo-mark">
                <ValuedamStoreIcon />
              </span>

              <span className="vsf-logo-text">
                <strong>Valuedam</strong>
                <small>ONLINE STORE</small>
              </span>
            </Link>

            <p className="vsf-description">
              Discover products, explore new finds and shop with confidence
              at Valuedam Online Store. Bringing buyers and sellers together
              through a growing marketplace.
            </p>

            <div className="vsf-tagline">
              {tagline}
            </div>

            {(email || phone || whatsapp) && (
              <div className="vsf-contact">
                {safeEmail && (
                  <a href={safeEmail}>
                    <Mail size={15} />
                    {email}
                  </a>
                )}

                {safePhone && (
                  <a href={safePhone}>
                    <Phone size={15} />
                    {phone}
                  </a>
                )}

                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Phone size={15} />
                    WhatsApp support
                  </a>
                )}
              </div>
            )}

            {Object.entries(socialLinks).some(([, value]) =>
              String(value || '').trim()
            ) && (
              <div className="vsf-socials">
                {Object.entries(socialLinks).map(([platform, value]) => (
                  <SocialLink
                    key={platform}
                    platform={platform}
                    value={value}
                  />
                ))}
              </div>
            )}
          </div>

          {columns.map((column, index) => (
            <div className="vsf-column" key={`${column.title}-${index}`}>
              <h3>{column.title}</h3>

              <div className="vsf-links">
                {column.links.map((item, linkIndex) => (
                  <FooterLink
                    key={`${item.label}-${linkIndex}`}
                    label={String(item.label || '').trim()}
                    url={item.url}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="vsf-promise">
          <div className="vsf-promise-item">
            <ShieldCheck size={21} />
            <span>Shop with confidence</span>
          </div>

          <div className="vsf-promise-item">
            <ValuedamStoreIcon />
            <span>Convenient online shopping</span>
          </div>

          <div className="vsf-promise-item">
            <Truck size={21} />
            <span>Delivery information available</span>
          </div>
        </div>

        <div className="vsf-bottom">
          <div className="vsf-copyright">
            © {year} {footerTitle}. {copyrightText}
          </div>

          <div className="vsf-bottom-links">
            <Link to="/about">About</Link>
            <Link to="/contact">Contact</Link>
            <Link to="/store">Store</Link>

            <a href="#top" className="vsf-back-top">
              Back to top <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
