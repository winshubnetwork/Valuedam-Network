
import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';

import Layout from './components/Layout';

// Admin shell
const AdminShell = lazy(() => import('./admin/AdminShell'));

// Admin pages
const BlogComments = lazy(() => import('./pages/admin/BlogComments'));
const ReceiptPrint = lazy(() => import('./pages/admin/ReceiptPrint'));
const Payments = lazy(() => import('./pages/admin/Payments'));
const InvoicePrint = lazy(() => import('./pages/admin/InvoicePrint'));
const Invoices = lazy(() => import('./pages/admin/Invoices'));
const JobDetails = lazy(() => import('./pages/admin/JobDetails'));
const QuotePrint = lazy(() => import('./pages/admin/QuotePrint'));
const Quotes = lazy(() => import('./pages/admin/Quotes'));
const SalesPipeline = lazy(() => import('./pages/admin/SalesPipeline'));
const ContactMessages = lazy(() => import('./pages/admin/ContactMessages'));
const Customers = lazy(() => import('./pages/admin/Customers'));
const BlogAdmin = lazy(() => import('./pages/admin/BlogAdmin'));
const Jobs = lazy(() => import('./pages/admin/Jobs'));
const BlogCategories = lazy(() => import('./pages/admin/BlogCategories'));
const Login = lazy(() => import('./pages/admin/Login'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Homepage = lazy(() => import('./pages/admin/Homepage'));
const ServicesAdmin = lazy(() => import('./pages/admin/ServicesAdmin'));
const PortfolioAdmin = lazy(() => import('./pages/admin/PortfolioAdmin'));
const TestimonialsAdmin = lazy(() => import('./pages/admin/TestimonialsAdmin'));
const Settings = lazy(() => import('./pages/admin/Settings'));
const ServiceRequests = lazy(() => import('./admin/ServiceRequests'));

// Valuedam Store admin
const StoreProducts = lazy(() => import('./pages/admin/StoreProducts'));
const StoreOrders = lazy(() => import('./pages/admin/StoreOrders'));
const StoreReviews = lazy(() => import('./pages/admin/StoreReviews'));
const StorePaymentSettings = lazy(() => import('./pages/admin/StorePaymentSettings'));
const StoreDeliveryRates = lazy(() => import('./pages/admin/StoreDeliveryRates'));
const StoreAffiliates = lazy(() => import('./pages/admin/StoreAffiliates'));
const StoreAffiliateSettings = lazy(() => import('./pages/admin/StoreAffiliateSettings'));
const StoreAffiliateRules = lazy(() => import('./pages/admin/StoreAffiliateRules'));
const StoreAffiliateSales = lazy(() => import('./pages/admin/StoreAffiliateSales'));
const StoreAffiliateLedger = lazy(() => import('./pages/admin/StoreAffiliateLedger'));
const StoreAffiliateCommissions = lazy(() => import('./pages/admin/StoreAffiliateCommissions'));
const StoreAffiliateRecurringPayments = lazy(() => import('./pages/admin/StoreAffiliateRecurringPayments'));
const StoreAffiliatePayouts = lazy(() => import('./pages/admin/StoreAffiliatePayouts'));
const StoreHomepageCMS = lazy(() => import('./pages/admin/StoreHomepageCMS'));

// Public pages
const Home = lazy(() => import('./pages/Home'));
const About = lazy(() => import('./pages/About'));
const Services = lazy(() => import('./pages/Services'));
const ServiceDetail = lazy(() => import('./pages/ServiceDetail'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const Blog = lazy(() => import('./pages/Blog'));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const Contact = lazy(() => import('./pages/Contact'));
const RequestService = lazy(() => import('./pages/RequestService'));

// Valuedam Store public pages
const StoreHome = lazy(() => import('./store/StoreHome'));
const StoreProduct = lazy(() => import('./store/StoreProduct'));
const StoreCart = lazy(() => import('./store/StoreCart'));
const StoreCheckout = lazy(() => import('./store/StoreCheckout'));
const StoreGuestReview = lazy(() => import('./store/StoreGuestReview'));
const StoreAuth = lazy(() => import('./store/StoreAuth'));
const StoreAccount = lazy(() => import('./store/StoreAccount'));
const StorePasswordReset = lazy(() => import('./store/StorePasswordReset'));

const NotFound = lazy(() => import('./pages/NotFound'));

// Loading indicator shown while a lazy-loaded page is being downloaded.
function RouteLoading() {
  return (
    <div className="valuedam-route-loading" role="status" aria-live="polite">
      <div className="valuedam-route-spinner" />
      <span>Loading page...</span>
    </div>
  );
}

function LazyRoute({ children }) {
  return <Suspense fallback={<RouteLoading />}>{children}</Suspense>;
}

// Handles navigation feedback and scroll restoration.
function NavigationEffects({ onNavigationComplete }) {
  const location = useLocation();

  useEffect(() => {
    // Allow normal hash-anchor navigation.
    if (!location.hash) {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'auto',
      });
    }

    onNavigationComplete();
  }, [location.pathname, location.search, location.hash, location.key, onNavigationComplete]);

  useEffect(() => {
    const startNavigation = (event) => {
      // Only respond to ordinary, same-tab navigation.
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const link = event.target.closest?.('a[href]');

      if (!link) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;

      let destination;

      try {
        destination = new URL(link.href, window.location.href);
      } catch {
        return;
      }

      if (destination.origin !== window.location.origin) return;

      const current =
        window.location.pathname +
        window.location.search +
        window.location.hash;

      const next =
        destination.pathname +
        destination.search +
        destination.hash;

      if (current === next) return;

      onNavigationComplete(true);
    };

    const startHistoryNavigation = () => {
      onNavigationComplete(true);
    };

    document.addEventListener('click', startNavigation, true);
    window.addEventListener('popstate', startHistoryNavigation);

    return () => {
      document.removeEventListener('click', startNavigation, true);
      window.removeEventListener('popstate', startHistoryNavigation);
    };
  }, [onNavigationComplete]);

  return null;
}

export default function App() {
  const [navigationLoading, setNavigationLoading] = useState(false);

  const handleNavigation = React.useCallback((loading = false) => {
    setNavigationLoading(loading);
  }, []);

  useEffect(() => {
    // Remove the initial HTML boot screen once React has mounted.
    const bootLoader = document.getElementById('valuedam-boot-loader');

    if (bootLoader) {
      bootLoader.classList.add('valuedam-boot-loader-hidden');

      const timer = window.setTimeout(() => {
        bootLoader.remove();
      }, 350);

      return () => window.clearTimeout(timer);
    }
  }, []);

  return (
    <>
      <NavigationEffects onNavigationComplete={handleNavigation} />

      {navigationLoading && (
        <div
          className="valuedam-navigation-progress"
          role="progressbar"
          aria-label="Loading next page"
        />
      )}

      <Routes>
        {/* GENERAL PUBLIC WEBSITE */}
        <Route element={<Layout />}>
          <Route path="/" element={<LazyRoute><Home /></LazyRoute>} />
          <Route path="/about" element={<LazyRoute><About /></LazyRoute>} />
          <Route path="/services" element={<LazyRoute><Services /></LazyRoute>} />
          <Route path="/services/:slug" element={<LazyRoute><ServiceDetail /></LazyRoute>} />
          <Route path="/portfolio" element={<LazyRoute><Portfolio /></LazyRoute>} />
          <Route path="/blog" element={<LazyRoute><Blog /></LazyRoute>} />
          <Route path="/blog/:slug" element={<LazyRoute><BlogPost /></LazyRoute>} />
          <Route path="/contact" element={<LazyRoute><Contact /></LazyRoute>} />
          <Route path="/request-service" element={<LazyRoute><RequestService /></LazyRoute>} />
          <Route path="*" element={<LazyRoute><NotFound /></LazyRoute>} />
        </Route>

        {/* VALUEDAM STORE - STANDALONE */}
        <Route path="/store" element={<LazyRoute><StoreHome /></LazyRoute>} />
        <Route path="/store/product/:slug" element={<LazyRoute><StoreProduct /></LazyRoute>} />
        <Route path="/store/cart" element={<LazyRoute><StoreCart /></LazyRoute>} />
        <Route path="/store/checkout" element={<LazyRoute><StoreCheckout /></LazyRoute>} />

        {/* STORE CUSTOMER AUTHENTICATION */}
        <Route path="/store/login" element={<LazyRoute><StoreAuth /></LazyRoute>} />
        <Route path="/store/register" element={<LazyRoute><StoreAuth /></LazyRoute>} />

        {/* STORE CUSTOMER ACCOUNT */}
        <Route path="/store/account" element={<LazyRoute><StoreAccount /></LazyRoute>} />

        {/* STORE CUSTOMER PASSWORD RECOVERY */}
        <Route
          path="/store/forgot-password"
          element={<LazyRoute><StorePasswordReset /></LazyRoute>}
        />
        <Route
          path="/store/reset-password"
          element={<LazyRoute><StorePasswordReset /></LazyRoute>}
        />

        {/* GUEST PRODUCT REVIEW */}
        <Route path="/store/review/:token" element={<LazyRoute><StoreGuestReview /></LazyRoute>} />

        {/* ADMIN LOGIN */}
        <Route path="/admin/login" element={<LazyRoute><Login /></LazyRoute>} />

        {/* ADMIN APPLICATION */}
        <Route element={<LazyRoute><AdminShell /></LazyRoute>}>
          <Route path="/admin" element={<LazyRoute><Dashboard /></LazyRoute>} />
          <Route path="/admin/homepage" element={<LazyRoute><Homepage /></LazyRoute>} />
          <Route path="/admin/customers" element={<LazyRoute><Customers /></LazyRoute>} />
          <Route path="/admin/services" element={<LazyRoute><ServicesAdmin /></LazyRoute>} />
          <Route path="/admin/portfolio" element={<LazyRoute><PortfolioAdmin /></LazyRoute>} />
          <Route path="/admin/testimonials" element={<LazyRoute><TestimonialsAdmin /></LazyRoute>} />
          <Route path="/admin/requests" element={<LazyRoute><ServiceRequests /></LazyRoute>} />
          <Route path="/admin/pipeline" element={<LazyRoute><SalesPipeline /></LazyRoute>} />
          <Route path="/admin/quotes" element={<LazyRoute><Quotes /></LazyRoute>} />
          <Route path="/admin/invoices" element={<LazyRoute><Invoices /></LazyRoute>} />
          <Route path="/admin/payments" element={<LazyRoute><Payments /></LazyRoute>} />
          <Route path="/admin/jobs" element={<LazyRoute><Jobs /></LazyRoute>} />
          <Route path="/admin/blog" element={<LazyRoute><BlogAdmin /></LazyRoute>} />
          <Route path="/admin/blog/comments" element={<LazyRoute><BlogComments /></LazyRoute>} />
          <Route path="/admin/messages" element={<LazyRoute><ContactMessages /></LazyRoute>} />
          <Route path="/admin/blog/categories" element={<LazyRoute><BlogCategories /></LazyRoute>} />
          <Route path="/admin/settings" element={<LazyRoute><Settings /></LazyRoute>} />

          <Route
            path="/admin/store/homepage"
            element={<LazyRoute><StoreHomepageCMS /></LazyRoute>}
          />

          {/* VALUEDAM STORE ADMIN */}
          <Route path="/admin/store/products" element={<LazyRoute><StoreProducts /></LazyRoute>} />
          <Route path="/admin/store/orders" element={<LazyRoute><StoreOrders /></LazyRoute>} />
          <Route path="/admin/store/reviews" element={<LazyRoute><StoreReviews /></LazyRoute>} />
          <Route path="/admin/store/payment-settings" element={<LazyRoute><StorePaymentSettings /></LazyRoute>} />
          <Route path="/admin/store/delivery-rates" element={<LazyRoute><StoreDeliveryRates /></LazyRoute>} />
          <Route path="/admin/store/affiliates" element={<LazyRoute><StoreAffiliates /></LazyRoute>} />
          <Route path="/admin/store/affiliates/settings" element={<LazyRoute><StoreAffiliateSettings /></LazyRoute>} />
          <Route path="/admin/store/affiliate-rules" element={<LazyRoute><StoreAffiliateRules /></LazyRoute>} />
          <Route path="/admin/store/affiliate-sales" element={<LazyRoute><StoreAffiliateSales /></LazyRoute>} />
          <Route path="/admin/store/affiliate-ledger" element={<LazyRoute><StoreAffiliateLedger /></LazyRoute>} />
          <Route path="/admin/store/affiliate-commissions" element={<LazyRoute><StoreAffiliateCommissions /></LazyRoute>} />
          <Route path="/admin/store/affiliate-recurring-payments" element={<LazyRoute><StoreAffiliateRecurringPayments /></LazyRoute>} />
          <Route path="/admin/store/affiliate-payouts" element={<LazyRoute><StoreAffiliatePayouts /></LazyRoute>} />
        </Route>

        {/* STANDALONE ADMIN PAGES */}
        <Route path="/admin/jobs/view" element={<LazyRoute><JobDetails /></LazyRoute>} />
        <Route path="/admin/quotes/print" element={<LazyRoute><QuotePrint /></LazyRoute>} />
        <Route path="/admin/invoices/print" element={<LazyRoute><InvoicePrint /></LazyRoute>} />
        <Route path="/admin/receipts/print" element={<LazyRoute><ReceiptPrint /></LazyRoute>} />
      </Routes>
    </>
  );
}
