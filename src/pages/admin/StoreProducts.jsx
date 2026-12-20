
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ImagePlus, LoaderCircle,
  Pencil, Plus, RefreshCw, Search, ShoppingBag, Trash2,
  UploadCloud, X
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import ProductDescriptionEditor from '../../store/ProductDescriptionEditor';
import { sanitizeProductDescription } from '../../store/productDescription';

const BUCKET = 'store-product-images';
const PRODUCT_DRAFT_PREFIX = 'valuedam_store_product_form_draft_v1';

const PRODUCT_TYPES = [
  { value: 'physical', label: 'Physical product', description: 'Items that require delivery or pickup.' },
  { value: 'digital_download', label: 'Digital download / eBook / document', description: 'eBooks, PDFs, documents, templates, guides and reports.' },
  { value: 'audio', label: 'Audio / music / audiobook', description: 'Music, beats, audiobooks, podcasts and sound effects.' },
  { value: 'video_course', label: 'Video / online course', description: 'Video lessons, training programmes and online courses.' },
  { value: 'digital_asset', label: 'Digital asset', description: 'Domains, websites, online businesses, software and other digital assets.' },
  { value: 'digital_service', label: 'Digital service', description: 'Web design, writing, marketing, SEO and other digital services.' },
];

const ASSET_TYPES = [
  { value: 'domain', label: 'Domain name' },
  { value: 'website', label: 'Website / online business' },
  { value: 'software', label: 'Software / script / plugin / theme / app' },
  { value: 'graphics', label: 'Graphics / design asset' },
  { value: 'saas', label: 'SaaS / online tool' },
  { value: 'licence', label: 'Software licence' },
  { value: 'other', label: 'Other digital asset' },
];

const EMPTY_FORM = {
  name: '',
  slug: '',
  sku: '',
  category_id: '',
  short_description: '',
  description: '',
  price: '',
  compare_at_price: '',
  stock_quantity: '0',
  track_inventory: true,
  status: 'draft',
  featured: false,
  meta_title: '',
  meta_description: '',
  image_alt: '',
  product_type: 'physical',
};

const EMPTY_DIGITAL_DETAILS = {
  asset_type: 'domain',
};

const EMPTY_AFFILIATE_DETAILS = {
  is_affiliate: false,
  partner_name: '',
  affiliate_url: '',
  button_text: 'View Offer',
  commission_type: '',
  commission_value: '',
};

function productDraftKey(productId) {
  return `${PRODUCT_DRAFT_PREFIX}:${productId || 'new'}`;
}

function readProductDraft(productId) {
  try {
    const saved = window.localStorage.getItem(productDraftKey(productId));
    return saved ? JSON.parse(saved) : null;
  } catch (error) {
    console.warn('Unable to read the saved product draft:', error);
    return null;
  }
}

function writeProductDraft(productId, draft) {
  try {
    window.localStorage.setItem(productDraftKey(productId), JSON.stringify(draft));
    return true;
  } catch (error) {
    console.warn('Unable to save the product draft:', error);
    return false;
  }
}

function safeText(value) {
  return value == null ? '' : String(value).trim();
}

const money = (value) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

function slugify(value) {
  return safeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function imageUrl(image) {
  if (image?.external_url) return image.external_url;

  if (image?.storage_path && supabase) {
    return supabase.storage
      .from(BUCKET)
      .getPublicUrl(image.storage_path).data.publicUrl;
  }

  return '';
}

function StatusPill({ status }) {
  const safeStatus = safeText(status) || 'draft';

  return (
    <span className={`sp-status sp-status-${safeStatus}`}>
      {safeStatus.replaceAll('_', ' ')}
    </span>
  );
}

/*
 * These are public product-listing fields.
 * Never add passwords, private download URLs, licence keys,
 * account credentials, or private transfer instructions here.
 */
const DIGITAL_FIELDS = {
  digital_download: [
    { key: 'author', label: 'Author / creator' },
    { key: 'publisher', label: 'Publisher' },
    { key: 'language', label: 'Language' },
    { key: 'file_formats', label: 'Available formats', placeholder: 'PDF, EPUB, DOCX, ZIP' },
    { key: 'pages', label: 'Number of pages', type: 'number' },
    { key: 'file_size', label: 'File size', placeholder: 'e.g. 12 MB' },
    { key: 'edition', label: 'Edition / version' },
    { key: 'preview_url', label: 'Public preview URL', type: 'url' },
    { key: 'licence', label: 'Usage licence', placeholder: 'Personal use, commercial use, etc.' },
    { key: 'update_policy', label: 'Update policy', type: 'textarea' },
  ],
  audio: [
    { key: 'artist', label: 'Artist / creator' },
    { key: 'producer', label: 'Producer' },
    { key: 'audio_type', label: 'Audio type', placeholder: 'Music, beat, audiobook, podcast, sound effect' },
    { key: 'audio_format', label: 'Audio format', placeholder: 'MP3, WAV, FLAC, AAC' },
    { key: 'duration', label: 'Duration', placeholder: 'e.g. 03:45 or 2 hours' },
    { key: 'file_size', label: 'File size', placeholder: 'e.g. 25 MB' },
    { key: 'sample_url', label: 'Public audio sample URL', type: 'url' },
    { key: 'rights', label: 'Usage rights / licence', type: 'textarea' },
  ],
  video_course: [
    { key: 'instructor', label: 'Instructor / creator' },
    { key: 'lesson_count', label: 'Number of lessons', type: 'number' },
    { key: 'duration', label: 'Total duration', placeholder: 'e.g. 8 hours' },
    { key: 'level', label: 'Course level', placeholder: 'Beginner, intermediate, advanced' },
    { key: 'language', label: 'Language' },
    { key: 'curriculum', label: 'Curriculum / lesson outline', type: 'textarea' },
    { key: 'learning_outcomes', label: 'Learning outcomes', type: 'textarea' },
    { key: 'preview_url', label: 'Public preview URL', type: 'url' },
    { key: 'hosting_platform', label: 'Hosting platform', placeholder: 'e.g. Vimeo, YouTube, course platform' },
    { key: 'access_duration', label: 'Access duration', placeholder: 'Lifetime, 12 months, etc.' },
    { key: 'certificate', label: 'Certificate information' },
  ],
  domain: [
    { key: 'domain_name', label: 'Domain name', placeholder: 'example.com' },
    { key: 'extension', label: 'Domain extension', placeholder: '.com, .ng, .org' },
    { key: 'registration_date', label: 'Registration date', type: 'date' },
    { key: 'expiry_date', label: 'Expiration date', type: 'date' },
    { key: 'registrar', label: 'Registrar' },
    { key: 'renewal_cost', label: 'Annual renewal cost (NGN)', type: 'number' },
    { key: 'monthly_traffic', label: 'Monthly traffic / visits', type: 'number' },
    { key: 'monthly_revenue', label: 'Monthly revenue (NGN)', type: 'number' },
    { key: 'niche', label: 'Niche / industry' },
    { key: 'valuation', label: 'Asking valuation (NGN)', type: 'number' },
    { key: 'transfer_method', label: 'Transfer method', placeholder: 'Registrar push, authorisation code, etc.' },
    { key: 'ownership_verification', label: 'Ownership verification status', placeholder: 'Verified, pending verification, etc.' },
  ],
  website: [
    { key: 'website_url', label: 'Website URL', type: 'url' },
    { key: 'platform', label: 'Platform / technology', placeholder: 'WordPress, Shopify, custom, etc.' },
    { key: 'launch_date', label: 'Launch date', type: 'date' },
    { key: 'monthly_visitors', label: 'Monthly visitors', type: 'number' },
    { key: 'monthly_revenue', label: 'Monthly revenue (NGN)', type: 'number' },
    { key: 'monthly_expenses', label: 'Monthly expenses (NGN)', type: 'number' },
    { key: 'monetization', label: 'Monetisation methods', type: 'textarea' },
    { key: 'hosting_cost', label: 'Hosting / renewal cost (NGN)', type: 'number' },
    { key: 'social_assets', label: 'Included social accounts / assets', type: 'textarea' },
    { key: 'ownership_verification', label: 'Ownership verification status' },
    { key: 'transfer_details', label: 'Public transfer overview', type: 'textarea' },
  ],
  software: [
    { key: 'developer', label: 'Developer / publisher' },
    { key: 'software_type', label: 'Software type', placeholder: 'Script, plugin, theme, app, SaaS, etc.' },
    { key: 'supported_platforms', label: 'Supported platforms', placeholder: 'Windows, Android, WordPress, etc.' },
    { key: 'version', label: 'Version' },
    { key: 'compatibility', label: 'Compatibility', type: 'textarea' },
    { key: 'licence_type', label: 'Licence type' },
    { key: 'activation_limit', label: 'Activation limit' },
    { key: 'documentation_url', label: 'Public documentation URL', type: 'url' },
    { key: 'demo_url', label: 'Public demo URL', type: 'url' },
    { key: 'updates_support', label: 'Updates and support', type: 'textarea' },
  ],
  graphics: [
    { key: 'creator', label: 'Creator / designer' },
    { key: 'asset_format', label: 'Formats', placeholder: 'PSD, AI, SVG, PNG, etc.' },
    { key: 'dimensions', label: 'Dimensions / size' },
    { key: 'software_compatibility', label: 'Compatible software' },
    { key: 'licence_type', label: 'Usage licence' },
    { key: 'preview_url', label: 'Public preview URL', type: 'url' },
  ],
  saas: [
    { key: 'developer', label: 'Developer / provider' },
    { key: 'website_url', label: 'Service URL', type: 'url' },
    { key: 'platform', label: 'Platform / technology' },
    { key: 'subscription_model', label: 'Subscription model' },
    { key: 'features', label: 'Features', type: 'textarea' },
    { key: 'licence_type', label: 'Licence / access type' },
    { key: 'support_details', label: 'Support and updates', type: 'textarea' },
  ],
  licence: [
    { key: 'software_name', label: 'Software / product name' },
    { key: 'developer', label: 'Developer / publisher' },
    { key: 'version', label: 'Version' },
    { key: 'licence_type', label: 'Licence type' },
    { key: 'activation_limit', label: 'Activation limit' },
    { key: 'compatibility', label: 'Compatibility', type: 'textarea' },
    { key: 'updates_support', label: 'Updates and support', type: 'textarea' },
  ],
  other: [
    { key: 'asset_description', label: 'Asset details', type: 'textarea' },
    { key: 'creator', label: 'Creator / owner' },
    { key: 'format', label: 'Format / platform' },
    { key: 'licence_type', label: 'Usage / ownership licence' },
    { key: 'transfer_method', label: 'Transfer overview' },
  ],
};

const DIGITAL_SERVICE_FIELDS = [
  { key: 'service_category', label: 'Service category', placeholder: 'Web design, SEO, writing, marketing, etc.' },
  { key: 'deliverables', label: 'Deliverables', type: 'textarea' },
  { key: 'scope', label: 'Scope of work', type: 'textarea' },
  { key: 'turnaround_time', label: 'Estimated turnaround time' },
  { key: 'revisions', label: 'Number of revisions included' },
  { key: 'customer_requirements', label: 'What the customer must provide', type: 'textarea' },
  { key: 'portfolio_url', label: 'Portfolio / sample URL', type: 'url' },
  { key: 'package_details', label: 'Package details', type: 'textarea' },
];

function makeCustomField() {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: '',
    value: '',
  };
}

export default function StoreProducts() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [productTypeSettings, setProductTypeSettings] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [draftStatus, setDraftStatus] = useState('');
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [digitalDetails, setDigitalDetails] = useState({ ...EMPTY_DIGITAL_DETAILS });
  const [affiliateDetails, setAffiliateDetails] = useState({ ...EMPTY_AFFILIATE_DETAILS });
  const [customFields, setCustomFields] = useState([]);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [existingImage, setExistingImage] = useState(null);
  const [existingImages, setExistingImages] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const [imageUrlInputs, setImageUrlInputs] = useState(['']);
  const [removeImage, setRemoveImage] = useState(false);

  const [categoryName, setCategoryName] = useState('');
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);

  const [selectedTagIds, setSelectedTagIds] = useState([]);
  const [tagName, setTagName] = useState('');
  const [showTagForm, setShowTagForm] = useState(false);
  const [creatingTag, setCreatingTag] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      if (!supabase) throw new Error('Supabase is not configured.');

      // Load the product list independently. A problem with optional admin
      // settings, categories, or tags must never hide products that exist.
      const [
        productsResult,
        categoriesResult,
        tagsResult,
        settingsResult,
      ] = await Promise.all([
        supabase.from('store_products').select('*').order('created_at', { ascending: false }),
        supabase.from('store_categories').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }),
        supabase.from('store_tags').select('*').order('name', { ascending: true }),
        supabase.from('store_product_type_settings').select('product_type, enabled'),
      ]);

      // Products are the primary data for this page. If this query succeeds,
      // render them even when one of the supporting queries fails.
      if (productsResult.error) throw productsResult.error;
      setProducts(productsResult.data || []);

      const warnings = [];

      if (categoriesResult.error) {
        console.error('Unable to load store categories:', categoriesResult.error);
        setCategories([]);
        warnings.push(`Categories could not be loaded: ${categoriesResult.error.message}`);
      } else {
        setCategories(categoriesResult.data || []);
      }

      if (tagsResult.error) {
        console.error('Unable to load store tags:', tagsResult.error);
        setTags([]);
        warnings.push(`Tags could not be loaded: ${tagsResult.error.message}`);
      } else {
        setTags(tagsResult.data || []);
      }

      if (settingsResult.error) {
        // The database trigger still enforces disabled product types.
        // Defaulting the selector to enabled prevents a schema-cache issue
        // from blocking the existing product list.
        console.error('Unable to load product type settings:', settingsResult.error);
        setProductTypeSettings([]);
        warnings.push(
          `Products loaded, but product-type settings could not be loaded: ${settingsResult.error.message}. Refresh the page in a moment.`
        );
      } else {
        setProductTypeSettings(settingsResult.data || []);
      }

      if (warnings.length) {
        setError(warnings.join(' '));
      }
    } catch (err) {
      console.error('Unable to load store products:', err);
      setProducts([]);
      setError(err?.message || 'Unable to load store products.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const enabledTypeMap = useMemo(() => {
    const map = {};
    PRODUCT_TYPES.forEach((type) => {
      const setting = productTypeSettings.find((item) => item.product_type === type.value);
      map[type.value] = setting ? Boolean(setting.enabled) : true;
    });
    return map;
  }, [productTypeSettings]);

  const selectedAssetType = safeText(digitalDetails.asset_type) || 'domain';

  const currentDigitalFields = useMemo(() => {
    if (form.product_type === 'digital_download') return DIGITAL_FIELDS.digital_download;
    if (form.product_type === 'audio') return DIGITAL_FIELDS.audio;
    if (form.product_type === 'video_course') return DIGITAL_FIELDS.video_course;
    if (form.product_type === 'digital_service') return DIGITAL_SERVICE_FIELDS;
    if (form.product_type === 'digital_asset') {
      return DIGITAL_FIELDS[selectedAssetType] || DIGITAL_FIELDS.other;
    }
    return [];
  }, [form.product_type, selectedAssetType]);

  useEffect(() => {
    if (!showForm) return undefined;

    const timeout = window.setTimeout(() => {
      const saved = writeProductDraft(editingId, {
        form,
        digitalDetails,
        affiliateDetails,
        customFields,
        selectedTagIds,
        imageUrlInputs,
        removedImageIds,
        removeImage,
        savedAt: new Date().toISOString(),
      });

      setDraftStatus(
        saved
          ? 'Draft saved automatically on this device'
          : 'Auto-save is unavailable in this browser'
      );
    }, 500);

    setDraftStatus('Saving draft…');
    return () => window.clearTimeout(timeout);
  }, [
    showForm,
    editingId,
    form,
    digitalDetails,
    affiliateDetails,
    customFields,
    selectedTagIds,
    imageUrlInputs,
    removedImageIds,
    removeImage,
  ]);

  const filteredProducts = useMemo(() => {
    const term = safeText(search).toLowerCase();

    return products.filter((product) => {
      const matchesStatus = statusFilter === 'all' || product.status === statusFilter;

      const searchableText = [
        product.name,
        product.slug,
        product.sku,
        product.short_description,
        product.product_type,
      ].map(safeText).join(' ').toLowerCase();

      return matchesStatus && (!term || searchableText.includes(term));
    });
  }, [products, search, statusFilter]);

  const stats = useMemo(() => ({
    total: products.length,
    active: products.filter((p) => p.status === 'active').length,
    drafts: products.filter((p) => p.status === 'draft').length,
    review: products.filter((p) => p.status === 'pending_review').length,
  }), [products]);

  function setField(name, value) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  function setDigitalField(name, value) {
    setDigitalDetails((current) => ({ ...current, [name]: value }));
  }

  function setAffiliateField(name, value) {
    setAffiliateDetails((current) => ({ ...current, [name]: value }));
  }

  function startNewProduct() {
    const draft = readProductDraft(null);

    setEditingId(null);
    setForm(draft?.form ? { ...EMPTY_FORM, ...draft.form } : { ...EMPTY_FORM });
    setDigitalDetails(draft?.digitalDetails || { ...EMPTY_DIGITAL_DETAILS });
    setAffiliateDetails(draft?.affiliateDetails || { ...EMPTY_AFFILIATE_DETAILS });
    setCustomFields(Array.isArray(draft?.customFields) ? draft.customFields : []);
    setSelectedTagIds(Array.isArray(draft?.selectedTagIds) ? draft.selectedTagIds : []);
    setImageFile(null);
    setImagePreview('');
    setExistingImage(null);
    setExistingImages([]);
    setRemovedImageIds([]);
    setImageUrlInputs(
      Array.isArray(draft?.imageUrlInputs) && draft.imageUrlInputs.length
        ? draft.imageUrlInputs
        : ['']
    );
    setRemoveImage(Boolean(draft?.removeImage));
    setDraftStatus(draft ? 'Restored your previous unsaved draft' : 'Auto-save is on');
    setMessage('');
    setError('');
    setShowForm(true);
  }

  async function editProduct(product) {
    setError('');
    setMessage('');

    if (!product?.id) {
      setError('Unable to edit this product because its details are missing.');
      return;
    }

    const draft = readProductDraft(product.id);

    const productForm = {
      ...EMPTY_FORM,
      ...product,
      name: product.name ?? '',
      slug: product.slug ?? '',
      sku: product.sku ?? '',
      category_id: product.category_id ?? '',
      short_description: product.short_description ?? '',
      description: product.description ?? '',
      price: String(product.price ?? ''),
      compare_at_price: product.compare_at_price == null ? '' : String(product.compare_at_price),
      stock_quantity: String(product.stock_quantity ?? 0),
      track_inventory: product.track_inventory ?? true,
      status: product.status ?? 'draft',
      featured: product.featured ?? false,
      meta_title: product.meta_title ?? '',
      meta_description: product.meta_description ?? '',
      image_alt: '',
      product_type: product.product_type || 'physical',
    };

    setEditingId(product.id);
    setSelectedTagIds(Array.isArray(draft?.selectedTagIds) ? draft.selectedTagIds : []);
    setForm(draft?.form ? { ...productForm, ...draft.form } : productForm);
    setDigitalDetails(draft?.digitalDetails || { ...EMPTY_DIGITAL_DETAILS });
    setAffiliateDetails(draft?.affiliateDetails || { ...EMPTY_AFFILIATE_DETAILS });
    setCustomFields(Array.isArray(draft?.customFields) ? draft.customFields : []);
    setImageFile(null);
    setImagePreview('');
    setExistingImage(null);
    setExistingImages([]);
    setRemovedImageIds(Array.isArray(draft?.removedImageIds) ? draft.removedImageIds : []);
    setImageUrlInputs(
      Array.isArray(draft?.imageUrlInputs) && draft.imageUrlInputs.length
        ? draft.imageUrlInputs
        : ['']
    );
    setRemoveImage(Boolean(draft?.removeImage));
    setDraftStatus(draft ? 'Restored your previous unsaved changes' : 'Auto-save is on');
    setShowForm(true);

    try {
      if (!supabase) throw new Error('Supabase is not configured.');

      const [
        { data: productTagRows, error: tagLoadError },
        { data: imageRows, error: imageError },
        { data: metadataRow, error: metadataError },
        { data: affiliateRow, error: affiliateError },
      ] = await Promise.all([
        supabase.from('store_product_tags').select('tag_id').eq('product_id', product.id),
        supabase.from('store_product_images').select('*').eq('product_id', product.id).order('is_primary', { ascending: false }).order('sort_order', { ascending: true }),
        supabase.from('store_product_digital_metadata').select('details, custom_fields').eq('product_id', product.id).maybeSingle(),
        supabase.from('store_product_affiliate_details').select('*').eq('product_id', product.id).maybeSingle(),
      ]);

      if (tagLoadError) throw tagLoadError;
      if (imageError) throw imageError;
      if (metadataError) throw metadataError;
      if (affiliateError) throw affiliateError;

      if (!draft?.affiliateDetails) {
        setAffiliateDetails(affiliateRow
          ? { ...EMPTY_AFFILIATE_DETAILS, ...affiliateRow, commission_value: affiliateRow.commission_value == null ? '' : String(affiliateRow.commission_value), is_affiliate: true }
          : { ...EMPTY_AFFILIATE_DETAILS }
        );
      }

      if (!Array.isArray(draft?.selectedTagIds)) {
        setSelectedTagIds((productTagRows || []).map((row) => row.tag_id));
      }

      if (!draft?.digitalDetails) {
        setDigitalDetails(metadataRow?.details || { ...EMPTY_DIGITAL_DETAILS });
      }

      if (!Array.isArray(draft?.customFields)) {
        setCustomFields(Array.isArray(metadataRow?.custom_fields) ? metadataRow.custom_fields : []);
      }

      const loadedImages = imageRows || [];
      setExistingImages(loadedImages);

      const primaryImage =
        loadedImages.find((item) => item.is_primary) ||
        loadedImages[0] ||
        null;

      setExistingImage(primaryImage);
      setImagePreview(primaryImage ? imageUrl(primaryImage) : '');

      const externalImages = loadedImages.filter((item) => item.external_url);

      if (!Array.isArray(draft?.imageUrlInputs)) {
        setImageUrlInputs(
          externalImages.length
            ? externalImages.map((item) => item.external_url)
            : ['']
        );
      }

      if (!draft?.form) {
        setForm((current) => ({
          ...current,
          image_alt: primaryImage?.alt_text ?? '',
        }));
      }
    } catch (err) {
      console.error('Error loading product details:', err);
      setError(
        `Product details loaded, but some related information could not be loaded: ${
          err?.message || 'Unknown error'
        }`
      );
    }
  }

  function closeForm({ preserveDraft = true } = {}) {
    if (preserveDraft && showForm) {
      writeProductDraft(editingId, {
        form,
        digitalDetails,
        affiliateDetails,
        customFields,
        selectedTagIds,
        imageUrlInputs,
        removedImageIds,
        removeImage,
        savedAt: new Date().toISOString(),
      });
    }

    setShowForm(false);
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setDigitalDetails({ ...EMPTY_DIGITAL_DETAILS });
    setAffiliateDetails({ ...EMPTY_AFFILIATE_DETAILS });
    setCustomFields([]);
    setImageFile(null);
    setImagePreview('');
    setExistingImage(null);
    setExistingImages([]);
    setRemovedImageIds([]);
    setImageUrlInputs(['']);
    setRemoveImage(false);
    setSelectedTagIds([]);
    setError('');
  }

  function handleImageChange(file) {
    setError('');
    setImageFile(null);

    if (!file) {
      setImagePreview(removeImage ? '' : imageUrl(existingImage));
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

    if (!allowed.includes(file.type)) {
      setError('Choose a JPG, PNG, WebP, or AVIF image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Product images must be 5 MB or smaller.');
      return;
    }

    setImageFile(file);
    setRemoveImage(false);
    setImagePreview(URL.createObjectURL(file));
  }

  async function ensurePlatformSeller() {
    if (!supabase) throw new Error('Supabase is not configured.');

    const platformSlug = 'valuedam-online-store';

    const { data: existing, error: lookupError } = await supabase
      .from('store_sellers')
      .select('id')
      .eq('seller_type', 'platform')
      .eq('slug', platformSlug)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (existing?.id) return existing.id;

    const { data, error: insertError } = await supabase
      .from('store_sellers')
      .insert({
        seller_type: 'platform',
        user_id: null,
        business_name: 'Valuedam Online Store',
        slug: platformSlug,
        description: 'Official products sold by Valuedam.',
        status: 'approved',
      })
      .select('id')
      .single();

    if (insertError) throw insertError;
    return data.id;
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError('');
    setMessage('');

    try {
      if (!supabase) throw new Error('Supabase is not configured.');

      const name = safeText(form.name);
      const slug = slugify(form.slug || name);
      const priceText = safeText(form.price);
      const stockText = safeText(form.stock_quantity);
      const compareText = safeText(form.compare_at_price);
      const productType = safeText(form.product_type) || 'physical';

      const externalUrls = [
        ...new Set(imageUrlInputs.map(safeText).filter(Boolean)),
      ];

      const price = Number(priceText);
      const stock = Number(stockText);

      if (!PRODUCT_TYPES.some((type) => type.value === productType)) {
        throw new Error('Choose a valid product type.');
      }

      if (!name) throw new Error('Enter the product name.');
      if (!slug) throw new Error('Enter a valid product name or slug.');

      if (priceText === '' || !Number.isFinite(price) || price < 0) {
        throw new Error('Enter a valid product price.');
      }

      if (stockText === '' || !Number.isInteger(stock) || stock < 0) {
        throw new Error('Stock quantity must be a whole number of 0 or more.');
      }

      if (
        compareText !== '' &&
        (!Number.isFinite(Number(compareText)) || Number(compareText) < 0)
      ) {
        throw new Error('Enter a valid comparison price.');
      }

      if (compareText !== '' && Number(compareText) < price) {
        throw new Error('The comparison price should not be lower than the selling price.');
      }

      /*
       * A disabled type cannot be selected for a new product or switched to.
       * Existing products can still be edited without changing their type.
       * The database trigger remains the final authority.
       */
      if (!enabledTypeMap[productType]) {
        const existingProduct = products.find((item) => item.id === editingId);
        const unchangedExistingType =
          existingProduct && existingProduct.product_type === productType;

        if (!unchangedExistingType) {
          throw new Error('This product type is currently disabled by the administrator.');
        }

        if (
          form.status === 'active' &&
          existingProduct.status !== 'active'
        ) {
          throw new Error('This product type is disabled. It cannot be published until an administrator enables it.');
        }
      }

      if (affiliateDetails.is_affiliate) {
        const partnerName = safeText(affiliateDetails.partner_name);
        const affiliateUrl = safeText(affiliateDetails.affiliate_url);
        if (!partnerName) throw new Error('Enter the affiliate partner or store name.');
        if (!affiliateUrl) throw new Error('Enter the affiliate destination URL.');
        let parsedAffiliateUrl;
        try {
          parsedAffiliateUrl = new URL(affiliateUrl);
        } catch {
          throw new Error('Enter a valid affiliate destination URL.');
        }
        if (parsedAffiliateUrl.protocol !== 'https:') {
          throw new Error('Affiliate destination links must use HTTPS.');
        }
        if (affiliateDetails.commission_type) {
          if (safeText(affiliateDetails.commission_value) === '') {
            throw new Error('Enter the affiliate commission value or choose Not specified.');
          }
          const commissionValue = Number(affiliateDetails.commission_value);
          if (!Number.isFinite(commissionValue) || commissionValue < 0) {
            throw new Error('Enter a valid non-negative affiliate commission value.');
          }
          if (affiliateDetails.commission_type === 'percent' && commissionValue > 100) {
            throw new Error('Percentage commission cannot exceed 100%.');
          }
        }
      }

      for (const externalUrl of externalUrls) {
        let parsed;

        try {
          parsed = new URL(externalUrl);
        } catch {
          throw new Error(`Invalid image link: ${externalUrl}`);
        }

        if (!['https:', 'http:'].includes(parsed.protocol)) {
          throw new Error('Every image link must use HTTPS or HTTP.');
        }
      }

      const userResult = await supabase.auth.getUser();
      if (userResult.error) throw userResult.error;

      const userId = userResult.data?.user?.id;
      if (!userId) throw new Error('Please sign in to the admin dashboard again.');

      const sellerId = await ensurePlatformSeller();
      const now = new Date().toISOString();

      const payload = {
        seller_id: sellerId,
        category_id: safeText(form.category_id) || null,
        name,
        slug,
        sku: safeText(form.sku) || null,
        product_type: productType,
        short_description: safeText(form.short_description) || null,
        description: sanitizeProductDescription(form.description) || null,
        price,
        compare_at_price: compareText === '' ? null : Number(compareText),
        stock_quantity: stock,
        track_inventory: Boolean(form.track_inventory),
        status: safeText(form.status) || 'draft',
        featured: Boolean(form.featured),
        meta_title: safeText(form.meta_title) || null,
        meta_description: safeText(form.meta_description) || null,
        updated_by: userId,
        updated_at: now,
        published_at: form.status === 'active' ? now : null,
      };

      let productId = editingId;

      if (editingId) {
        const { error: updateError } = await supabase
          .from('store_products')
          .update(payload)
          .eq('id', editingId);

        if (updateError) throw updateError;
      } else {
        const { data, error: insertError } = await supabase
          .from('store_products')
          .insert({
            ...payload,
            created_by: userId,
          })
          .select('id')
          .single();

        if (insertError) throw insertError;
        productId = data.id;
      }

      // Affiliate details live in a separate table so the existing product schema
      // and normal checkout records remain unchanged.
      if (affiliateDetails.is_affiliate) {
        const affiliatePayload = {
          product_id: productId,
          partner_name: safeText(affiliateDetails.partner_name),
          affiliate_url: safeText(affiliateDetails.affiliate_url),
          button_text: safeText(affiliateDetails.button_text) || 'View Offer',
          commission_type: safeText(affiliateDetails.commission_type) || null,
          commission_value: affiliateDetails.commission_type
            ? Number(affiliateDetails.commission_value)
            : null,
          updated_at: now,
        };
        const { error: affiliateSaveError } = await supabase
          .from('store_product_affiliate_details')
          .upsert(affiliatePayload, { onConflict: 'product_id' });
        if (affiliateSaveError) throw affiliateSaveError;
      } else {
        const { error: affiliateDeleteError } = await supabase
          .from('store_product_affiliate_details')
          .delete()
          .eq('product_id', productId);
        if (affiliateDeleteError) throw affiliateDeleteError;
      }

      /*
       * Save the public listing metadata separately from the product record.
       * Physical products must not have a digital metadata row.
       */
      if (productType === 'physical') {
        const { error: metadataDeleteError } = await supabase
          .from('store_product_digital_metadata')
          .delete()
          .eq('product_id', productId);

        if (metadataDeleteError) throw metadataDeleteError;
      } else {
        const safeCustomFields = customFields
          .map((field) => ({
            id: safeText(field.id) || makeCustomField().id,
            label: safeText(field.label),
            value: safeText(field.value),
          }))
          .filter((field) => field.label && field.value);

        const { error: metadataError } = await supabase
          .from('store_product_digital_metadata')
          .upsert({
            product_id: productId,
            details: digitalDetails || {},
            custom_fields: safeCustomFields,
            updated_at: now,
          }, { onConflict: 'product_id' });

        if (metadataError) throw metadataError;
      }

      const { error: clearTagsError } = await supabase
        .from('store_product_tags')
        .delete()
        .eq('product_id', productId);

      if (clearTagsError) throw clearTagsError;

      if (selectedTagIds.length) {
        const tagRows = [...new Set(selectedTagIds)].map((tagId) => ({
          product_id: productId,
          tag_id: tagId,
        }));

        const { error: assignTagsError } = await supabase
          .from('store_product_tags')
          .insert(tagRows);

        if (assignTagsError) throw assignTagsError;
      }

      // Remove only gallery images the administrator explicitly removed.
      if (removedImageIds.length) {
        const removedRows = existingImages.filter((item) =>
          removedImageIds.includes(item.id)
        );

        const storagePaths = removedRows
          .map((item) => item.storage_path)
          .filter(Boolean);

        const { error: removeRowsError } = await supabase
          .from('store_product_images')
          .delete()
          .in('id', removedImageIds);

        if (removeRowsError) throw removeRowsError;

        if (storagePaths.length) {
          const { error: removeFilesError } = await supabase.storage
            .from(BUCKET)
            .remove(storagePaths);

          if (removeFilesError) {
            console.warn('Some removed image files could not be deleted:', removeFilesError);
          }
        }
      }

      const existingExternal = existingImages.filter(
        (item) => item.external_url && !removedImageIds.includes(item.id)
      );

      const urlsToKeep = new Set(externalUrls);

      const externalRowsToRemove = existingExternal.filter(
        (item) => !urlsToKeep.has(item.external_url)
      );

      if (externalRowsToRemove.length) {
        const { error: removeLinksError } = await supabase
          .from('store_product_images')
          .delete()
          .in('id', externalRowsToRemove.map((item) => item.id));

        if (removeLinksError) throw removeLinksError;
      }

      const existingUrls = new Set(
        existingExternal
          .filter((item) => urlsToKeep.has(item.external_url))
          .map((item) => item.external_url)
      );

      const urlsToInsert = externalUrls.filter((url) => !existingUrls.has(url));

      const remainingImages = existingImages.filter(
        (item) =>
          !removedImageIds.includes(item.id) &&
          !(item.external_url && !urlsToKeep.has(item.external_url))
      );

      const hasRemainingPrimary = remainingImages.some((item) => item.is_primary);

      // Upload a new main image if one was selected.
      if (imageFile) {
        const safeName = imageFile.name.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
        const storagePath = `${sellerId}/${productId}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(storagePath, imageFile, {
            cacheControl: '3600',
            upsert: false,
            contentType: imageFile.type,
          });

        if (uploadError) throw uploadError;

        const { error: clearPrimaryError } = await supabase
          .from('store_product_images')
          .update({ is_primary: false })
          .eq('product_id', productId);

        if (clearPrimaryError) throw clearPrimaryError;

        const { error: imageInsertError } = await supabase
          .from('store_product_images')
          .insert({
            product_id: productId,
            storage_path: storagePath,
            external_url: null,
            alt_text: safeText(form.image_alt) || name,
            sort_order: 0,
            is_primary: true,
          });

        if (imageInsertError) throw imageInsertError;
      }

      // Save additional image URLs independently of the file upload.
      if (urlsToInsert.length) {
        const rows = urlsToInsert.map((url, index) => ({
          product_id: productId,
          storage_path: null,
          external_url: url,
          alt_text: safeText(form.image_alt) || name,
          sort_order: remainingImages.length + index + (imageFile ? 1 : 0),
          is_primary:
            !imageFile &&
            !hasRemainingPrimary &&
            remainingImages.length === 0 &&
            index === 0,
        }));

        const { error: imageInsertError } = await supabase
          .from('store_product_images')
          .insert(rows);

        if (imageInsertError) throw imageInsertError;
      }

      if (!imageFile && !hasRemainingPrimary && remainingImages.length) {
        const firstRemaining = remainingImages[0];

        const { error: promoteError } = await supabase
          .from('store_product_images')
          .update({ is_primary: true })
          .eq('id', firstRemaining.id);

        if (promoteError) throw promoteError;
      }

      const retainedIds = remainingImages.map((item) => item.id);

      if (retainedIds.length) {
        const { error: altError } = await supabase
          .from('store_product_images')
          .update({ alt_text: safeText(form.image_alt) || name })
          .in('id', retainedIds);

        if (altError) throw altError;
      }

      setMessage(editingId ? 'Product updated successfully.' : 'Product created successfully.');

      try {
        window.localStorage.removeItem(productDraftKey(editingId));
      } catch (draftError) {
        console.warn('Unable to clear the saved product draft:', draftError);
      }

      closeForm({ preserveDraft: false });
      await loadData();
    } catch (err) {
      console.error('Store product save error:', err);
      setError(err?.message || 'Unable to save the product.');
    } finally {
      setSaving(false);
    }
  }

  async function createCategory(event) {
    event.preventDefault();
    const name = safeText(categoryName);

    if (!name) {
      setError('Enter a category name.');
      return;
    }

    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setCreatingCategory(true);
    setError('');
    setMessage('');

    try {
      const baseSlug = slugify(name);
      if (!baseSlug) throw new Error('Enter a valid category name.');

      const { data: existing, error: lookupError } = await supabase
        .from('store_categories')
        .select('id')
        .eq('slug', baseSlug)
        .maybeSingle();

      if (lookupError) throw lookupError;

      const slug = existing
        ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
        : baseSlug;

      const { data, error: insertError } = await supabase
        .from('store_categories')
        .insert({
          name,
          slug,
          is_active: true,
          sort_order: categories.length,
        })
        .select('*')
        .single();

      if (insertError) throw insertError;

      setCategories((current) => [...current, data]);
      setForm((current) => ({ ...current, category_id: data.id }));
      setCategoryName('');
      setShowCategoryForm(false);
      setMessage('Category created and selected.');
    } catch (err) {
      setError(err?.message || 'Unable to create category.');
    } finally {
      setCreatingCategory(false);
    }
  }

  async function createTag(event) {
    event.preventDefault();
    const name = safeText(tagName);

    if (!name) {
      setError('Enter a tag name.');
      return;
    }

    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setCreatingTag(true);
    setError('');
    setMessage('');

    try {
      const slug = slugify(name);
      if (!slug) throw new Error('Enter a valid tag name.');

      const { data: existing, error: lookupError } = await supabase
        .from('store_tags')
        .select('id, name, slug')
        .eq('slug', slug)
        .maybeSingle();

      if (lookupError) throw lookupError;

      if (existing) {
        setSelectedTagIds((current) =>
          current.includes(existing.id) ? current : [...current, existing.id]
        );

        setTagName('');
        setShowTagForm(false);
        setMessage(`The tag "${existing.name}" already exists and has been selected.`);
        return;
      }

      const { data, error: insertError } = await supabase
        .from('store_tags')
        .insert({ name, slug, is_active: true })
        .select('*')
        .single();

      if (insertError) throw insertError;

      setTags((current) =>
        [...current, data].sort((a, b) => a.name.localeCompare(b.name))
      );

      setSelectedTagIds((current) => [...current, data.id]);
      setTagName('');
      setShowTagForm(false);
      setMessage('Tag created and selected. Save the product to keep its assignment.');
    } catch (err) {
      setError(err?.message || 'Unable to create tag.');
    } finally {
      setCreatingTag(false);
    }
  }

  async function deleteProduct(product) {
    const confirmed = window.confirm(
      `Delete "${safeText(product?.name) || 'this product'}" permanently? This cannot be undone.`
    );

    if (!confirmed) return;
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setError('');
    setMessage('');

    try {
      const { error: deleteError } = await supabase
        .from('store_products')
        .delete()
        .eq('id', product.id);

      if (deleteError) throw deleteError;

      setProducts((current) => current.filter((item) => item.id !== product.id));
      setMessage('Product deleted.');
    } catch (err) {
      setError(err?.message || 'Unable to delete the product.');
    }
  }

  function renderDigitalField(field) {
    const value = digitalDetails[field.key] ?? '';
    const id = `sp-digital-${field.key}`;

    return (
      <div className="sp-field" key={field.key}>
        <label htmlFor={id}>{field.label}</label>

        {field.type === 'textarea' ? (
          <textarea
            id={id}
            className="sp-textarea"
            rows={3}
            value={value}
            placeholder={field.placeholder || ''}
            onChange={(e) => setDigitalField(field.key, e.target.value)}
          />
        ) : (
          <input
            id={id}
            className="sp-input"
            type={field.type || 'text'}
            min={field.type === 'number' ? '0' : undefined}
            step={field.type === 'number' ? 'any' : undefined}
            value={value}
            placeholder={field.placeholder || ''}
            onChange={(e) => setDigitalField(field.key, e.target.value)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="sp-admin">
      <style>{`
        .sp-admin{max-width:1500px;margin:0 auto;padding:24px;color:#172033}
        .sp-head{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:24px}
        .sp-eyebrow{font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#9a6b00;margin-bottom:7px}
        .sp-head h1{font-size:clamp(25px,3vw,34px);margin:0 0 7px;letter-spacing:-.035em}
        .sp-head p{margin:0;color:#667085;line-height:1.5}
        .sp-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid #d9dee8;background:white;color:#273247;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;min-height:42px}
        .sp-btn:disabled{opacity:.6;cursor:not-allowed}
        .sp-btn-primary{background:#f5b82e;border-color:#f5b82e;color:#191919}
        .sp-btn-danger{color:#b42318}
        .sp-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:22px}
        .sp-stat{border:1px solid #e5e8ef;border-radius:14px;padding:17px;background:#fff}
        .sp-stat span{display:block;color:#667085;font-size:13px;margin-bottom:8px}
        .sp-stat strong{font-size:27px;letter-spacing:-.03em}
        .sp-toolbar{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px}
        .sp-search{position:relative;flex:1;min-width:210px}
        .sp-search svg{position:absolute;left:12px;top:13px;color:#7b8495}
        .sp-input,.sp-select,.sp-textarea{width:100%;box-sizing:border-box;border:1px solid #d9dee8;background:#fff;border-radius:10px;padding:11px 12px;color:#172033;font:inherit;outline:none}
        .sp-search .sp-input{padding-left:39px}
        .sp-input:focus,.sp-select:focus,.sp-textarea:focus{border-color:#d5a014;box-shadow:0 0 0 3px #f5b82e30}
        .sp-select{min-width:150px}
        .sp-table-wrap{overflow:auto;border:1px solid #e5e8ef;border-radius:14px;background:#fff}
        .sp-table{width:100%;border-collapse:collapse;min-width:850px}
        .sp-table th,.sp-table td{text-align:left;padding:14px 16px;border-bottom:1px solid #eef0f4;vertical-align:middle}
        .sp-table th{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#667085;background:#fafbfc}
        .sp-table tr:last-child td{border-bottom:0}
        .sp-product-name{font-weight:800;color:#172033}
        .sp-subtext{font-size:12px;color:#7b8495;margin-top:4px}
        .sp-type{display:inline-flex;border-radius:7px;padding:4px 7px;background:#f1f4f8;color:#475467;font-size:11px;font-weight:800}
        .sp-status{display:inline-flex;border-radius:999px;padding:5px 9px;font-size:11px;font-weight:800;text-transform:capitalize;white-space:nowrap;background:#eef2f6;color:#475467}
        .sp-status-active{background:#e7f8ee;color:#167647}
        .sp-status-draft{background:#f2f4f7;color:#475467}
        .sp-status-pending_review{background:#fff3d6;color:#946200}
        .sp-status-rejected{background:#feeceb;color:#b42318}
        .sp-status-archived{background:#e8edf5;color:#475467}
        .sp-row-actions{display:flex;gap:6px}
        .sp-icon-btn{border:1px solid #e0e4eb;background:#fff;border-radius:8px;padding:8px;cursor:pointer;color:#344054;display:inline-flex}
        .sp-notice{padding:12px 14px;border-radius:10px;margin:12px 0 18px;line-height:1.5;overflow-wrap:anywhere}
        .sp-error{background:#fff0ef;color:#a52820;border:1px solid #ffd3cf}
        .sp-success{background:#eaf8ef;color:#176b3b;border:1px solid #c8efd5}
        .sp-empty{text-align:center;padding:48px 20px;color:#667085}
        .sp-empty svg{margin:0 auto 12px;color:#9aa3b2}
        .sp-empty h3{color:#273247;margin:0 0 6px}
        .sp-overlay{position:fixed;inset:0;background:#11182785;z-index:1000;display:flex;justify-content:center;align-items:center;padding:22px;overflow:hidden}
        .sp-modal{width:min(960px,100%);max-height:calc(100vh - 44px);max-height:calc(100dvh - 44px);background:#fff;border-radius:18px;box-shadow:0 24px 80px #0003;overflow:hidden;margin:auto;display:flex;flex-direction:column}
        .sp-modal-head{padding:20px 24px;border-bottom:1px solid #e8ebf0;display:flex;justify-content:space-between;align-items:center;gap:14px;flex:0 0 auto}
        .sp-modal-head h2{margin:0;font-size:22px}
        .sp-modal-head p{margin:5px 0 0;color:#667085;font-size:13px}
        .sp-modal-head .sp-draft-status{color:#8a650c;font-size:12px;font-weight:700}
        .sp-modal form{display:flex;flex:1 1 auto;flex-direction:column;min-height:0;overflow:hidden}
        .sp-modal-body{padding:24px;flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
        .sp-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
        .sp-field{display:flex;flex-direction:column;gap:7px;min-width:0}
        .sp-field label{font-size:13px;font-weight:800;color:#344054}
        .sp-field small{font-size:12px;color:#667085;line-height:1.45}
        .sp-span-2{grid-column:1/-1}
        .sp-textarea{min-height:100px;resize:vertical}
        .sp-checks{display:flex;gap:20px;flex-wrap:wrap;padding:10px 0}
        .sp-check{display:flex;align-items:center;gap:8px;font-size:14px;color:#344054}
        .sp-image-box{border:1px dashed #cbd2dd;background:#fafbfc;border-radius:13px;padding:15px;display:grid;grid-template-columns:140px minmax(0,1fr);gap:16px;align-items:center}
        .sp-image-preview{width:140px;height:140px;border-radius:10px;object-fit:contain;background:#fff;border:1px solid #e5e8ef}
        .sp-image-empty{width:140px;height:140px;display:grid;place-items:center;border-radius:10px;background:#f0f2f5;color:#98a2b3}
        .sp-file-label{display:inline-flex;align-items:center;gap:8px;border:1px solid #d9dee8;background:white;padding:9px 12px;border-radius:9px;cursor:pointer;font-weight:700;font-size:13px}
        .sp-modal-foot{padding:16px 24px;border-top:1px solid #e8ebf0;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;flex:0 0 auto;background:#fff}
        .sp-loading{display:flex;align-items:center;justify-content:center;gap:10px;padding:45px;color:#667085}
        .sp-spin{animation:sp-spin 1s linear infinite}
        .sp-section{grid-column:1/-1;border:1px solid #e5e8ef;border-radius:12px;padding:16px;background:#fbfcfe}
        .sp-section h3{font-size:15px;margin:0 0 5px;color:#172033}
        .sp-section p{font-size:12px;color:#667085;margin:0 0 14px;line-height:1.5}
        .sp-custom-row{display:grid;grid-template-columns:1fr 1.5fr auto;gap:8px;align-items:start;margin-bottom:9px}
        .sp-disabled-note{padding:10px 12px;background:#fff7e5;border:1px solid #f4dfa9;border-radius:9px;color:#805b00;font-size:12px;line-height:1.5}
        @keyframes sp-spin{to{transform:rotate(360deg)}}
        @media(max-width:700px){.sp-admin{padding:16px}.sp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.sp-form-grid{grid-template-columns:1fr}.sp-span-2,.sp-section{grid-column:auto}.sp-modal-body{padding:17px}.sp-modal-head,.sp-modal-foot{padding:16px}.sp-overlay{padding:10px}.sp-image-box{grid-template-columns:1fr}.sp-image-preview,.sp-image-empty{width:100%;height:190px}.sp-custom-row{grid-template-columns:1fr}.sp-custom-row button{justify-self:start}}
        @media(prefers-reduced-motion:reduce){.sp-spin{animation:none}}
      `}</style>

      <header className="sp-head">
        <div>
          <div className="sp-eyebrow">Valuedam Online Store</div>
          <h1>Products</h1>
          <p>Create, update, and publish physical and digital products for your online store.</p>
        </div>

        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
          <button className="sp-btn" onClick={loadData} disabled={loading} type="button">
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="sp-btn sp-btn-primary" onClick={startNewProduct} type="button">
            <Plus size={17} /> Add product
          </button>
        </div>
      </header>

      <section className="sp-stats">
        <div className="sp-stat"><span>Total products</span><strong>{stats.total}</strong></div>
        <div className="sp-stat"><span>Published</span><strong>{stats.active}</strong></div>
        <div className="sp-stat"><span>Drafts</span><strong>{stats.drafts}</strong></div>
        <div className="sp-stat"><span>Pending review</span><strong>{stats.review}</strong></div>
      </section>

      {error && (
        <div className="sp-notice sp-error">
          <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: 7 }} />
          {error}
        </div>
      )}

      {message && (
        <div className="sp-notice sp-success">
          <CheckCircle2 size={16} style={{ verticalAlign: 'middle', marginRight: 7 }} />
          {message}
        </div>
      )}

      <div className="sp-toolbar">
        <div className="sp-search">
          <Search size={17} />
          <input
            className="sp-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU, type, or slug…"
            aria-label="Search products"
          />
        </div>

        <select className="sp-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter products by status">
          <option value="all">All statuses</option>
          <option value="active">Published</option>
          <option value="draft">Draft</option>
          <option value="pending_review">Pending review</option>
          <option value="rejected">Rejected</option>
          <option value="archived">Archived</option>
        </select>

        <button className="sp-btn" type="button" onClick={() => { setShowCategoryForm((value) => !value); setError(''); }}>
          <Plus size={16} /> Category
        </button>

        <button className="sp-btn" type="button" onClick={() => { setShowTagForm((value) => !value); setError(''); }}>
          <Plus size={16} /> Tag
        </button>
      </div>

      {showTagForm && (
        <form onSubmit={createTag} style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 18 }}>
          <input className="sp-input" style={{ flex: '1 1 220px' }} value={tagName} onChange={(e) => setTagName(e.target.value)} placeholder="New tag name (e.g. Wireless)" required />
          <button className="sp-btn sp-btn-primary" type="submit" disabled={creatingTag}>
            {creatingTag ? <LoaderCircle className="sp-spin" size={16} /> : <Plus size={16} />}
            Create tag
          </button>
          <button className="sp-btn" type="button" onClick={() => setShowTagForm(false)}>Cancel</button>
        </form>
      )}

      {showCategoryForm && (
        <form onSubmit={createCategory} style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 18 }}>
          <input className="sp-input" style={{ flex: '1 1 220px' }} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="New category name" required />
          <button className="sp-btn sp-btn-primary" type="submit" disabled={creatingCategory}>
            {creatingCategory ? <LoaderCircle className="sp-spin" size={16} /> : <Plus size={16} />}
            Create category
          </button>
          <button className="sp-btn" type="button" onClick={() => setShowCategoryForm(false)}>Cancel</button>
        </form>
      )}

      {loading ? (
        <div className="sp-loading"><LoaderCircle className="sp-spin" size={22} /> Loading products…</div>
      ) : filteredProducts.length === 0 ? (
        <div className="sp-table-wrap">
          <div className="sp-empty">
            <ShoppingBag size={34} />
            <h3>{products.length ? 'No matching products' : 'Your store is ready for its first product'}</h3>
            <p>{products.length ? 'Try a different search or status filter.' : 'Add a product here and publish it to make it visible in the public store.'}</p>
            {!products.length && (
              <button className="sp-btn sp-btn-primary" onClick={startNewProduct} type="button">
                <Plus size={16} /> Add your first product
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="sp-table-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Type</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id}>
                  <td>
                    <div className="sp-product-name">{safeText(product.name) || 'Unnamed product'}</div>
                    <div className="sp-subtext">{safeText(product.sku) || safeText(product.slug)}</div>
                  </td>
                  <td>
                    <span className="sp-type">
                      {PRODUCT_TYPES.find((type) => type.value === product.product_type)?.label || 'Physical product'}
                    </span>
                  </td>
                  <td>
                    <strong>{money(product.price)}</strong>
                    {product.compare_at_price != null && <div className="sp-subtext">Was {money(product.compare_at_price)}</div>}
                  </td>
                  <td>{product.track_inventory ? product.stock_quantity ?? 0 : 'Not tracked'}</td>
                  <td><StatusPill status={product.status} /></td>
                  <td>
                    <div className="sp-row-actions">
                      <button className="sp-icon-btn" title="Edit product" aria-label={`Edit ${safeText(product.name)}`} type="button" onClick={() => editProduct(product)}>
                        <Pencil size={16} />
                      </button>
                      <button className="sp-icon-btn sp-btn-danger" title="Delete product" aria-label={`Delete ${safeText(product.name)}`} type="button" onClick={() => deleteProduct(product)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <div className="sp-overlay" role="presentation">
          <section className="sp-modal" role="dialog" aria-modal="true" aria-labelledby="sp-form-title">
            <div className="sp-modal-head">
              <div>
                <h2 id="sp-form-title">{editingId ? 'Edit product' : 'Add product'}</h2>
                <p>Fields marked * are required.</p>
                <p className="sp-draft-status" aria-live="polite">{draftStatus}</p>
              </div>
              <button className="sp-icon-btn" onClick={closeForm} disabled={saving} aria-label="Close form" type="button">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveProduct}>
              <div className="sp-modal-body">
                {error && <div className="sp-notice sp-error">{error}</div>}

                <div className="sp-form-grid">
                  <div className="sp-field sp-span-2">
                    <label htmlFor="sp-product-type">Product type *</label>
                    <select
                      id="sp-product-type"
                      className="sp-select"
                      style={{ width: '100%' }}
                      value={form.product_type || 'physical'}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setField('product_type', nextType);
                        if (nextType === 'physical') {
                          setDigitalDetails({ ...EMPTY_DIGITAL_DETAILS });
                          setCustomFields([]);
                        }
                      }}
                    >
                      {PRODUCT_TYPES.map((type) => {
                        const disabled = !enabledTypeMap[type.value] &&
                          !(editingId && products.some((item) => item.id === editingId && item.product_type === type.value));

                        return (
                          <option key={type.value} value={type.value} disabled={disabled}>
                            {type.label}{disabled ? ' (disabled by admin)' : ''}
                          </option>
                        );
                      })}
                    </select>
                    <small>
                      {PRODUCT_TYPES.find((type) => type.value === form.product_type)?.description}
                    </small>
                    {!enabledTypeMap[form.product_type] && editingId && (
                      <div className="sp-disabled-note">
                        This product type is currently disabled. You can edit this existing product, but you cannot change it to this type on a new product or publish a previously unpublished product of this type until an administrator enables it.
                      </div>
                    )}
                  </div>

                  <div className="sp-section">
                    <h3>Product source</h3>
                    <p>Choose whether this product is sold directly by Valuedam or promoted as an affiliate offer from a partner store.</p>
                    <div className="sp-field">
                      <label htmlFor="sp-is-affiliate">Listing source *</label>
                      <select
                        id="sp-is-affiliate"
                        className="sp-select"
                        style={{ width: '100%' }}
                        value={affiliateDetails.is_affiliate ? 'affiliate' : 'valuedam'}
                        onChange={(e) => setAffiliateField('is_affiliate', e.target.value === 'affiliate')}
                      >
                        <option value="valuedam">Valuedam product — customer uses Valuedam checkout</option>
                        <option value="affiliate">Affiliate product — customer visits partner store</option>
                      </select>
                    </div>
                    {affiliateDetails.is_affiliate && (
                      <div className="sp-form-grid" style={{ marginTop: 14 }}>
                        <div className="sp-field">
                          <label htmlFor="sp-affiliate-partner">Partner store / company name *</label>
                          <input
                            id="sp-affiliate-partner"
                            className="sp-input"
                            value={affiliateDetails.partner_name || ''}
                            onChange={(e) => setAffiliateField('partner_name', e.target.value)}
                            maxLength={180}
                            required
                          />
                        </div>
                        <div className="sp-field">
                          <label htmlFor="sp-affiliate-button">Purchase button text</label>
                          <input
                            id="sp-affiliate-button"
                            className="sp-input"
                            value={affiliateDetails.button_text || ''}
                            onChange={(e) => setAffiliateField('button_text', e.target.value)}
                            placeholder="View Offer"
                            maxLength={60}
                          />
                        </div>
                        <div className="sp-field sp-span-2">
                          <label htmlFor="sp-affiliate-url">Affiliate destination URL *</label>
                          <input
                            id="sp-affiliate-url"
                            className="sp-input"
                            type="url"
                            value={affiliateDetails.affiliate_url || ''}
                            onChange={(e) => setAffiliateField('affiliate_url', e.target.value)}
                            placeholder="https://partner-store.com/product?ref=valuedam"
                            required
                          />
                          <small>Customers will be redirected to this partner URL. Valuedam will not collect payment for this affiliate order.</small>
                        </div>
                        <div className="sp-field">
                          <label htmlFor="sp-affiliate-commission-type">Commission type (optional)</label>
                          <select
                            id="sp-affiliate-commission-type"
                            className="sp-select"
                            style={{ width: '100%' }}
                            value={affiliateDetails.commission_type || ''}
                            onChange={(e) => setAffiliateField('commission_type', e.target.value)}
                          >
                            <option value="">Not specified</option>
                            <option value="percent">Percentage</option>
                            <option value="fixed">Fixed amount (NGN)</option>
                          </select>
                        </div>
                        <div className="sp-field">
                          <label htmlFor="sp-affiliate-commission-value">Commission value</label>
                          <input
                            id="sp-affiliate-commission-value"
                            className="sp-input"
                            type="number"
                            min="0"
                            step="0.01"
                            value={affiliateDetails.commission_value ?? ''}
                            onChange={(e) => setAffiliateField('commission_value', e.target.value)}
                            disabled={!affiliateDetails.commission_type}
                          />
                          <small>{affiliateDetails.commission_type === 'percent' ? 'Enter a percentage, e.g. 5 for 5%.' : affiliateDetails.commission_type === 'fixed' ? 'Enter the commission amount in NGN.' : 'Choose a commission type first.'}</small>
                        </div>
                      </div>
                    )}
                    {affiliateDetails.is_affiliate && (
                      <div className="sp-disabled-note" style={{ marginTop: 12 }}>
                        Affiliate products bypass Valuedam checkout. The partner store handles payment, delivery, returns and order fulfilment. The storefront must use the affiliate destination link for the purchase button.
                      </div>
                    )}
                  </div>

                  <div className="sp-field sp-span-2">
                    <label htmlFor="sp-name">Product name *</label>
                    <input
                      id="sp-name"
                      className="sp-input"
                      value={form.name ?? ''}
                      onChange={(e) => {
                        const name = e.target.value;
                        setForm((current) => ({
                          ...current,
                          name,
                          slug: editingId ? safeText(current.slug) : slugify(name),
                        }));
                      }}
                      required
                      maxLength={180}
                    />
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-slug">Product URL slug *</label>
                    <input id="sp-slug" className="sp-input" value={form.slug ?? ''} onChange={(e) => setField('slug', slugify(e.target.value))} required />
                    <small>Public URL: /store/product/{form.slug || 'product-name'}</small>
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-sku">SKU (optional)</label>
                    <input id="sp-sku" className="sp-input" value={form.sku ?? ''} onChange={(e) => setField('sku', e.target.value)} />
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-category">Category</label>
                    <select id="sp-category" className="sp-select" style={{ width: '100%' }} value={form.category_id ?? ''} onChange={(e) => setField('category_id', e.target.value)}>
                      <option value="">Uncategorized</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}{!category.is_active ? ' (inactive)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sp-field sp-span-2">
                    <label>Product tags</label>
                    {tags.length === 0 ? (
                      <small>No tags yet. Use the Tag button above to create one.</small>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 9, padding: 12, border: '1px solid #e5e8ef', borderRadius: 10, background: '#fafbfc' }}>
                        {tags.map((tag) => (
                          <label key={tag.id} className="sp-check" style={{ alignItems: 'flex-start' }}>
                            <input
                              type="checkbox"
                              checked={selectedTagIds.includes(tag.id)}
                              onChange={(e) => setSelectedTagIds((current) =>
                                e.target.checked
                                  ? [...new Set([...current, tag.id])]
                                  : current.filter((id) => id !== tag.id)
                              )}
                            />
                            <span>{tag.name}{!tag.is_active ? ' (inactive)' : ''}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    <small>Select any number of tags. Assignments are saved when you save the product.</small>
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-status">Publication status</label>
                    <select id="sp-status" className="sp-select" style={{ width: '100%' }} value={form.status ?? 'draft'} onChange={(e) => setField('status', e.target.value)}>
                      <option value="draft">Draft — hidden from shoppers</option>
                      <option value="active">Published — visible in store</option>
                      <option value="pending_review">Pending review</option>
                      <option value="rejected">Rejected</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-price">Selling price (NGN) *</label>
                    <input id="sp-price" className="sp-input" type="number" min="0" step="0.01" value={form.price ?? ''} onChange={(e) => setField('price', e.target.value)} required />
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-compare">Previous / comparison price (NGN)</label>
                    <input id="sp-compare" className="sp-input" type="number" min="0" step="0.01" value={form.compare_at_price ?? ''} onChange={(e) => setField('compare_at_price', e.target.value)} />
                  </div>

                  <div className="sp-field">
                    <label htmlFor="sp-stock">Stock quantity</label>
                    <input id="sp-stock" className="sp-input" type="number" min="0" step="1" value={form.stock_quantity ?? '0'} onChange={(e) => setField('stock_quantity', e.target.value)} />
                  </div>

                  <div className="sp-field">
                    <label>Inventory tracking</label>
                    <label className="sp-check">
                      <input type="checkbox" checked={Boolean(form.track_inventory)} onChange={(e) => setField('track_inventory', e.target.checked)} />
                      Track stock quantity
                    </label>
                  </div>

                  {form.product_type !== 'physical' && (
                    <>
                      <div className="sp-section">
                        <h3>Digital product information</h3>
                        <p>
                          Add the public information customers need to understand this listing. Actual files, private delivery links, licence keys and account credentials must be managed through a separate secure fulfilment system.
                        </p>

                        {form.product_type === 'digital_asset' && (
                          <div className="sp-field" style={{ marginBottom: 16 }}>
                            <label htmlFor="sp-asset-type">Digital asset type *</label>
                            <select
                              id="sp-asset-type"
                              className="sp-select"
                              style={{ width: '100%' }}
                              value={selectedAssetType}
                              onChange={(e) => setDigitalField('asset_type', e.target.value)}
                            >
                              {ASSET_TYPES.map((type) => (
                                <option key={type.value} value={type.value}>{type.label}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="sp-form-grid">
                          {currentDigitalFields.map(renderDigitalField)}
                        </div>
                      </div>

                      <div className="sp-section">
                        <h3>Additional seller-defined fields</h3>
                        <p>
                          Add extra public information that is specific to this listing. For example, niche, supported devices, included bonuses or special features.
                        </p>

                        {customFields.length === 0 && (
                          <small>No custom fields added yet.</small>
                        )}

                        {customFields.map((field, index) => (
                          <div className="sp-custom-row" key={field.id || index}>
                            <input
                              className="sp-input"
                              placeholder="Field name"
                              value={field.label || ''}
                              onChange={(e) => setCustomFields((current) =>
                                current.map((item, i) => i === index ? { ...item, label: e.target.value } : item)
                              )}
                            />
                            <input
                              className="sp-input"
                              placeholder="Field value"
                              value={field.value || ''}
                              onChange={(e) => setCustomFields((current) =>
                                current.map((item, i) => i === index ? { ...item, value: e.target.value } : item)
                              )}
                            />
                            <button
                              type="button"
                              className="sp-icon-btn sp-btn-danger"
                              title="Remove custom field"
                              aria-label="Remove custom field"
                              onClick={() => setCustomFields((current) => current.filter((_, i) => i !== index))}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))}

                        <button type="button" className="sp-btn" onClick={() => setCustomFields((current) => [...current, makeCustomField()])}>
                          <Plus size={15} /> Add custom field
                        </button>
                      </div>
                    </>
                  )}

                  <div className="sp-field sp-span-2">
                    <label htmlFor="sp-short">Short description</label>
                    <textarea id="sp-short" className="sp-textarea" style={{ minHeight: 75 }} maxLength={300} value={form.short_description ?? ''} onChange={(e) => setField('short_description', e.target.value)} />
                  </div>

                  <div className="sp-field sp-span-2">
                    <label>Full product description</label>
                    <ProductDescriptionEditor value={form.description ?? ''} onChange={(value) => setField('description', value)} disabled={saving} />
                  </div>

                  <div className="sp-field sp-span-2">
                    <label>Product images</label>
                    <small>
                      Upload a main image and add additional image links. Browser drafts preserve image links, but a newly selected upload must be selected again if you close the form or reload before saving.
                    </small>

                    {existingImages.filter((item) => !removedImageIds.includes(item.id)).length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))', gap: 10 }}>
                        {existingImages.filter((item) => !removedImageIds.includes(item.id)).map((item) => (
                          <div key={item.id} style={{ position: 'relative', border: '1px solid #e5e8ef', borderRadius: 10, padding: 7, background: '#fff' }}>
                            <img src={imageUrl(item)} alt={item.alt_text || 'Product image'} style={{ width: '100%', height: 105, objectFit: 'contain', borderRadius: 7 }} />
                            {item.is_primary && <span style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#946200', marginTop: 5 }}>Main image</span>}
                            <button
                              type="button"
                              className="sp-icon-btn sp-btn-danger"
                              title="Remove this image"
                              aria-label="Remove this image"
                              style={{ position: 'absolute', top: 9, right: 9, background: '#fff' }}
                              onClick={() => {
                                setRemovedImageIds((current) => [...new Set([...current, item.id])]);
                                if (item.external_url) {
                                  setImageUrlInputs((current) => current.filter((url) => url !== item.external_url));
                                }
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {imagePreview && imageFile && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, border: '1px solid #e5e8ef', borderRadius: 10, padding: 10 }}>
                        <img src={imagePreview} alt="New product image preview" style={{ width: 105, height: 105, objectFit: 'contain', borderRadius: 8, background: '#fff' }} />
                        <div style={{ flex: 1 }}>
                          <strong>New upload</strong>
                          <div className="sp-subtext">This image will become the main image.</div>
                        </div>
                        <button type="button" className="sp-icon-btn sp-btn-danger" title="Cancel new upload" onClick={() => { setImageFile(null); setImagePreview(''); }}>
                          <X size={15} />
                        </button>
                      </div>
                    )}

                    <div className="sp-image-box">
                      <div className="sp-image-empty"><ImagePlus size={28} /></div>
                      <div>
                        <label className="sp-file-label">
                          <UploadCloud size={16} /> Upload main image
                          <input hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => { handleImageChange(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>

                        <p className="sp-subtext">JPG, PNG, WebP or AVIF · Maximum 5 MB.</p>

                        <div className="sp-field" style={{ marginTop: 12 }}>
                          <label>Additional image links</label>
                          {imageUrlInputs.map((url, index) => (
                            <div key={index} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <input
                                className="sp-input"
                                type="url"
                                placeholder="https://example.com/product-image.jpg"
                                value={url}
                                onChange={(e) => setImageUrlInputs((current) => current.map((item, i) => i === index ? e.target.value : item))}
                              />
                              <button
                                type="button"
                                className="sp-icon-btn sp-btn-danger"
                                title="Remove link"
                                aria-label="Remove image link"
                                onClick={() => setImageUrlInputs((current) => current.length === 1 ? [''] : current.filter((_, i) => i !== index))}
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ))}
                          <button type="button" className="sp-btn" style={{ alignSelf: 'flex-start' }} onClick={() => setImageUrlInputs((current) => [...current, ''])}>
                            <Plus size={15} /> Add another image link
                          </button>
                          <small>Paste a direct image URL. Leave unused fields blank.</small>
                        </div>

                        <div className="sp-field" style={{ marginTop: 10 }}>
                          <label htmlFor="sp-image-alt">Image alt text</label>
                          <input id="sp-image-alt" className="sp-input" value={form.image_alt ?? ''} onChange={(e) => setField('image_alt', e.target.value)} placeholder="Describe the product images" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="sp-field sp-span-2">
                    <label htmlFor="sp-meta-title">SEO title (optional)</label>
                    <input id="sp-meta-title" className="sp-input" maxLength={180} value={form.meta_title ?? ''} onChange={(e) => setField('meta_title', e.target.value)} />
                  </div>

                  <div className="sp-field sp-span-2">
                    <label htmlFor="sp-meta-description">SEO description (optional)</label>
                    <textarea id="sp-meta-description" className="sp-textarea" rows={3} maxLength={320} value={form.meta_description ?? ''} onChange={(e) => setField('meta_description', e.target.value)} />
                  </div>

                  <div className="sp-field sp-span-2">
                    <div className="sp-checks">
                      <label className="sp-check">
                        <input type="checkbox" checked={Boolean(form.featured)} onChange={(e) => setField('featured', e.target.checked)} />
                        Feature this product
                      </label>
                    </div>
                    <small>Featured products may receive prominent placement when supported by the storefront.</small>
                  </div>
                </div>
              </div>

              <div className="sp-modal-foot">
                <button className="sp-btn" type="button" onClick={closeForm} disabled={saving}>Cancel</button>
                <button className="sp-btn sp-btn-primary" type="submit" disabled={saving}>
                  {saving ? (
                    <><LoaderCircle className="sp-spin" size={16} /> Saving…</>
                  ) : (
                    <><CheckCircle2 size={16} /> {editingId ? 'Save changes' : 'Create product'}</>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
