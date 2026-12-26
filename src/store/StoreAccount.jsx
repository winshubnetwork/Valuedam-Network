
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, AlertCircle, ArrowRight, CalendarDays, CheckCircle2, ChevronDown,
  ChevronUp, CreditCard, Heart, LayoutDashboard, LogOut, MapPin, Package,
  RefreshCw, Search, ShieldCheck, ShoppingBag, Truck, User, UserRound, Wallet,
  X, Save,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import StoreHeader from './StoreHeader';
import StoreFooter from './StoreFooter';
import StoreCustomerShopping from './StoreCustomerShopping';

const money = (amount) => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency: 'NGN', maximumFractionDigits: 2,
}).format(Number(amount) || 0);

const dateText = (value) => {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
};

const statusClass = (value) => String(value || 'pending').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const orderStatus = (order) => String(order.order_status || 'pending').toLowerCase();

const paymentMethodLabel = (method) => {
  const labels = {
    paystack_card: 'Paystack — Card',
    paystack_bank_transfer: 'Paystack — Bank Transfer',
    manual_bank_transfer: 'Manual Bank Transfer',
  };

  const normalized = String(method || '').trim().toLowerCase();

  return labels[normalized] || (normalized
    ? normalized.replace(/_/g, ' ')
    : 'Not yet selected');
};

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'My orders', icon: Package },
  { id: 'profile', label: 'My profile', icon: UserRound },
  { id: 'wishlist', label: 'Wishlist', icon: Heart },
  { id: 'addresses', label: 'Saved addresses', icon: MapPin },
  { id: 'recently-viewed', label: 'Recently viewed', icon: Activity },
];

export default function StoreAccount() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState({ full_name: '', phone: '' });
  const [orders, setOrders] = useState([]);
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [activeSection, setActiveSection] = useState('overview');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadAccount = useCallback(async (currentUser) => {
    setError('');
    const { data: customerProfile, error: profileError } = await supabase
      .from('store_customer_profiles').select('full_name, phone')
      .eq('user_id', currentUser.id).maybeSingle();
    if (profileError) throw profileError;
    setProfile({
      full_name: customerProfile?.full_name || currentUser.user_metadata?.full_name || '',
      phone: customerProfile?.phone || currentUser.user_metadata?.phone || '',
    });

    const { data: orderRows, error: ordersError } = await supabase
      .from('store_orders')
      .select(`id, order_number, customer_name, customer_phone, customer_email,
        delivery_address, delivery_city, delivery_state, customer_notes,
        subtotal, delivery_fee, total, order_status, payment_status,
        payment_method, payment_reference, delivery_method, pickup_location, dispatch_company,
        dispatch_person, dispatch_phone, tracking_reference, dispatched_at,
        delivered_at, dispatch_location_name, dispatch_location_state,
        dispatch_location_city, created_at, updated_at`)
      .eq('customer_user_id', currentUser.id)
      .order('created_at', { ascending: false });
    if (ordersError) throw ordersError;

    const orderIds = (orderRows || []).map((order) => order.id);
    let items = [];
    if (orderIds.length) {
      const { data: itemRows, error: itemsError } = await supabase
        .from('store_order_items')
        .select(`id, order_id, product_id, product_name, product_slug, quantity,
          unit_price, line_total, dispatch_location_name,
          dispatch_location_state, dispatch_location_city`)
        .in('order_id', orderIds);
      if (itemsError) throw itemsError;
      items = itemRows || [];
    }
    const groupedItems = {};
    items.forEach((item) => {
      if (!groupedItems[item.order_id]) groupedItems[item.order_id] = [];
      groupedItems[item.order_id].push(item);
    });
    setOrders((orderRows || []).map((order) => ({ ...order, items: groupedItems[order.id] || [] })));
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      if (!supabase) {
        setError('Store connection is unavailable. Please try again later.');
        setLoading(false);
        return;
      }
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session?.user) {
          navigate('/store/login', { replace: true });
          return;
        }
        if (!active) return;
        setUser(data.session.user);
        await loadAccount(data.session.user);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load your account.');
      } finally {
        if (active) setLoading(false);
      }
    }
    initialize();
    return () => { active = false; };
  }, [loadAccount, navigate]);

  async function saveProfile(event) {
    event.preventDefault();
    if (!user || saving) return;
    const fullName = profile.full_name.trim();
    const phone = profile.phone.trim();
    if (!fullName) { setError('Please enter your full name.'); setSuccess(''); return; }
    setSaving(true); setError(''); setSuccess('');
    try {
      const { error: saveError } = await supabase.from('store_customer_profiles').upsert({
        user_id: user.id, full_name: fullName, phone, updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (saveError) throw saveError;
      const { data: authData, error: metadataError } = await supabase.auth.updateUser({
        data: { ...(user.user_metadata || {}), full_name: fullName, phone },
      });
      setProfile({ full_name: fullName, phone });
      if (authData?.user) setUser(authData.user);
      setSuccess(metadataError
        ? 'Your Store profile was saved, but account metadata could not be synchronized. Your profile details are still saved.'
        : 'Your profile has been updated successfully.');
    } catch (err) { setError(err.message || 'Could not update your profile.'); }
    finally { setSaving(false); }
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true); setError('');
    try {
      const { error: logoutError } = await supabase.auth.signOut();
      if (logoutError) throw logoutError;
      navigate('/store/login', { replace: true });
    } catch (err) { setError(err.message || 'Unable to log out.'); setLoggingOut(false); }
  }

  async function refreshOrders() {
    if (!user || refreshing) return;
    setRefreshing(true); setError('');
    try { await loadAccount(user); }
    catch (err) { setError(err.message || 'Could not refresh your orders.'); }
    finally { setRefreshing(false); }
  }

  const totalSpent = useMemo(() => orders
    .filter((order) => String(order.payment_status || '').toLowerCase() === 'paid')
    .reduce((sum, order) => sum + Number(order.total || 0), 0), [orders]);
  const activeOrders = orders.filter((order) => !['delivered', 'cancelled'].includes(orderStatus(order))).length;
  const deliveredOrders = orders.filter((order) => orderStatus(order) === 'delivered').length;
  const filteredOrders = useMemo(() => {
    const query = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      const status = orderStatus(order);
      const matchesFilter = orderFilter === 'all' ||
        (orderFilter === 'active' && !['delivered', 'cancelled'].includes(status)) ||
        (orderFilter === 'delivered' && status === 'delivered') ||
        (orderFilter === 'cancelled' && status === 'cancelled') ||
        (orderFilter === 'paid' && String(order.payment_status || '').toLowerCase() === 'paid');
      const searchable = [order.order_number, order.id, order.payment_reference,
        order.payment_method,
        ...(order.items || []).map((item) => item.product_name)].join(' ').toLowerCase();
      return matchesFilter && (!query || searchable.includes(query));
    });
  }, [orders, orderFilter, orderSearch]);
  const greetingName = profile.full_name || user?.email?.split('@')[0] || 'Customer';
  const sectionLabel = NAV_ITEMS.find((item) => item.id === activeSection)?.label || 'Customer account';

  const openOrders = (filter = 'all') => {
    setActiveSection('orders');
    setOrderFilter(filter);
    setOrderSearch('');
    setExpandedOrder(null);
    setSuccess('');
  };

  const openShoppingSection = (section) => {
    setActiveSection(section);
    setSuccess('');
  };

  return <>
    <StoreHeader />
    <main className="vsa-dashboard">
      {/* ===== BEGIN BATCH 1: CUSTOMER DASHBOARD STYLES ===== */}
      <style>{`
        .vsa-dashboard,.vsa-dashboard *{box-sizing:border-box}
        .vsa-dashboard{display:block;width:100%;min-height:65vh;padding:36px 24px 70px;background:#f7f8fb;color:#172033}
        .vsa-container{display:block;width:100%;max-width:1440px;margin:0 auto}
        .vsa-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;margin:0 0 28px}
        .vsa-eyebrow{margin:0 0 8px;color:#9a6b00;font-size:11px;font-weight:850;letter-spacing:.13em;text-transform:uppercase}
        .vsa-heading h1{margin:0;color:#111827;font-size:clamp(28px,3vw,38px);font-weight:850;letter-spacing:-.04em;line-height:1.2}
        .vsa-heading p{margin:9px 0 0;color:#687386;font-size:14px;line-height:1.7}
        .vsa-heading-actions{display:flex;gap:10px;flex-wrap:wrap;flex-shrink:0}
        .vsa-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:11px 16px;border:1px solid transparent;border-radius:9px;background:#f5b82e;color:#171717;font:inherit;font-size:13px;font-weight:800;text-decoration:none;cursor:pointer;transition:background .18s ease,border-color .18s ease}
        .vsa-button:hover{background:#e9aa16}.vsa-button:disabled{opacity:.6;cursor:not-allowed}
        .vsa-button-secondary{border-color:#e2e6ed;background:#fff;color:#344054}.vsa-button-secondary:hover{border-color:#e5bd55;background:#fff9e9}
        .vsa-message{display:flex;align-items:flex-start;gap:9px;margin:0 0 18px;padding:13px 15px;border-radius:9px;font-size:13px;line-height:1.6}
        .vsa-error{background:#fff1f1;color:#b42318}.vsa-success{background:#effaf2;color:#18713b}
        .vsa-layout{display:grid;width:100%;grid-template-columns:260px minmax(0,1fr);align-items:start;gap:26px}
        .vsa-sidebar{position:sticky;top:20px;min-width:0;padding:18px;border:1px solid #e7eaf0;border-radius:16px;background:#fff;box-shadow:0 5px 20px rgba(23,32,51,.035)}
        .vsa-customer-mini{display:flex;align-items:center;gap:12px;padding:7px 6px 19px;border-bottom:1px solid #edf0f4;margin-bottom:14px;min-width:0}
        .vsa-avatar{display:grid;place-items:center;flex:0 0 44px;width:44px;height:44px;border-radius:13px;background:#fff1c9;color:#946500;font-size:17px;font-weight:900}
        .vsa-customer-mini strong,.vsa-customer-mini span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .vsa-customer-mini strong{font-size:13px}.vsa-customer-mini span{margin-top:5px;color:#8a93a2;font-size:11px}
        .vsa-nav{display:grid;gap:6px}.vsa-nav button{display:flex;align-items:center;gap:12px;width:100%;min-height:46px;padding:11px 13px;border:0;border-radius:9px;background:transparent;color:#596579;text-align:left;font:inherit;font-size:13px;font-weight:750;cursor:pointer}
        .vsa-nav button:hover{background:#fff8e8;color:#805900}.vsa-nav button.active{background:#fff2ce;color:#765000}
        .vsa-sidebar-bottom{margin-top:17px;padding-top:14px;border-top:1px solid #edf0f4}.vsa-sidebar-bottom button{display:flex;align-items:center;gap:10px;width:100%;padding:11px 12px;border:0;border-radius:8px;background:transparent;color:#9b3939;font:inherit;font-size:13px;font-weight:750;text-align:left;cursor:pointer}.vsa-sidebar-bottom button:hover{background:#fff2f2}
        .vsa-main{display:block;width:100%;min-width:0}.vsa-panel{width:100%;min-width:0;margin:0 0 22px;padding:25px;border:1px solid #e7eaf0;border-radius:16px;background:#fff;box-shadow:0 5px 20px rgba(23,32,51,.025)}
        .vsa-panel-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}.vsa-panel-heading h2{margin:0;color:#20283a;font-size:20px;font-weight:850;line-height:1.3}.vsa-panel-heading p{margin:6px 0 0;color:#7b8494;font-size:13px;line-height:1.6}
        .vsa-stats{display:grid;width:100%;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin:0 0 22px}.vsa-stat{display:flex;align-items:center;gap:15px;min-width:0;min-height:112px;padding:20px;border:1px solid #e8ebf0;border-radius:14px;background:#fff;box-shadow:0 4px 16px rgba(23,32,51,.025)}
        .vsa-stat-button{width:100%;font:inherit;text-align:left;cursor:pointer;transition:border-color .18s ease,box-shadow .18s ease,transform .18s ease,background .18s ease}
        .vsa-stat-button:hover{border-color:#e5bd55;background:#fffdf7;box-shadow:0 9px 24px rgba(23,32,51,.075);transform:translateY(-2px)}
        .vsa-stat-button:focus-visible,.vsa-shortcut:focus-visible{outline:3px solid rgba(245,184,46,.55);outline-offset:3px}
        .vsa-stat-button:active,.vsa-shortcut:active{transform:translateY(0)}
        .vsa-stat-icon{display:grid;place-items:center;flex:0 0 46px;width:46px;height:46px;border-radius:13px;background:#fff4d6;color:#9b6d00}.vsa-stat strong{display:block;max-width:100%;color:#172033;font-size:clamp(17px,1.65vw,23px);font-weight:900;line-height:1.3;overflow-wrap:anywhere}.vsa-stat span{display:block;margin-top:6px;color:#788294;font-size:12px;line-height:1.45}
        .vsa-shortcuts{display:grid;width:100%;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:0 0 22px}.vsa-shortcut{display:flex;align-items:center;gap:13px;min-width:0;min-height:88px;padding:18px;border:1px solid #e8ebf0;border-radius:13px;background:#fff;color:inherit;text-align:left;font:inherit;cursor:pointer;text-decoration:none;transition:border-color .18s ease,box-shadow .18s ease,transform .18s ease,background .18s ease}.vsa-shortcut:hover{border-color:#e5bd55;background:#fffdf7;box-shadow:0 8px 22px rgba(23,32,51,.065);transform:translateY(-2px)}.vsa-shortcut-icon{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:11px;background:#f5f6f8;color:#647084}.vsa-shortcut strong{display:block;color:#263247;font-size:13px;line-height:1.4}.vsa-shortcut small{display:block;margin-top:5px;color:#9299a6;font-size:11px;line-height:1.5}
        .vsa-order-tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:17px}.vsa-search{display:flex;align-items:center;gap:9px;flex:1 1 280px;min-width:180px;min-height:44px;padding:0 13px;border:1px solid #e1e5eb;border-radius:9px;background:#fff;color:#8791a2}.vsa-search input{width:100%;min-width:0;border:0;outline:0;background:transparent;color:#172033;font:inherit;font-size:13px}.vsa-filter{min-height:44px;padding:0 13px;border:1px solid #e1e5eb;border-radius:9px;background:#fff;color:#475467;font:inherit;font-size:12px}
        .vsa-order{overflow:hidden;width:100%;margin:0 0 13px;border:1px solid #e7eaf0;border-radius:13px;background:#fff}.vsa-order:last-child{margin-bottom:0}.vsa-order-top{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:19px 20px}.vsa-order-number{color:#20283a;font-size:14px;font-weight:850}.vsa-order-date{display:block;margin-top:6px;color:#8791a2;font-size:12px}.vsa-badges{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}.vsa-badge{display:inline-flex;align-items:center;padding:6px 9px;border-radius:30px;background:#f1f3f6;color:#596579;font-size:10px;font-weight:800;text-transform:capitalize}.vsa-badge.paid,.vsa-badge.delivered{background:#e5f7eb;color:#18713b}.vsa-badge.pending,.vsa-badge.processing,.vsa-badge.confirmed{background:#fff4d6;color:#895d00}.vsa-badge.cancelled,.vsa-badge.failed,.vsa-badge.refunded{background:#ffebeb;color:#ae3434}.vsa-order-right{text-align:right;flex:0 0 auto}.vsa-order-total{color:#172033;font-size:16px;font-weight:900;white-space:nowrap}.vsa-expand{display:inline-flex;align-items:center;gap:5px;margin-top:9px;padding:4px 0;border:0;background:transparent;color:#946600;font:inherit;font-size:11px;font-weight:800;cursor:pointer}
        .vsa-order-details{padding:20px;border-top:1px solid #edf0f4;background:#fafbfc}.vsa-order-details h3{margin:0 0 12px;font-size:14px}.vsa-item{display:flex;justify-content:space-between;gap:16px;padding:12px 0;border-bottom:1px solid #e9edf2;font-size:12px}.vsa-item:last-child{border-bottom:0}.vsa-item small{display:block;margin-top:5px;color:#7b8494;font-size:11px}.vsa-info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:18px}.vsa-info{min-width:0;padding:14px;border:1px solid #e7eaf0;border-radius:10px;background:#fff}.vsa-info-label{display:flex;align-items:center;gap:7px;margin-bottom:8px;color:#7b8494;font-size:10px;font-weight:800}.vsa-info-value{color:#30394b;font-size:12px;font-weight:750;overflow-wrap:anywhere}.vsa-info small{display:block;margin-top:6px;color:#7b8494;font-size:10px;overflow-wrap:anywhere}
        .vsa-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:17px}.vsa-field{min-width:0}.vsa-field label{display:block;margin-bottom:8px;color:#344054;font-size:12px;font-weight:800}.vsa-field input{width:100%;min-height:46px;padding:11px 13px;border:1px solid #dfe4eb;border-radius:8px;outline:none;background:#fff;color:#172033;font:inherit;font-size:13px}.vsa-field input:focus{border-color:#d7a21f;box-shadow:0 0 0 3px rgb(245 184 46 / 15%)}.vsa-field input:disabled{background:#f3f5f7;color:#8791a2}.vsa-form-actions{margin-top:20px}
        .vsa-empty,.vsa-loading{padding:48px 18px;text-align:center;color:#788294}.vsa-empty svg,.vsa-loading svg{color:#b78300}.vsa-empty h3{margin:13px 0 8px;color:#20283a;font-size:18px}.vsa-empty p{max-width:440px;margin:0 auto 18px;font-size:13px;line-height:1.7}.vsa-section-title{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}.vsa-section-title h2{margin:0;font-size:19px}.vsa-muted{color:#7b8494;font-size:12px}.vsa-spinning{animation:vsa-spin .9s linear infinite}@keyframes vsa-spin{to{transform:rotate(360deg)}}
        @media(max-width:1050px){.vsa-dashboard{padding:30px 20px 56px}.vsa-layout{grid-template-columns:minmax(0,1fr);gap:18px}.vsa-sidebar{position:static;padding:12px 14px}.vsa-customer-mini{padding-bottom:13px;margin-bottom:10px}.vsa-nav{display:flex;flex-wrap:wrap;gap:7px}.vsa-nav button{width:auto;min-height:42px}.vsa-sidebar-bottom{margin-top:10px;padding-top:9px}.vsa-sidebar-bottom button{width:auto}.vsa-main{width:100%}}
        @media(max-width:700px){.vsa-dashboard{padding:22px 13px 44px}.vsa-heading{align-items:flex-start;flex-direction:column;gap:16px}.vsa-heading-actions{width:100%}.vsa-heading-actions .vsa-button{flex:1}.vsa-stats{grid-template-columns:1fr;gap:10px}.vsa-stat{min-height:82px;padding:14px}.vsa-shortcuts{grid-template-columns:1fr;gap:10px}.vsa-shortcut{min-height:72px;padding:13px}.vsa-panel{padding:17px;border-radius:12px}.vsa-panel-heading{align-items:flex-start}.vsa-panel-heading h2{font-size:18px}.vsa-form-grid,.vsa-info-grid{grid-template-columns:1fr}.vsa-order-top{align-items:flex-start;padding:15px}.vsa-order-right{max-width:42%}.vsa-order-total{font-size:13px}.vsa-order-details{padding:14px}}
        @media(max-width:420px){.vsa-dashboard{padding-right:10px;padding-left:10px}.vsa-panel-heading{flex-direction:column}.vsa-order-tools{align-items:stretch}.vsa-filter{width:100%}.vsa-nav{overflow-x:auto;flex-wrap:nowrap}.vsa-nav button{flex:0 0 auto;white-space:nowrap}}
        @media(prefers-reduced-motion:reduce){.vsa-dashboard *{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
      `}</style>
      {/* ===== END BATCH 1: CUSTOMER DASHBOARD STYLES ===== */}
      <div className="vsa-container">
        {loading ? <div className="vsa-loading"><RefreshCw size={27}/><p>Loading your customer dashboard...</p></div> : <>
          <header className="vsa-heading"><div><p className="vsa-eyebrow">Valuedam customer centre</p><h1>{activeSection === 'overview' ? `Welcome, ${greetingName}` : sectionLabel}</h1><p>{activeSection === 'overview' ? 'Manage your purchases, account details and shopping activity in one place.' : activeSection === 'orders' ? 'Search your purchases and follow their payment and delivery progress.' : activeSection === 'profile' ? 'Keep your contact information up to date.' : 'Manage your shopping preferences and customer details.'}</p></div>
            <div className="vsa-heading-actions"><Link to="/store" className="vsa-button vsa-button-secondary"><ShoppingBag size={16}/> Continue shopping</Link><button className="vsa-button vsa-button-secondary" type="button" onClick={refreshOrders} disabled={refreshing}><RefreshCw size={15} className={refreshing ? 'vsa-spinning' : ''}/> {refreshing ? 'Refreshing...' : 'Refresh'}</button></div>
          </header>
          {error && <div className="vsa-message vsa-error"><AlertCircle size={16}/><span>{error}</span><button type="button" aria-label="Dismiss error" onClick={() => setError('')} style={{marginLeft:'auto',border:0,background:'transparent',color:'inherit',cursor:'pointer'}}><X size={15}/></button></div>}
          {success && <div className="vsa-message vsa-success"><CheckCircle2 size={16}/><span>{success}</span></div>}
          <div className="vsa-layout">
            <aside className="vsa-sidebar" aria-label="Customer account navigation"><div className="vsa-customer-mini"><div className="vsa-avatar">{greetingName.charAt(0).toUpperCase()}</div><div style={{minWidth:0}}><strong>{greetingName}</strong><span>{user?.email || 'Valuedam customer'}</span></div></div>
              <nav className="vsa-nav">{NAV_ITEMS.map((item) => { const Icon = item.icon; return <button key={item.id} type="button" className={activeSection === item.id ? 'active' : ''} onClick={() => {setActiveSection(item.id);setSuccess('');}}><Icon size={17}/><span>{item.label}</span></button>; })}</nav>
              <div className="vsa-sidebar-bottom"><button type="button" onClick={logout} disabled={loggingOut}><LogOut size={16}/>{loggingOut ? 'Logging out...' : 'Sign out'}</button></div>
            </aside>
            <div className="vsa-main">
              {activeSection === 'overview' && <>
                <section className="vsa-stats" aria-label="Account statistics">
                  <button type="button" className="vsa-stat vsa-stat-button" onClick={() => openOrders('all')} aria-label={`View all ${orders.length} orders`}>
                    <div className="vsa-stat-icon"><Package size={20}/></div><div><strong>{orders.length}</strong><span>Total orders</span></div><ArrowRight size={17} aria-hidden="true" style={{marginLeft:'auto',flexShrink:0,color:'#a47600'}}/>
                  </button>
                  <button type="button" className="vsa-stat vsa-stat-button" onClick={() => openOrders('active')} aria-label={`View ${activeOrders} orders in progress`}>
                    <div className="vsa-stat-icon"><Truck size={20}/></div><div><strong>{activeOrders}</strong><span>Orders in progress</span></div><ArrowRight size={17} aria-hidden="true" style={{marginLeft:'auto',flexShrink:0,color:'#a47600'}}/>
                  </button>
                  <button type="button" className="vsa-stat vsa-stat-button" onClick={() => openOrders('paid')} aria-label="View orders included in total confirmed spend">
                    <div className="vsa-stat-icon"><Wallet size={20}/></div><div><strong>{money(totalSpent)}</strong><span>Total confirmed spend</span></div><ArrowRight size={17} aria-hidden="true" style={{marginLeft:'auto',flexShrink:0,color:'#a47600'}}/>
                  </button>
                </section>
                <section className="vsa-shortcuts" aria-label="Customer services">
                  <button type="button" className="vsa-shortcut" onClick={() => openShoppingSection('wishlist')}><div className="vsa-shortcut-icon"><Heart size={18}/></div><div><strong>Wishlist</strong><small>View saved products</small></div><ArrowRight size={16} aria-hidden="true" style={{marginLeft:'auto',flexShrink:0,color:'#a47600'}}/></button>
                  <button type="button" className="vsa-shortcut" onClick={() => openShoppingSection('addresses')}><div className="vsa-shortcut-icon"><MapPin size={18}/></div><div><strong>Saved addresses</strong><small>Manage delivery addresses</small></div><ArrowRight size={16} aria-hidden="true" style={{marginLeft:'auto',flexShrink:0,color:'#a47600'}}/></button>
                  <button type="button" className="vsa-shortcut" onClick={() => openShoppingSection('recently-viewed')}><div className="vsa-shortcut-icon"><Activity size={18}/></div><div><strong>Recently viewed</strong><small>Continue exploring products</small></div><ArrowRight size={16} aria-hidden="true" style={{marginLeft:'auto',flexShrink:0,color:'#a47600'}}/></button>
                </section>
                <section className="vsa-panel"><div className="vsa-panel-heading"><div><h2>Recent orders</h2><p>Your latest purchases and their current status.</p></div><button className="vsa-button vsa-button-secondary" type="button" onClick={() => setActiveSection('orders')}>View all orders <ArrowRight size={15}/></button></div>{orders.length ? orders.slice(0,3).map((order) => <OrderCard key={order.id} order={order} expandedOrder={expandedOrder} setExpandedOrder={setExpandedOrder}/>) : <EmptyOrders/>}</section>
                <section className="vsa-panel"><div className="vsa-panel-heading"><div><h2>Account snapshot</h2><p>A quick look at your customer account.</p></div><User size={21} color="#a47600"/></div><div className="vsa-info-grid"><Info label="Customer name" icon={<UserRound size={14}/>} value={profile.full_name || 'Not added yet'}/><Info label="Email address" icon={<CreditCard size={14}/>} value={user?.email || 'Not available'}/><Info label="Delivered orders" icon={<Activity size={14}/>} value={deliveredOrders}/><Info label="Account created" icon={<CalendarDays size={14}/>} value={user?.created_at ? dateText(user.created_at) : 'Not available'}/></div><div style={{marginTop:16}}><button className="vsa-button vsa-button-secondary" type="button" onClick={() => setActiveSection('profile')}>Edit profile <ArrowRight size={15}/></button></div></section>
              </>}
              {activeSection === 'orders' && <section className="vsa-panel"><div className="vsa-panel-heading"><div><h2>My orders</h2><p>{orders.length} order{orders.length === 1 ? '' : 's'} in your account.</p></div><Package size={22} color="#a47600"/></div><div className="vsa-order-tools"><label className="vsa-search"><Search size={16}/><input value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Search order number, reference or product" aria-label="Search orders"/></label><select className="vsa-filter" value={orderFilter} onChange={(event) => setOrderFilter(event.target.value)} aria-label="Filter orders"><option value="all">All orders</option><option value="active">In progress</option><option value="paid">Paid / confirmed</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option></select></div>{filteredOrders.length ? filteredOrders.map((order) => <OrderCard key={order.id} order={order} expandedOrder={expandedOrder} setExpandedOrder={setExpandedOrder}/>) : <div className="vsa-empty"><Package size={35}/><h3>{orders.length ? 'No matching orders' : 'No orders yet'}</h3><p>{orders.length ? 'Try a different search term or order filter.' : 'Your purchases will appear here after you place an order.'}</p>{orders.length ? <button className="vsa-button vsa-button-secondary" type="button" onClick={() => {setOrderSearch('');setOrderFilter('all');}}>Clear filters</button> : <Link className="vsa-button" to="/store">Start shopping</Link>}</div>}</section>}
              {activeSection === 'profile' && <section className="vsa-panel"><div className="vsa-panel-heading"><div><h2>Personal information</h2><p>Update the details used for your customer account.</p></div><ShieldCheck size={22} color="#a47600"/></div><form onSubmit={saveProfile}><div className="vsa-form-grid"><div className="vsa-field"><label htmlFor="vsa-full-name">Full name</label><input id="vsa-full-name" value={profile.full_name} onChange={(event) => setProfile((current) => ({...current,full_name:event.target.value}))} placeholder="Enter your full name" autoComplete="name" required/></div><div className="vsa-field"><label htmlFor="vsa-phone">Phone number</label><input id="vsa-phone" type="tel" value={profile.phone} onChange={(event) => setProfile((current) => ({...current,phone:event.target.value}))} placeholder="Enter your phone number" autoComplete="tel"/></div><div className="vsa-field"><label htmlFor="vsa-email">Email address</label><input id="vsa-email" type="email" value={user?.email || ''} disabled/></div></div><div className="vsa-form-actions"><button className="vsa-button" type="submit" disabled={saving}><Save size={16}/>{saving ? 'Saving profile...' : 'Save changes'}</button></div></form></section>}
              {/* ===== BEGIN BATCH 2: CUSTOMER SHOPPING SECTIONS ===== */}
              {['wishlist', 'addresses', 'recently-viewed'].includes(activeSection) && <StoreCustomerShopping section={activeSection} user={user}/>}
              {/* ===== END BATCH 2: CUSTOMER SHOPPING SECTIONS ===== */}
            </div>
          </div>
        </>}
      </div>
    </main>
    <StoreFooter/>
  </>;
}

function Info({ label, icon, value }) {
  return <div className="vsa-info"><div className="vsa-info-label">{icon} {label}</div><div className="vsa-info-value">{value}</div></div>;
}

function EmptyOrders() {
  return <div className="vsa-empty"><ShoppingBag size={38}/><h3>No orders yet</h3><p>Your orders will appear here when you shop at Valuedam Online Store.</p><Link to="/store" className="vsa-button">Start shopping</Link></div>;
}

function OrderCard({ order, expandedOrder, setExpandedOrder }) {
  const isExpanded = expandedOrder === order.id;
  const paymentIsPaid = String(order.payment_status || '').trim().toLowerCase() === 'paid';
  const orderIsCancelled = orderStatus(order) === 'cancelled';
  const canResumePayment = !paymentIsPaid && !orderIsCancelled;
  return <article className="vsa-order">
    <div className="vsa-order-top"><div><div className="vsa-order-number">Order #{order.order_number || order.id}</div><span className="vsa-order-date">{dateText(order.created_at)}</span><div className="vsa-badges"><span className={`vsa-badge ${statusClass(order.order_status)}`}>{order.order_status || 'Pending'}</span><span className={`vsa-badge ${statusClass(order.payment_status)}`}>Payment: {order.payment_status || 'Unpaid'}</span></div></div>
      <div className="vsa-order-right"><div className="vsa-order-total">{money(order.total)}</div>{canResumePayment && <Link to={`/store/checkout?resume=${encodeURIComponent(order.id)}`} className="vsa-button" style={{minHeight:36,marginTop:9,padding:'8px 11px',fontSize:11}}> <CreditCard size={14}/> Complete Payment </Link>}<button className="vsa-expand" type="button" onClick={() => setExpandedOrder(isExpanded ? null : order.id)}>{isExpanded ? 'Hide details' : 'View details'}{isExpanded ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}</button></div>
    </div>
    {isExpanded && <div className="vsa-order-details"><h3>Products ordered</h3>{order.items?.length ? order.items.map((item) => <div className="vsa-item" key={item.id}><div><strong>{item.product_name}</strong><small>Quantity: {item.quantity} × {money(item.unit_price)}</small></div><strong>{money(item.line_total)}</strong></div>) : <p className="vsa-muted">No product details are available.</p>}
      <div className="vsa-info-grid">
        <Info label="Payment status" icon={<CreditCard size={13}/>} value={order.payment_status || 'Unpaid'}/>
        <Info label="Payment method" icon={<Wallet size={13}/>} value={paymentMethodLabel(order.payment_method)}/>
        <div className="vsa-info"><div className="vsa-info-label"><MapPin size={13}/> Delivery method</div><div className="vsa-info-value">{order.delivery_method || 'Not specified'}</div><small>{order.pickup_location || [order.delivery_address,order.delivery_city,order.delivery_state].filter(Boolean).join(', ') || 'No address available'}</small></div>
        <div className="vsa-info"><div className="vsa-info-label"><Truck size={13}/> Dispatch information</div><div className="vsa-info-value">{order.dispatch_location_name || 'Not yet assigned'}</div><small>{[order.dispatch_location_city,order.dispatch_location_state].filter(Boolean).join(', ')}</small></div>
        <div className="vsa-info"><div className="vsa-info-label"><ShieldCheck size={13}/> Tracking</div><div className="vsa-info-value">{order.tracking_reference || 'Tracking not yet available'}</div>{order.dispatch_company && <small>Dispatch company: {order.dispatch_company}</small>}</div>
      </div>
      {order.payment_reference && <p className="vsa-muted" style={{marginTop:12}}>Payment reference: {order.payment_reference}</p>}{order.dispatched_at && <p className="vsa-muted" style={{marginTop:13}}>Dispatched: {dateText(order.dispatched_at)}</p>}{order.delivered_at && <p className="vsa-muted">Delivered: {dateText(order.delivered_at)}</p>}
      <div style={{marginTop:16}}><strong style={{fontSize:12}}>Order summary</strong><div className="vsa-item"><span>Subtotal</span><span>{money(order.subtotal)}</span></div><div className="vsa-item"><span>Delivery fee</span><span>{money(order.delivery_fee)}</span></div><div className="vsa-item"><strong>Total</strong><strong>{money(order.total)}</strong></div></div>
    </div>}
  </article>;
}
