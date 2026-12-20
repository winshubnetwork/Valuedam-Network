import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MapPin, Clock, Plus, Trash2, Pencil, ExternalLink, LoaderCircle, Package } from 'lucide-react';
import { supabase } from '../lib/supabase';

const RECENT_KEY = 'valuedam_store_recently_viewed';
const PRODUCT_IMAGE_BUCKET = 'store-product-images';

function resolveProductImage(image) {
  if (image?.external_url) return image.external_url;
  if (image?.storage_path) {
    return supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(image.storage_path).data.publicUrl || '';
  }
  return '';
}
const emptyAddress = {
  label: 'Home', recipient_name: '', phone: '', state: '', lga: '', city: '',
  street_address: '', directions: '', is_default: false,
};

function naira(value) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function readRecentlyViewed() {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(value) ? value.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export default function StoreCustomerShopping({ section, user }) {
  const [wishlist, setWishlist] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [recent, setRecent] = useState(readRecentlyViewed);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyAddress);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError('');
    try {
      if (section === 'wishlist') {
        // Load wishlist rows first. Do not embed store_products in this
        // query: an older relationship selection requested the nonexistent
        // store_products.image_url column and caused the PostgREST error.
        const { data: wishlistRows, error: wishlistError } = await supabase
          .from('store_customer_wishlist_items')
          .select('id, product_id, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });
        if (wishlistError) throw wishlistError;

        const productIds = [...new Set((wishlistRows || []).map((row) => row.product_id).filter(Boolean))];
        let productsById = new Map();
        let imageByProduct = new Map();

        if (productIds.length) {
          // Fetch product fields separately and explicitly exclude image_url.
          const { data: productRows, error: productsError } = await supabase
            .from('store_products')
            .select('id, name, slug, price, status')
            .in('id', productIds);
          if (productsError) throw productsError;

          (productRows || []).forEach((product) => productsById.set(product.id, product));

          const { data: imageRows, error: imageError } = await supabase
            .from('store_product_images')
            .select('product_id, storage_path, external_url, is_primary, sort_order')
            .in('product_id', productIds)
            .order('is_primary', { ascending: false })
            .order('sort_order', { ascending: true });

          if (imageError) throw imageError;
          (imageRows || []).forEach((image) => {
            const url = resolveProductImage(image);
            if (url && !imageByProduct.has(image.product_id)) {
              imageByProduct.set(image.product_id, url);
            }
          });
        }

        const activeRows = (wishlistRows || []).filter((row) => {
          return productsById.get(row.product_id)?.status === 'active';
        });

        setWishlist(activeRows.map((row) => {
          const product = productsById.get(row.product_id);
          return {
            ...row,
            store_products: product
              ? { ...product, image_url: imageByProduct.get(row.product_id) || '' }
              : null,
          };
        }));
      } else if (section === 'addresses') {
        const { data, error: queryError } = await supabase
          .from('store_customer_addresses')
          .select('id, label, recipient_name, phone, state, lga, city, street_address, directions, is_default, created_at, updated_at')
          .eq('user_id', user.id)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false });
        if (queryError) throw queryError;
        setAddresses(data || []);
      } else if (section === 'recently-viewed') {
        setRecent(readRecentlyViewed());
      }
    } catch (err) {
      setError(err.message || 'We could not load this section.');
    } finally {
      setLoading(false);
    }
  }, [section, user?.id]);

  useEffect(() => { loadData(); }, [loadData]);

  function beginAdd() {
    setEditingId(null);
    setForm({ ...emptyAddress, recipient_name: user?.user_metadata?.full_name || '', phone: user?.user_metadata?.phone || '' });
    setFormOpen(true);
    setError('');
    setNotice('');
  }

  function beginEdit(address) {
    setEditingId(address.id);
    setForm({ ...emptyAddress, ...address });
    setFormOpen(true);
    setError('');
    setNotice('');
  }

  async function saveAddress(event) {
    event.preventDefault();
    if (!user?.id || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        user_id: user.id,
        label: form.label.trim() || 'Home',
        recipient_name: form.recipient_name.trim(),
        phone: form.phone.trim(),
        state: form.state.trim(),
        lga: form.lga.trim(),
        city: form.city.trim(),
        street_address: form.street_address.trim(),
        directions: form.directions.trim() || null,
        is_default: Boolean(form.is_default),
        updated_at: new Date().toISOString(),
      };
      if (payload.is_default) {
        const { error: clearError } = await supabase.from('store_customer_addresses').update({ is_default: false }).eq('user_id', user.id);
        if (clearError) throw clearError;
      }
      const request = editingId
        ? supabase.from('store_customer_addresses').update(payload).eq('id', editingId).eq('user_id', user.id)
        : supabase.from('store_customer_addresses').insert(payload);
      const { error: saveError } = await request;
      if (saveError) throw saveError;
      setFormOpen(false);
      setEditingId(null);
      setNotice('Your address has been saved.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not save this address.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteAddress(id) {
    if (!window.confirm('Delete this saved address?')) return;
    const { error: deleteError } = await supabase.from('store_customer_addresses').delete().eq('id', id).eq('user_id', user.id);
    if (deleteError) setError(deleteError.message || 'Could not delete this address.');
    else { setNotice('Address deleted.'); await loadData(); }
  }

  async function makeDefault(address) {
    setError('');
    const { error: clearError } = await supabase.from('store_customer_addresses').update({ is_default: false }).eq('user_id', user.id);
    if (clearError) { setError(clearError.message); return; }
    const { error: updateError } = await supabase.from('store_customer_addresses').update({ is_default: true }).eq('id', address.id).eq('user_id', user.id);
    if (updateError) setError(updateError.message);
    else { setNotice('Default address updated.'); await loadData(); }
  }

  async function removeWishlistItem(id) {
    const { error: deleteError } = await supabase.from('store_customer_wishlist_items').delete().eq('id', id).eq('user_id', user.id);
    if (deleteError) setError(deleteError.message || 'Could not remove this product.');
    else setWishlist((current) => current.filter((item) => item.id !== id));
  }

  const heading = section === 'wishlist' ? 'My wishlist' : section === 'addresses' ? 'Saved addresses' : 'Recently viewed';
  const description = section === 'wishlist'
    ? 'Products you have saved to consider buying later.'
    : section === 'addresses'
      ? 'Keep delivery destinations ready for faster checkout.'
      : 'Pick up where you left off with products you recently explored.';

  return (
    <section className="vsa-panel vsa-shopping-section">
      <div className="vsa-panel-heading">
        <div><h2>{heading}</h2><p>{description}</p></div>
        {section === 'addresses' && <button className="vsa-button" type="button" onClick={beginAdd}><Plus size={16}/> Add address</button>}
      </div>
      {error && <p className="vsa-message vsa-error" role="alert">{error}</p>}
      {notice && <p className="vsa-message vsa-success" role="status">{notice}</p>}
      {loading ? <div className="vsa-empty"><LoaderCircle size={26}/> <p>Loading...</p></div> : null}

      {!loading && section === 'wishlist' && (
        wishlist.length ? <div className="vsa-shopping-grid">{wishlist.map((row) => {
          const product = row.store_products;
          return <article className="vsa-shopping-card" key={row.id}>
            <Link to={`/store/product/${product.slug}`} className="vsa-shopping-image">{product.image_url ? <img src={product.image_url} alt={product.name}/> : <Package size={30}/>}</Link>
            <div className="vsa-shopping-card-body"><Link to={`/store/product/${product.slug}`} className="vsa-shopping-product-name">{product.name}</Link><strong>{naira(product.price)}</strong><div className="vsa-shopping-actions"><Link className="vsa-button vsa-button-secondary" to={`/store/product/${product.slug}`}>View product <ExternalLink size={14}/></Link><button className="vsa-icon-button" type="button" onClick={() => removeWishlistItem(row.id)} aria-label={`Remove ${product.name} from wishlist`}><Trash2 size={16}/></button></div></div>
          </article>;
        })}</div> : <div className="vsa-empty"><Heart size={35}/><h3>Your wishlist is empty</h3><p>Save products from their product pages and they will appear here.</p><Link className="vsa-button" to="/store">Explore products</Link></div>
      )}

      {!loading && section === 'addresses' && (
        <>
          {formOpen && <form className="vsa-address-form" onSubmit={saveAddress}>
            <div className="vsa-form-grid">
              <div className="vsa-field"><label>Address label</label><input value={form.label} maxLength={40} onChange={(e) => setForm((v) => ({...v,label:e.target.value}))} placeholder="Home, Office, etc." required/></div>
              <div className="vsa-field"><label>Recipient name</label><input value={form.recipient_name} maxLength={120} onChange={(e) => setForm((v) => ({...v,recipient_name:e.target.value}))} required/></div>
              <div className="vsa-field"><label>Phone number</label><input type="tel" value={form.phone} maxLength={40} onChange={(e) => setForm((v) => ({...v,phone:e.target.value}))} required/></div>
              <div className="vsa-field"><label>State</label><input value={form.state} maxLength={100} onChange={(e) => setForm((v) => ({...v,state:e.target.value}))} required/></div>
              <div className="vsa-field"><label>Local Government Area</label><input value={form.lga} maxLength={120} onChange={(e) => setForm((v) => ({...v,lga:e.target.value}))} required/></div>
              <div className="vsa-field"><label>City / Town</label><input value={form.city} maxLength={120} onChange={(e) => setForm((v) => ({...v,city:e.target.value}))} required/></div>
              <div className="vsa-field" style={{gridColumn:'1/-1'}}><label>Street / House address</label><textarea value={form.street_address} maxLength={500} onChange={(e) => setForm((v) => ({...v,street_address:e.target.value}))} rows={3} required/></div>
              <div className="vsa-field" style={{gridColumn:'1/-1'}}><label>Landmark / Directions (optional)</label><textarea value={form.directions || ''} maxLength={500} onChange={(e) => setForm((v) => ({...v,directions:e.target.value}))} rows={2}/></div>
            </div>
            <label className="vsa-address-default"><input type="checkbox" checked={Boolean(form.is_default)} onChange={(e) => setForm((v) => ({...v,is_default:e.target.checked}))}/> Set as my default delivery address</label>
            <div className="vsa-shopping-actions"><button className="vsa-button" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save address'}</button><button className="vsa-button vsa-button-secondary" type="button" onClick={() => setFormOpen(false)}>Cancel</button></div>
          </form>}
          {addresses.length ? <div className="vsa-address-list">{addresses.map((address) => <article className="vsa-address-card" key={address.id}>
            <div className="vsa-address-card-top"><div><strong><MapPin size={15}/> {address.label}</strong>{address.is_default && <span className="vsa-address-default-tag">Default</span>}</div><div className="vsa-shopping-actions"><button className="vsa-icon-button" type="button" onClick={() => beginEdit(address)} aria-label="Edit address"><Pencil size={16}/></button><button className="vsa-icon-button" type="button" onClick={() => deleteAddress(address.id)} aria-label="Delete address"><Trash2 size={16}/></button></div></div>
            <p><strong>{address.recipient_name}</strong> · {address.phone}</p><p>{address.street_address}, {address.lga}, {address.city}, {address.state}</p>{address.directions && <small>{address.directions}</small>}
            {!address.is_default && <button className="vsa-text-button" type="button" onClick={() => makeDefault(address)}>Make default</button>}
          </article>)}</div> : !formOpen && <div className="vsa-empty"><MapPin size={35}/><h3>No saved addresses</h3><p>Add your home, office or another delivery destination for quicker checkout.</p><button className="vsa-button" type="button" onClick={beginAdd}><Plus size={16}/> Add your first address</button></div>}
        </>
      )}

      {!loading && section === 'recently-viewed' && (
        recent.length ? <><div className="vsa-shopping-grid">{recent.map((product) => <article className="vsa-shopping-card" key={product.id}><Link to={`/store/product/${product.slug}`} className="vsa-shopping-image">{product.image_url ? <img src={product.image_url} alt={product.name}/> : <Clock size={30}/>}</Link><div className="vsa-shopping-card-body"><Link to={`/store/product/${product.slug}`} className="vsa-shopping-product-name">{product.name}</Link><strong>{naira(product.price)}</strong><Link className="vsa-button vsa-button-secondary" to={`/store/product/${product.slug}`}>View product <ExternalLink size={14}/></Link></div></article>)}</div><button className="vsa-text-button" type="button" onClick={() => {localStorage.removeItem(RECENT_KEY);setRecent([]);}}>Clear recently viewed</button></> : <div className="vsa-empty"><Clock size={35}/><h3>No recently viewed products</h3><p>Products you visit will be listed here for easy access.</p><Link className="vsa-button" to="/store">Browse products</Link></div>
      )}
      <style>{`
        .vsa-shopping-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
        .vsa-shopping-card,.vsa-address-card{min-width:0;border:1px solid #e7eaf0;border-radius:12px;background:#fff;overflow:hidden}
        .vsa-shopping-image{display:grid;place-items:center;height:170px;background:#f7f8fa;color:#9aa3b2;text-decoration:none}.vsa-shopping-image img{width:100%;height:100%;object-fit:contain}
        .vsa-shopping-card-body{display:grid;gap:9px;padding:14px}.vsa-shopping-product-name{color:#172033;font-size:13px;font-weight:800;text-decoration:none;line-height:1.5}.vsa-shopping-product-name:hover{color:#9b6d00}
        .vsa-shopping-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.vsa-icon-button{display:grid;place-items:center;width:38px;height:38px;border:1px solid #e3e7ed;border-radius:9px;background:#fff;color:#647084;cursor:pointer}.vsa-icon-button:hover{border-color:#e7bd55;color:#9b6d00}
        .vsa-address-form{margin-bottom:18px;padding:18px;border:1px solid #e7eaf0;border-radius:12px;background:#fafbfc}.vsa-address-form textarea{width:100%;padding:10px 12px;border:1px solid #dfe4eb;border-radius:8px;font:inherit;font-size:13px;resize:vertical}.vsa-address-default{display:flex;align-items:center;gap:9px;margin:15px 0;color:#475467;font-size:12px;font-weight:700}.vsa-address-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.vsa-address-card{padding:16px}.vsa-address-card-top,.vsa-address-card-top>div{display:flex;align-items:center;justify-content:space-between;gap:9px}.vsa-address-card-top strong{display:flex;align-items:center;gap:7px;color:#172033;font-size:13px}.vsa-address-default-tag{padding:4px 8px;border-radius:30px;background:#fff2ce;color:#805900;font-size:10px;font-weight:800}.vsa-address-card p{margin:11px 0 0;color:#596579;font-size:12px;line-height:1.6}.vsa-address-card small{display:block;margin-top:7px;color:#7b8494;font-size:11px}.vsa-text-button{margin-top:12px;padding:0;border:0;background:transparent;color:#946600;font:inherit;font-size:12px;font-weight:800;cursor:pointer}
        @media(max-width:900px){.vsa-shopping-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:620px){.vsa-shopping-grid,.vsa-address-list{grid-template-columns:1fr}.vsa-shopping-image{height:190px}}
      `}</style>
    </section>
  );
}
