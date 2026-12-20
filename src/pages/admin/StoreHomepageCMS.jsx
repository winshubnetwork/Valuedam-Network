
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ImagePlus,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

const TABS = [
  { id: 'banners', label: 'Promotional banners' },
  { id: 'sections', label: 'Homepage sections' },
  { id: 'homepage_categories', label: 'Homepage categories' },
  { id: 'footer', label: 'Footer content' },
  { id: 'seo', label: 'Store SEO' },
];

const EMPTY_BANNER = {
  title: '',
  eyebrow: '',
  heading: '',
  description: '',
  desktop_image_url: '',
  mobile_image_url: '',
  alt_text: '',
  button_text: '',
  button_url: '',
  starts_at: '',
  ends_at: '',
  sort_order: 0,
  is_active: true,
  status: 'draft',
};

const SECTION_PLACEMENTS = [
  { value: 'after_hero', label: 'After hero banner' },
  { value: 'after_benefits', label: 'After benefits' },
  { value: 'after_categories', label: 'After categories' },
  { value: 'after_promo', label: 'After promotional banner' },
  { value: 'after_featured', label: 'After featured products' },
  { value: 'after_deals', label: 'After deals' },
  { value: 'after_new_arrivals', label: 'After new arrivals' },
  { value: 'before_all_products', label: 'Before all products' },
];

const DEFAULT_SECTION_PLACEMENT = 'after_categories';

const EMPTY_SECTION = {
  section_key: '',
  section_type: 'custom',
  title: '',
  subtitle: '',
  placement: DEFAULT_SECTION_PLACEMENT,
  content: '{\n  \n}',
  is_enabled: true,
  sort_order: 0,
};

const DEFAULT_DOCUMENTS = {
  homepage_categories: {
    items: [
      { title: 'Physical Products', category_name: 'Physical Products', description: 'Everyday shopping', image_url: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=800&q=85', alt_text: 'Physical products', link_url: '', enabled: true },
      { title: 'Digital Products', category_name: 'Digital Products', description: 'Downloads and resources', image_url: 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=800&q=85', alt_text: 'Digital products', link_url: '', enabled: true },
      { title: 'Domains & Websites', category_name: 'Domains & Websites', description: 'Online assets', image_url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=85', alt_text: 'Domains and websites', link_url: '', enabled: true },
      { title: 'Digital Tools', category_name: 'Digital Tools', description: 'Software and tools', image_url: 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=85', alt_text: 'Digital tools', link_url: '', enabled: true },
      { title: 'Businesses for Sale', category_name: 'Businesses for Sale', description: 'Business opportunities', image_url: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=800&q=85', alt_text: 'Businesses for sale', link_url: '', enabled: true },
    ],
  },
  footer: {
    footer_title: 'Valuedam Online Store',
    tagline: 'Your One-Stop Shop for Physical and Digital Products',
    copyright_text: 'All rights reserved.',
    columns: [
      {
        title: 'Customer service',
        links: [
          { label: 'Contact us', url: '/contact' },
          { label: 'Help centre', url: '/help' },
        ],
      },
      {
        title: 'Information',
        links: [
          { label: 'About us', url: '/about' },
          { label: 'Privacy policy', url: '/privacy' },
          { label: 'Terms and conditions', url: '/terms' },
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
  },
  seo: {
    title: 'Valuedam Online Store',
    description: 'Shop physical and digital products on Valuedam Online Store.',
    canonical_url: '',
    keywords: '',
    og_image_url: '',
    robots: 'index,follow',
  },
};

function safeText(value) {
  return String(value ?? '').trim();
}

function slugify(value) {
  return safeText(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toIsoDateTime(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Enter a valid banner schedule date and time.');
  }
  return date.toISOString();
}

function parseJson(value, label) {
  try {
    return JSON.parse(value || '{}');
  } catch {
    throw new Error(`${label} must contain valid JSON. Check the brackets, commas and quotation marks.`);
  }
}

function formatDate(value) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : date.toLocaleString();
}

function Status({ value }) {
  const status = safeText(value).toLowerCase();

  return (
    <span className={`scms-status scms-status-${status}`}>
      {status || 'unknown'}
    </span>
  );
}

export default function StoreHomepageCMS() {
  const [activeTab, setActiveTab] = useState('banners');
  const [banners, setBanners] = useState([]);
  const [sections, setSections] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [adminUserId, setAdminUserId] = useState('');

  const [bannerForm, setBannerForm] = useState({ ...EMPTY_BANNER });
  const [editingBannerId, setEditingBannerId] = useState(null);
  const [showBannerForm, setShowBannerForm] = useState(false);

  const [sectionForm, setSectionForm] = useState({ ...EMPTY_SECTION });
  const [editingSectionId, setEditingSectionId] = useState(null);
  const [showSectionForm, setShowSectionForm] = useState(false);
  const [draggingSectionId, setDraggingSectionId] = useState(null);
  const [reorderingSections, setReorderingSections] = useState(false);

  const [documentForm, setDocumentForm] = useState({
    document_type: 'footer',
    title: 'Store footer',
    payload: JSON.stringify(DEFAULT_DOCUMENTS.footer, null, 2),
  });
  const [editingDocumentId, setEditingDocumentId] = useState(null);
  const [showDocumentForm, setShowDocumentForm] = useState(false);

  const publishedBanners = useMemo(
    () => banners.filter((item) => item.status === 'published'),
    [banners]
  );

  const draftBanners = useMemo(
    () => banners.filter((item) => item.status === 'draft'),
    [banners]
  );

  const loadData = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [
        userResult,
        bannerResult,
        sectionResult,
        documentResult,
      ] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from('store_homepage_banners')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false }),
        supabase
          .from('store_homepage_sections')
          .select('*')
          .order('sort_order', { ascending: true })
          .order('updated_at', { ascending: false }),
        supabase
          .from('store_cms_documents')
          .select('*')
          .order('updated_at', { ascending: false }),
      ]);

      if (userResult.error) throw userResult.error;
      if (bannerResult.error) throw bannerResult.error;
      if (sectionResult.error) throw sectionResult.error;
      if (documentResult.error) throw documentResult.error;

      const userId = userResult.data?.user?.id;
      if (!userId) throw new Error('Your admin session has expired. Please sign in again.');

      setAdminUserId(userId);
      setBanners(bannerResult.data || []);
      setSections(sectionResult.data || []);
      setDocuments(documentResult.data || []);
    } catch (err) {
      console.error('Store CMS load error:', err);
      setError(err?.message || 'Unable to load Store CMS content.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function clearNotices() {
    setError('');
    setMessage('');
  }

  function openNewBanner() {
    clearNotices();
    setEditingBannerId(null);
    setBannerForm({
      ...EMPTY_BANNER,
      sort_order: banners.length,
    });
    setShowBannerForm(true);
  }

  function editBanner(item) {
    clearNotices();
    setEditingBannerId(item.id);
    setBannerForm({
      ...EMPTY_BANNER,
      ...item,
      starts_at: toLocalDateTime(item.starts_at),
      ends_at: toLocalDateTime(item.ends_at),
    });
    setShowBannerForm(true);
  }

  function closeBannerForm() {
    setShowBannerForm(false);
    setEditingBannerId(null);
    setBannerForm({ ...EMPTY_BANNER });
  }

  async function saveBanner(event, publish = false) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    clearNotices();

    try {
      const title = safeText(bannerForm.title);
      const heading = safeText(bannerForm.heading);

      if (!title) throw new Error('Enter an internal banner title.');
      if (!heading) throw new Error('Enter the main banner heading.');

      const payload = {
        title,
        eyebrow: safeText(bannerForm.eyebrow) || null,
        heading,
        description: safeText(bannerForm.description) || null,
        desktop_image_url: safeText(bannerForm.desktop_image_url) || null,
        mobile_image_url: safeText(bannerForm.mobile_image_url) || null,
        alt_text: safeText(bannerForm.alt_text) || null,
        button_text: safeText(bannerForm.button_text) || null,
        button_url: safeText(bannerForm.button_url) || null,
        starts_at: toIsoDateTime(bannerForm.starts_at),
        ends_at: toIsoDateTime(bannerForm.ends_at),
        sort_order: Math.max(0, Number(bannerForm.sort_order) || 0),
        is_active: Boolean(bannerForm.is_active),
        status: publish ? 'published' : 'draft',
        updated_by: adminUserId,
        updated_at: new Date().toISOString(),
      };

      if (payload.starts_at && payload.ends_at) {
        if (new Date(payload.ends_at) <= new Date(payload.starts_at)) {
          throw new Error('The end date must be later than the start date.');
        }
      }

      if (editingBannerId) {
        const { error: updateError } = await supabase
          .from('store_homepage_banners')
          .update(payload)
          .eq('id', editingBannerId);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('store_homepage_banners')
          .insert({
            ...payload,
            created_by: adminUserId,
          });

        if (insertError) throw insertError;
      }

      setMessage(publish ? 'Banner published.' : 'Banner saved as a draft.');
      closeBannerForm();
      await loadData();
    } catch (err) {
      console.error('Store CMS banner save error:', err);
      setError(err?.message || 'Unable to save banner.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteBanner(item) {
    if (!window.confirm(`Delete the banner "${item.title}" permanently?`)) return;

    clearNotices();

    try {
      const { error: deleteError } = await supabase
        .from('store_homepage_banners')
        .delete()
        .eq('id', item.id);

      if (deleteError) throw deleteError;

      setBanners((current) => current.filter((banner) => banner.id !== item.id));
      setMessage('Banner deleted.');
    } catch (err) {
      setError(err?.message || 'Unable to delete banner.');
    }
  }

  async function changeBannerStatus(item, status) {
    clearNotices();

    try {
      const { error: updateError } = await supabase
        .from('store_homepage_banners')
        .update({
          status,
          is_active: status === 'published' ? item.is_active : false,
          updated_by: adminUserId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      if (updateError) throw updateError;

      setMessage(status === 'published' ? 'Banner published.' : 'Banner archived.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to update banner status.');
    }
  }

  function openNewSection() {
    clearNotices();
    setEditingSectionId(null);
    setSectionForm({
      ...EMPTY_SECTION,
      sort_order: sections.length,
    });
    setShowSectionForm(true);
  }

  async function editSection(item) {
    clearNotices();

    if (item.status === 'published') {
      const existingDraft = sections.find(
        (section) =>
          section.section_key === item.section_key &&
          section.status === 'draft'
      );

      if (existingDraft) {
        item = existingDraft;
      } else {
        try {
          const { data, error: insertError } = await supabase
            .from('store_homepage_sections')
            .insert({
              section_key: item.section_key,
              section_type: item.section_type,
              title: item.title,
              subtitle: item.subtitle,
              content: item.content || {},
              is_enabled: item.is_enabled,
              sort_order: item.sort_order,
              status: 'draft',
              created_by: adminUserId,
              updated_by: adminUserId,
            })
            .select('*')
            .single();

          if (insertError) throw insertError;
          item = data;
          await loadData();
        } catch (err) {
          setError(err?.message || 'Unable to create a draft from this section.');
          return;
        }
      }
    }

    setEditingSectionId(item.id);
    setSectionForm({
      section_key: item.section_key || '',
      section_type: item.section_type || 'custom',
      title: item.title || '',
      subtitle: item.subtitle || '',
      placement: SECTION_PLACEMENTS.some(
        (option) => option.value === item.content?.placement
      )
        ? item.content.placement
        : DEFAULT_SECTION_PLACEMENT,
      content: JSON.stringify(item.content || {}, null, 2),
      is_enabled: Boolean(item.is_enabled),
      sort_order: Number(item.sort_order) || 0,
    });
    setShowSectionForm(true);
  }

  function closeSectionForm() {
    setShowSectionForm(false);
    setEditingSectionId(null);
    setSectionForm({ ...EMPTY_SECTION });
  }

  async function saveSection(event) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    clearNotices();

    try {
      const sectionKey = slugify(sectionForm.section_key);
      const title = safeText(sectionForm.title);

      if (!sectionKey) throw new Error('Enter a valid section key.');
      if (!title) throw new Error('Enter a section title.');

      const parsedContent = parseJson(sectionForm.content, 'Section content');

      if (
        !parsedContent ||
        typeof parsedContent !== 'object' ||
        Array.isArray(parsedContent)
      ) {
        throw new Error('Section content must be a JSON object, not an array or a primitive value.');
      }

      const selectedPlacement = SECTION_PLACEMENTS.some(
        (option) => option.value === sectionForm.placement
      )
        ? sectionForm.placement
        : DEFAULT_SECTION_PLACEMENT;

      const content = {
        ...parsedContent,
        placement: selectedPlacement,
      };

      const payload = {
        section_key: sectionKey,
        section_type: safeText(sectionForm.section_type) || 'custom',
        title,
        subtitle: safeText(sectionForm.subtitle) || null,
        content,
        is_enabled: Boolean(sectionForm.is_enabled),
        sort_order: Math.max(0, Number(sectionForm.sort_order) || 0),
        status: 'draft',
        updated_by: adminUserId,
        updated_at: new Date().toISOString(),
      };

      if (editingSectionId) {
        const { error: updateError } = await supabase
          .from('store_homepage_sections')
          .update(payload)
          .eq('id', editingSectionId);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('store_homepage_sections')
          .insert({
            ...payload,
            created_by: adminUserId,
          });

        if (insertError) throw insertError;
      }

      setMessage('Section saved as a draft. Publish it when you are ready.');
      closeSectionForm();
      await loadData();
    } catch (err) {
      console.error('Store CMS section save error:', err);
      setError(err?.message || 'Unable to save section.');
    } finally {
      setSaving(false);
    }
  }

  async function publishVersion(table, draft, matchColumn, matchValue) {
    const { data: currentPublished, error: lookupError } = await supabase
      .from(table)
      .select('id')
      .eq(matchColumn, matchValue)
      .eq('status', 'published')
      .neq('id', draft.id);

    if (lookupError) throw lookupError;

    const previousIds = (currentPublished || []).map((item) => item.id);

    if (previousIds.length) {
      const { error: archiveError } = await supabase
        .from(table)
        .update({
          status: 'archived',
          updated_by: adminUserId,
          updated_at: new Date().toISOString(),
        })
        .in('id', previousIds);

      if (archiveError) throw archiveError;
    }

    const { error: publishError } = await supabase
      .from(table)
      .update({
        status: 'published',
        updated_by: adminUserId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', draft.id);

    if (publishError) {
      if (previousIds.length) {
        await supabase
          .from(table)
          .update({
            status: 'published',
            updated_by: adminUserId,
            updated_at: new Date().toISOString(),
          })
          .in('id', previousIds);
      }

      throw publishError;
    }
  }

  async function publishSection(item) {
    clearNotices();

    try {
      await publishVersion(
        'store_homepage_sections',
        item,
        'section_key',
        item.section_key
      );

      setMessage(`"${item.title}" is now published.`);
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to publish section.');
    }
  }

  async function archiveSection(item) {
    if (!window.confirm(`Archive the section "${item.title}"?`)) return;

    clearNotices();

    try {
      const { error: updateError } = await supabase
        .from('store_homepage_sections')
        .update({
          status: 'archived',
          updated_by: adminUserId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      if (updateError) throw updateError;

      setMessage('Section archived.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to archive section.');
    }
  }

  async function deleteSection(item) {
    if (!window.confirm(`Permanently delete "${item.title}"?`)) return;

    try {
      const { error: deleteError } = await supabase
        .from('store_homepage_sections')
        .delete()
        .eq('id', item.id);

      if (deleteError) throw deleteError;

      setMessage('Section deleted.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to delete section.');
    }
  }

  function openDocument(type) {
    clearNotices();

    const existingDraft = documents.find(
      (item) => item.document_type === type && item.status === 'draft'
    );

    if (existingDraft) {
      setEditingDocumentId(existingDraft.id);
      const draftPayload = existingDraft.payload || {};
      setDocumentForm({
        document_type: type,
        title: existingDraft.title || (type === 'footer' ? 'Store footer' : type === 'homepage_categories' ? 'Homepage categories' : 'Store SEO settings'),
        payload: JSON.stringify(draftPayload, null, 2),
      });
      setShowDocumentForm(true);
      return;
    }

    const published = documents.find(
      (item) => item.document_type === type && item.status === 'published'
    );

    const initialPayload = published?.payload || DEFAULT_DOCUMENTS[type];

    setEditingDocumentId(null);
    setDocumentForm({
      document_type: type,
      title: published?.title || (type === 'footer' ? 'Store footer' : type === 'homepage_categories' ? 'Homepage categories' : 'Store SEO settings'),
      payload: JSON.stringify(initialPayload || {}, null, 2),
    });
    setShowDocumentForm(true);
  }

  function updateDocumentPayload(field, value) {
    setDocumentForm((current) => {
      let currentPayload = {};
      try {
        currentPayload = JSON.parse(current.payload || '{}');
      } catch {
        currentPayload = {};
      }
      return {
        ...current,
        payload: JSON.stringify({ ...currentPayload, [field]: value }, null, 2),
      };
    });
  }

  function updateDocumentArrayItem(arrayField, index, field, value) {
    const items = Array.isArray(documentPayload[arrayField]) ? [...documentPayload[arrayField]] : [];
    items[index] = { ...(items[index] || {}), [field]: value };
    updateDocumentPayload(arrayField, items);
  }

  function addDocumentArrayItem(arrayField, item) {
    const items = Array.isArray(documentPayload[arrayField]) ? [...documentPayload[arrayField]] : [];
    updateDocumentPayload(arrayField, [...items, item]);
  }

  function removeDocumentArrayItem(arrayField, index) {
    const items = Array.isArray(documentPayload[arrayField]) ? [...documentPayload[arrayField]] : [];
    items.splice(index, 1);
    updateDocumentPayload(arrayField, items);
  }

  function moveDocumentArrayItem(arrayField, index, direction) {
    const items = Array.isArray(documentPayload[arrayField]) ? [...documentPayload[arrayField]] : [];
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    updateDocumentPayload(arrayField, items);
  }

  async function uploadCategoryImage(index, file) {
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      setError('Choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Category images must be 5 MB or smaller.');
      return;
    }

    setSaving(true);
    clearNotices();
    try {
      const extension = (file.name.split('.').pop() || 'webp').toLowerCase().replace(/[^a-z0-9]/g, '') || 'webp';
      const storagePath = `homepage-categories/${Date.now()}-${slugify(file.name.replace(/\.[^.]+$/, '')) || 'category'}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('store-product-images')
        .upload(storagePath, file, { cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('store-product-images').getPublicUrl(storagePath);
      if (!data?.publicUrl) throw new Error('The image uploaded, but its public URL could not be created.');
      updateDocumentArrayItem('items', index, 'image_url', data.publicUrl);
      setMessage('Category image uploaded. Save the draft to keep this change.');
    } catch (err) {
      console.error('Homepage category image upload failed:', err);
      setError(err?.message || 'Unable to upload category image.');
    } finally {
      setSaving(false);
    }
  }

  async function saveDocument(event) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    clearNotices();

    try {
      const title = safeText(documentForm.title);
      if (!title) throw new Error('Enter a document title.');

      let payload = parseJson(documentForm.payload, 'Document content');
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('Document content must be a JSON object.');
      }
      if (documentForm.document_type === 'homepage_categories') {
        if (!Array.isArray(payload.items)) throw new Error('Homepage categories must be an items array.');
        payload.items = payload.items.map((item) => ({
          title: safeText(item.title),
          category_name: safeText(item.category_name || item.title),
          description: safeText(item.description),
          image_url: safeText(item.image_url),
          alt_text: safeText(item.alt_text || item.title),
          link_url: safeText(item.link_url),
          enabled: item.enabled !== false,
        })).filter((item) => item.title);
      }

      const record = {
        document_type: documentForm.document_type,
        title,
        payload,
        status: 'draft',
        updated_by: adminUserId,
        updated_at: new Date().toISOString(),
      };

      if (editingDocumentId) {
        const { error: updateError } = await supabase
          .from('store_cms_documents')
          .update(record)
          .eq('id', editingDocumentId);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('store_cms_documents')
          .insert({
            ...record,
            created_by: adminUserId,
          });

        if (insertError) throw insertError;
      }

      setMessage('Document saved as a draft.');
      setShowDocumentForm(false);
      setEditingDocumentId(null);
      await loadData();
    } catch (err) {
      console.error('Store CMS document save error:', err);
      setError(err?.message || 'Unable to save document.');
    } finally {
      setSaving(false);
    }
  }

  async function publishDocument(item) {
    clearNotices();

    try {
      await publishVersion(
        'store_cms_documents',
        item,
        'document_type',
        item.document_type
      );

      setMessage(`${item.title} has been published.`);
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to publish document.');
    }
  }

  async function archiveDocument(item) {
    if (!window.confirm(`Archive "${item.title}"?`)) return;

    try {
      const { error: updateError } = await supabase
        .from('store_cms_documents')
        .update({
          status: 'archived',
          updated_by: adminUserId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id);

      if (updateError) throw updateError;

      setMessage('Document archived.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to archive document.');
    }
  }

  async function deleteDocument(item) {
    if (!window.confirm(`Permanently delete "${item.title}"?`)) return;

    try {
      const { error: deleteError } = await supabase
        .from('store_cms_documents')
        .delete()
        .eq('id', item.id);

      if (deleteError) throw deleteError;

      setMessage('Document deleted.');
      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to delete document.');
    }
  }

  function getSectionPlacement(section) {
    return SECTION_PLACEMENTS.some(
      (option) => option.value === section.content?.placement
    )
      ? section.content.placement
      : DEFAULT_SECTION_PLACEMENT;
  }

  function handleSectionDragStart(event, item) {
    setDraggingSectionId(item.id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.id);
  }

  function handleSectionDragOver(event, item) {
    if (!draggingSectionId || draggingSectionId === item.id) return;
    const dragged = sections.find((section) => section.id === draggingSectionId);
    if (
      !dragged ||
      dragged.status !== item.status ||
      getSectionPlacement(dragged) !== getSectionPlacement(item)
    ) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  async function handleSectionDrop(event, targetItem) {
    event.preventDefault();
    const draggedId = draggingSectionId || event.dataTransfer.getData('text/plain');
    setDraggingSectionId(null);

    if (!draggedId || draggedId === targetItem.id || reorderingSections) return;

    const draggedItem = sections.find((section) => section.id === draggedId);
    if (
      !draggedItem ||
      draggedItem.status !== targetItem.status ||
      getSectionPlacement(draggedItem) !== getSectionPlacement(targetItem)
    ) {
      return;
    }

    const ordered = sections
      .filter(
        (section) =>
          section.status === targetItem.status &&
          getSectionPlacement(section) === getSectionPlacement(targetItem)
      )
      .sort((a, b) => {
        const orderDifference = (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
        if (orderDifference !== 0) return orderDifference;
        return String(a.updated_at || a.created_at || '').localeCompare(
          String(b.updated_at || b.created_at || '')
        );
      });

    const fromIndex = ordered.findIndex((section) => section.id === draggedId);
    const toIndex = ordered.findIndex((section) => section.id === targetItem.id);
    if (fromIndex < 0 || toIndex < 0) return;

    const [moved] = ordered.splice(fromIndex, 1);
    ordered.splice(toIndex, 0, moved);

    setReorderingSections(true);
    clearNotices();

    try {
      const updates = await Promise.all(
        ordered.map((section, index) =>
          supabase
            .from('store_homepage_sections')
            .update({
              sort_order: (index + 1) * 10,
              updated_by: adminUserId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', section.id)
        )
      );

      const failedUpdate = updates.find((result) => result.error);
      if (failedUpdate?.error) throw failedUpdate.error;

      setMessage('Homepage section order updated.');
      await loadData();
    } catch (err) {
      console.error('Store CMS drag reorder error:', err);
      setError(err?.message || 'Unable to save the new section order. Please refresh and try again.');
      await loadData();
    } finally {
      setReorderingSections(false);
    }
  }

  async function moveSection(item, direction) {
    const itemPlacement = SECTION_PLACEMENTS.some(
      (option) => option.value === item.content?.placement
    )
      ? item.content.placement
      : DEFAULT_SECTION_PLACEMENT;

    const current = [...sections]
      .filter((section) => {
        const sectionPlacement = SECTION_PLACEMENTS.some(
          (option) => option.value === section.content?.placement
        )
          ? section.content.placement
          : DEFAULT_SECTION_PLACEMENT;

        return (
          section.status === item.status &&
          sectionPlacement === itemPlacement
        );
      })
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

    const index = current.findIndex((section) => section.id === item.id);
    const targetIndex = index + direction;

    if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return;

    const target = current[targetIndex];

    try {
      const firstUpdate = await supabase
        .from('store_homepage_sections')
        .update({ sort_order: target.sort_order, updated_by: adminUserId })
        .eq('id', item.id);

      if (firstUpdate.error) throw firstUpdate.error;

      const secondUpdate = await supabase
        .from('store_homepage_sections')
        .update({ sort_order: item.sort_order, updated_by: adminUserId })
        .eq('id', target.id);

      if (secondUpdate.error) throw secondUpdate.error;

      await loadData();
    } catch (err) {
      setError(err?.message || 'Unable to reorder sections.');
    }
  }

  const currentDocuments = documents.filter(
    (item) => item.document_type === activeTab
  );

  let documentPayload = {};
  try {
    documentPayload = JSON.parse(documentForm.payload || '{}');
    if (!documentPayload || typeof documentPayload !== 'object' || Array.isArray(documentPayload)) {
      documentPayload = {};
    }
  } catch {
    documentPayload = {};
  }

  return (
    <div className="scms-page">
      <style>{`
        .scms-page{max-width:1450px;margin:0 auto;padding:24px;color:#172033}
        .scms-header{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:22px}
        .scms-eyebrow{font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#9a6b00;margin-bottom:7px}
        .scms-header h1{font-size:clamp(25px,3vw,34px);margin:0 0 7px;letter-spacing:-.035em}
        .scms-header p{margin:0;color:#667085;line-height:1.5}
        .scms-actions{display:flex;gap:9px;flex-wrap:wrap}
        .scms-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid #d9dee8;background:#fff;color:#273247;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;min-height:41px}
        .scms-btn:disabled{opacity:.55;cursor:not-allowed}
        .scms-primary{background:#f5b82e;border-color:#f5b82e;color:#191919}
        .scms-danger{color:#b42318}
        .scms-notice{padding:12px 14px;border-radius:10px;margin:12px 0 18px;line-height:1.5;overflow-wrap:anywhere}
        .scms-error{background:#fff0ef;color:#a52820;border:1px solid #ffd3cf}
        .scms-success{background:#eaf8ef;color:#176b3b;border:1px solid #c8efd5}
        .scms-tabs{display:flex;gap:7px;flex-wrap:wrap;border-bottom:1px solid #e5e8ef;margin-bottom:20px}
        .scms-tab{border:0;border-bottom:3px solid transparent;background:transparent;padding:12px 14px;font:inherit;font-size:13px;font-weight:800;color:#667085;cursor:pointer}
        .scms-tab-active{border-bottom-color:#f5b82e;color:#172033}
        .scms-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:20px}
        .scms-stat{border:1px solid #e5e8ef;border-radius:13px;padding:15px;background:#fff}
        .scms-stat span{display:block;color:#667085;font-size:12px;margin-bottom:7px}
        .scms-stat strong{font-size:25px}
        .scms-list{display:grid;gap:12px}
        .scms-card{border:1px solid #e5e8ef;border-radius:14px;background:#fff;padding:16px;display:flex;gap:15px;align-items:flex-start;min-width:0}
        .scms-section-card{transition:border-color .15s ease,background .15s ease,opacity .15s ease}
        .scms-section-card[draggable="true"]{cursor:grab}
        .scms-section-card:active{cursor:grabbing}
        .scms-section-card.scms-dragging{opacity:.48;border-style:dashed;border-color:#d5a014;background:#fffaf0}
        .scms-section-card.scms-drop-target{border-color:#d5a014;background:#fffdf6}
        .scms-drag-hint{display:flex;align-items:center;gap:7px;color:#667085;font-size:12px;margin:0 0 12px;line-height:1.5}
        .scms-card-body{flex:1;min-width:0}
        .scms-card h3{margin:0 0 6px;font-size:16px;overflow-wrap:anywhere}
        .scms-card p{margin:0 0 8px;color:#667085;font-size:13px;line-height:1.5;overflow-wrap:anywhere}
        .scms-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:#667085}
        .scms-status{display:inline-flex;border-radius:999px;padding:5px 9px;font-size:11px;font-weight:800;text-transform:capitalize;background:#f2f4f7;color:#475467}
        .scms-status-published{background:#e7f8ee;color:#167647}
        .scms-status-draft{background:#fff3d6;color:#946200}
        .scms-status-archived{background:#e8edf5;color:#475467}
        .scms-card-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
        .scms-icon{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border:1px solid #e0e4eb;background:#fff;border-radius:8px;cursor:pointer;color:#344054}
        .scms-empty{border:1px dashed #cbd2dd;border-radius:14px;text-align:center;padding:42px 18px;color:#667085;background:#fff}
        .scms-empty h3{margin:8px 0;color:#273247}
        .scms-empty p{margin:0 0 14px}
        
        /* Modal overlay and main modal */
        .scms-overlay{
          position:fixed;
          inset:0;
          background:#11182785;
          z-index:1100;
          display:flex;
          justify-content:center;
          align-items:center;
          padding:16px;
          overflow:auto;
        }

        .scms-modal{
          width:min(850px,100%);
          height:auto;
          max-height:calc(100vh - 32px);
          max-height:calc(100dvh - 32px);
          background:#fff;
          border-radius:16px;
          box-shadow:0 24px 80px #0003;
          display:flex;
          flex-direction:column;
          overflow:hidden;
          min-height:0;
          flex-shrink:0;
        }

        /* Modal header remains visible */
        .scms-modal-head{
          padding:18px 22px;
          border-bottom:1px solid #e8ebf0;
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:12px;
          flex-shrink:0;
        }

        .scms-modal-head h2{margin:0;font-size:21px}
        .scms-modal-head p{margin:5px 0 0;color:#667085;font-size:13px}

        /* Form must be a constrained flex column */
        .scms-modal form{
          display:flex;
          flex-direction:column;
          flex:1 1 auto;
          min-height:0;
          overflow:hidden;
        }

        /* This is the actual scrollable area */
        .scms-modal-body{
          padding:22px;
          flex:1 1 auto;
          min-height:0;
          overflow-y:auto;
          overflow-x:hidden;
          overscroll-behavior:contain;
          -webkit-overflow-scrolling:touch;
          scrollbar-width:thin;
          scrollbar-color:#b8c0cc #f1f3f6;
        }

        .scms-modal-body::-webkit-scrollbar{
          width:9px;
        }

        .scms-modal-body::-webkit-scrollbar-track{
          background:#f1f3f6;
          border-radius:10px;
        }

        .scms-modal-body::-webkit-scrollbar-thumb{
          background:#b8c0cc;
          border-radius:10px;
        }

        .scms-modal-body::-webkit-scrollbar-thumb:hover{
          background:#8b95a5;
        }

        /* Footer buttons stay visible */
        .scms-modal-foot{
          padding:15px 22px;
          border-top:1px solid #e8ebf0;
          display:flex;
          justify-content:flex-end;
          gap:9px;
          flex-wrap:wrap;
          flex-shrink:0;
          background:#fff;
        }

        .scms-inline-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
        .scms-nested-card{border:1px solid #e4e7ec;border-radius:12px;padding:14px;margin:12px 0;background:#fafbfc;display:grid;gap:10px}
        .scms-link-editor{display:grid;grid-template-columns:1fr 1.5fr auto;gap:8px;align-items:center}
        .scms-text-danger{border:0;background:transparent;color:#b42318;font-weight:700;cursor:pointer;padding:8px}
        .scms-category-preview{display:block;max-width:240px;max-height:130px;object-fit:cover;border-radius:9px;margin-top:8px;border:1px solid #e4e7ec}
        .scms-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}
        .scms-field{display:flex;flex-direction:column;gap:7px;min-width:0}
        .scms-field label{font-size:13px;font-weight:800;color:#344054}
        .scms-field small{font-size:12px;color:#667085;line-height:1.45}
        .scms-span{grid-column:1/-1}
        .scms-input,.scms-select,.scms-textarea{width:100%;box-sizing:border-box;border:1px solid #d9dee8;background:#fff;border-radius:9px;padding:11px 12px;color:#172033;font:inherit;outline:none}
        .scms-input:focus,.scms-select:focus,.scms-textarea:focus{border-color:#d5a014;box-shadow:0 0 0 3px #f5b82e30}
        .scms-textarea{min-height:110px;resize:vertical;font-family:inherit}
        .scms-json{min-height:300px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.5}
        .scms-check{display:flex;align-items:center;gap:9px;color:#344054;font-size:13px;font-weight:700}
        .scms-preview{width:125px;min-width:125px;height:90px;object-fit:cover;border-radius:9px;background:#f2f4f7}
        .scms-loading{display:flex;justify-content:center;align-items:center;gap:10px;padding:45px;color:#667085}
        .scms-spin{animation:scms-spin 1s linear infinite}
        @keyframes scms-spin{to{transform:rotate(360deg)}}

        @media(max-width:700px){
          .scms-page{padding:15px}
          .scms-stats{grid-template-columns:1fr 1fr}
          .scms-grid{grid-template-columns:1fr}
          .scms-span{grid-column:auto}
          .scms-card{flex-direction:column}
          .scms-card-actions{justify-content:flex-start}
          .scms-preview{width:100%;height:150px}
          .scms-modal{
            width:100%;
            max-height:calc(100vh - 16px);
            max-height:calc(100dvh - 16px);
            border-radius:13px;
          }
          .scms-modal-body{padding:16px}
          .scms-modal-head,.scms-modal-foot{padding:15px}
          .scms-overlay{padding:8px;align-items:center}
          .scms-modal-foot{justify-content:stretch}
          .scms-modal-foot .scms-btn{flex:1 1 auto}
        }

        @media(max-width:380px){
          .scms-modal-head h2{font-size:18px}
          .scms-modal-head p{font-size:12px}
          .scms-modal-foot{gap:6px}
          .scms-modal-foot .scms-btn{padding:9px 10px;font-size:12px}
        }

        @media(prefers-reduced-motion:reduce){
          .scms-spin{animation:none}
        }
      `}</style>

      <header className="scms-header">
        <div>
          <div className="scms-eyebrow">Valuedam Online Store</div>
          <h1>Store Homepage CMS</h1>
          <p>Manage banners, category images and links, homepage sections, footer links and search-engine settings.</p>
        </div>
        <div className="scms-actions">
          <button className="scms-btn" type="button" onClick={loadData} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
          {activeTab === 'banners' && (
            <button className="scms-btn scms-primary" type="button" onClick={openNewBanner}>
              <Plus size={16} /> Add banner
            </button>
          )}
          {activeTab === 'sections' && (
            <button className="scms-btn scms-primary" type="button" onClick={openNewSection}>
              <Plus size={16} /> Add section
            </button>
          )}
          {(activeTab === 'footer' || activeTab === 'seo') && (
            <button className="scms-btn scms-primary" type="button" onClick={() => openDocument(activeTab)}>
              <Pencil size={16} /> Edit {activeTab}
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="scms-notice scms-error">
          <AlertCircle size={16} style={{ verticalAlign: 'middle', marginRight: 7 }} />
          {error}
        </div>
      )}

      {message && (
        <div className="scms-notice scms-success">
          <CheckCircle2 size={16} style={{ verticalAlign: 'middle', marginRight: 7 }} />
          {message}
        </div>
      )}

      <nav className="scms-tabs" aria-label="Store content management">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`scms-tab ${activeTab === tab.id ? 'scms-tab-active' : ''}`}
            onClick={() => {
              setActiveTab(tab.id);
              clearNotices();
            }}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="scms-loading">
          <LoaderCircle className="scms-spin" size={22} /> Loading Store CMS…
        </div>
      ) : (
        <>
          {activeTab === 'banners' && (
            <>
              <div className="scms-stats">
                <div className="scms-stat"><span>Total banners</span><strong>{banners.length}</strong></div>
                <div className="scms-stat"><span>Published banners</span><strong>{publishedBanners.length}</strong></div>
                <div className="scms-stat"><span>Draft banners</span><strong>{draftBanners.length}</strong></div>
              </div>

              {banners.length === 0 ? (
                <div className="scms-empty">
                  <ImagePlus size={32} />
                  <h3>No promotional banners yet</h3>
                  <p>Create your first banner. You can save it as a draft before publishing.</p>
                  <button className="scms-btn scms-primary" type="button" onClick={openNewBanner}>
                    <Plus size={16} /> Create banner
                  </button>
                </div>
              ) : (
                <div className="scms-list">
                  {banners.map((item) => (
                    <article className="scms-card" key={item.id}>
                      {item.desktop_image_url ? (
                        <img className="scms-preview" src={item.desktop_image_url} alt={item.alt_text || item.title} />
                      ) : (
                        <div className="scms-preview" style={{ display: 'grid', placeItems: 'center' }}>
                          <ImagePlus size={25} />
                        </div>
                      )}
                      <div className="scms-card-body">
                        <h3>{item.heading || item.title}</h3>
                        <p>{item.description || item.eyebrow || 'No banner description provided.'}</p>
                        <div className="scms-meta">
                          <Status value={item.status} />
                          <span>Order: {item.sort_order ?? 0}</span>
                          <span>{item.is_active ? 'Enabled' : 'Disabled'}</span>
                          <span>Starts: {formatDate(item.starts_at)}</span>
                          {item.ends_at && <span>Ends: {formatDate(item.ends_at)}</span>}
                        </div>
                      </div>
                      <div className="scms-card-actions">
                        <button className="scms-icon" type="button" title="Edit banner" aria-label="Edit banner" onClick={() => editBanner(item)}>
                          <Pencil size={16} />
                        </button>
                        {item.status !== 'published' && (
                          <button className="scms-icon" type="button" title="Publish banner" aria-label="Publish banner" onClick={() => changeBannerStatus(item, 'published')}>
                            <Send size={16} />
                          </button>
                        )}
                        {item.status === 'published' && (
                          <button className="scms-icon" type="button" title="Archive banner" aria-label="Archive banner" onClick={() => changeBannerStatus(item, 'archived')}>
                            <FileText size={16} />
                          </button>
                        )}
                        <button className="scms-icon scms-danger" type="button" title="Delete banner" aria-label="Delete banner" onClick={() => deleteBanner(item)}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'sections' && (
            sections.length === 0 ? (
              <div className="scms-empty">
                <FileText size={32} />
                <h3>No homepage sections configured</h3>
                <p>Add a section to define a homepage content block and its display data.</p>
                <button className="scms-btn scms-primary" type="button" onClick={openNewSection}>
                  <Plus size={16} /> Add section
                </button>
              </div>
            ) : (
              <>
                <p className="scms-drag-hint">
                  <span aria-hidden="true">⠿</span>
                  Drag a section onto another section to change its order. Reordering is limited to sections with the same placement and status.
                  {reorderingSections ? ' Saving new order…' : ''}
                </p>
                <div className="scms-list">
                {sections.map((item) => (
                  <article
                    className={`scms-card scms-section-card${draggingSectionId === item.id ? ' scms-dragging' : ''}`}
                    key={item.id}
                    draggable={!reorderingSections}
                    onDragStart={(event) => handleSectionDragStart(event, item)}
                    onDragOver={(event) => handleSectionDragOver(event, item)}
                    onDrop={(event) => handleSectionDrop(event, item)}
                    onDragEnd={() => setDraggingSectionId(null)}
                  >
                    <div className="scms-card-body">
                      <h3>{item.title}</h3>
                      <p>{item.subtitle || `Section key: ${item.section_key}`}</p>
                      <div className="scms-meta">
                        <Status value={item.status} />
                        <span>Key: {item.section_key}</span>
                        <span>Type: {item.section_type}</span>
                        <span>
                          Placement: {
                            SECTION_PLACEMENTS.find(
                              (option) =>
                                option.value === item.content?.placement
                            )?.label || 'After categories'
                          }
                        </span>
                        <span>Order: {item.sort_order ?? 0}</span>
                        <span>{item.is_enabled ? 'Enabled' : 'Disabled'}</span>
                      </div>
                    </div>
                    <div className="scms-card-actions">
                      <button className="scms-icon" type="button" title="Move up" aria-label="Move section up" onClick={() => moveSection(item, -1)}>
                        <ChevronUp size={16} />
                      </button>
                      <button className="scms-icon" type="button" title="Move down" aria-label="Move section down" onClick={() => moveSection(item, 1)}>
                        <ChevronDown size={16} />
                      </button>
                      <button className="scms-icon" type="button" title="Edit section" aria-label="Edit section" onClick={() => editSection(item)}>
                        <Pencil size={16} />
                      </button>
                      {item.status === 'draft' && (
                        <button className="scms-icon" type="button" title="Publish section" aria-label="Publish section" onClick={() => publishSection(item)}>
                          <Send size={16} />
                        </button>
                      )}
                      {item.status === 'published' && (
                        <button className="scms-icon" type="button" title="Archive section" aria-label="Archive section" onClick={() => archiveSection(item)}>
                          <FileText size={16} />
                        </button>
                      )}
                      <button className="scms-icon scms-danger" type="button" title="Delete section" aria-label="Delete section" onClick={() => deleteSection(item)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                ))}
                </div>
              </>
            )
          )}

          {activeTab === 'homepage_categories' && (
            <>
              <div className="scms-list">
                {currentDocuments.length === 0 ? (
                  <div className="scms-empty">
                    <ImagePlus size={32} />
                    <h3>No homepage category settings yet</h3>
                    <p>Set the images, descriptions and destinations for the category cards shown on the store homepage.</p>
                    <button className="scms-btn scms-primary" type="button" onClick={() => openDocument('homepage_categories')}>
                      <Plus size={16} /> Set up homepage categories
                    </button>
                  </div>
                ) : currentDocuments.map((item) => (
                  <article className="scms-card" key={item.id}>
                    <div className="scms-card-body">
                      <h3>{item.title}</h3>
                      <p>Controls homepage category images, descriptions and links.</p>
                      <div className="scms-meta"><Status value={item.status} /><span>Last updated: {formatDate(item.updated_at)}</span></div>
                    </div>
                    <div className="scms-card-actions">
                      <button className="scms-icon" type="button" title="Edit categories" aria-label="Edit categories" onClick={() => item.status === 'draft' ? (setEditingDocumentId(item.id), setDocumentForm({ document_type: item.document_type, title: item.title || 'Homepage categories', payload: JSON.stringify(item.payload || {}, null, 2) }), setShowDocumentForm(true)) : openDocument(item.document_type)}><Pencil size={16} /></button>
                      {item.status === 'draft' && <button className="scms-icon" type="button" title="Publish categories" aria-label="Publish categories" onClick={() => publishDocument(item)}><Send size={16} /></button>}
                      {item.status === 'published' && <button className="scms-icon" type="button" title="Archive categories" aria-label="Archive categories" onClick={() => archiveDocument(item)}><FileText size={16} /></button>}
                      <button className="scms-icon scms-danger" type="button" title="Delete category settings" aria-label="Delete category settings" onClick={() => deleteDocument(item)}><Trash2 size={16} /></button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {(activeTab === 'footer' || activeTab === 'seo') && (
            <>
              <div className="scms-list">
                {currentDocuments.length === 0 ? (
                  <div className="scms-empty">
                    <FileText size={32} />
                    <h3>No {activeTab} document saved yet</h3>
                    <p>Start with the default {activeTab} structure, edit it and save it as a draft.</p>
                    <button className="scms-btn scms-primary" type="button" onClick={() => openDocument(activeTab)}>
                      <Plus size={16} /> Create {activeTab} draft
                    </button>
                  </div>
                ) : (
                  currentDocuments.map((item) => (
                    <article className="scms-card" key={item.id}>
                      <div className="scms-card-body">
                        <h3>{item.title}</h3>
                        <p>Document type: {item.document_type}</p>
                        <div className="scms-meta">
                          <Status value={item.status} />
                          <span>Last updated: {formatDate(item.updated_at)}</span>
                        </div>
                      </div>
                      <div className="scms-card-actions">
                        <button className="scms-icon" type="button" title="Edit document" aria-label="Edit document" onClick={() => {
                          if (item.status === 'draft') {
                            setEditingDocumentId(item.id);
                            const itemPayload = item.payload || {};
                            setDocumentForm({
                              document_type: item.document_type,
                              title: item.title || '',
                              payload: JSON.stringify(itemPayload, null, 2),
                            });
                            setShowDocumentForm(true);
                          } else {
                            openDocument(item.document_type);
                          }
                        }}>
                          <Pencil size={16} />
                        </button>
                        {item.status === 'draft' && (
                          <button className="scms-icon" type="button" title="Publish document" aria-label="Publish document" onClick={() => publishDocument(item)}>
                            <Send size={16} />
                          </button>
                        )}
                        {item.status === 'published' && (
                          <button className="scms-icon" type="button" title="Archive document" aria-label="Archive document" onClick={() => archiveDocument(item)}>
                            <FileText size={16} />
                          </button>
                        )}
                        <button className="scms-icon scms-danger" type="button" title="Delete document" aria-label="Delete document" onClick={() => deleteDocument(item)}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </>
          )}
        </>
      )}

      {showBannerForm && (
        <div className="scms-overlay" role="presentation">
          <section className="scms-modal" role="dialog" aria-modal="true" aria-labelledby="scms-banner-title">
            <div className="scms-modal-head">
              <div>
                <h2 id="scms-banner-title">{editingBannerId ? 'Edit banner' : 'Create banner'}</h2>
                <p>Use direct HTTPS image URLs. The public homepage integration comes in a later batch.</p>
              </div>
              <button className="scms-icon" type="button" aria-label="Close" onClick={closeBannerForm}><X size={17} /></button>
            </div>

            <form onSubmit={(event) => saveBanner(event, false)}>
              <div className="scms-modal-body">
                <div className="scms-grid">
                  <div className="scms-field">
                    <label>Internal banner title *</label>
                    <input className="scms-input" value={bannerForm.title} onChange={(e) => setBannerForm((v) => ({ ...v, title: e.target.value }))} required maxLength={180} />
                  </div>
                  <div className="scms-field">
                    <label>Eyebrow text</label>
                    <input className="scms-input" value={bannerForm.eyebrow || ''} onChange={(e) => setBannerForm((v) => ({ ...v, eyebrow: e.target.value }))} maxLength={120} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Main heading *</label>
                    <input className="scms-input" value={bannerForm.heading} onChange={(e) => setBannerForm((v) => ({ ...v, heading: e.target.value }))} required maxLength={220} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Description</label>
                    <textarea className="scms-textarea" value={bannerForm.description || ''} onChange={(e) => setBannerForm((v) => ({ ...v, description: e.target.value }))} maxLength={800} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Desktop image URL</label>
                    <input className="scms-input" type="url" placeholder="https://example.com/banner-desktop.webp" value={bannerForm.desktop_image_url || ''} onChange={(e) => setBannerForm((v) => ({ ...v, desktop_image_url: e.target.value }))} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Mobile image URL (optional)</label>
                    <input className="scms-input" type="url" placeholder="https://example.com/banner-mobile.webp" value={bannerForm.mobile_image_url || ''} onChange={(e) => setBannerForm((v) => ({ ...v, mobile_image_url: e.target.value }))} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Image alt text</label>
                    <input className="scms-input" value={bannerForm.alt_text || ''} onChange={(e) => setBannerForm((v) => ({ ...v, alt_text: e.target.value }))} maxLength={250} />
                  </div>
                  <div className="scms-field">
                    <label>Button text</label>
                    <input className="scms-input" value={bannerForm.button_text || ''} onChange={(e) => setBannerForm((v) => ({ ...v, button_text: e.target.value }))} maxLength={80} />
                  </div>
                  <div className="scms-field">
                    <label>Banner / button destination URL</label>
                    <input className="scms-input" value={bannerForm.button_url || ''} onChange={(e) => setBannerForm((v) => ({ ...v, button_url: e.target.value }))} placeholder="/store or https://..." />
                    <small>This destination makes the whole banner clickable as well as its call-to-action button.</small>
                  </div>
                  <div className="scms-field">
                    <label>Start date and time (optional)</label>
                    <input className="scms-input" type="datetime-local" value={bannerForm.starts_at || ''} onChange={(e) => setBannerForm((v) => ({ ...v, starts_at: e.target.value }))} />
                  </div>
                  <div className="scms-field">
                    <label>End date and time (optional)</label>
                    <input className="scms-input" type="datetime-local" value={bannerForm.ends_at || ''} onChange={(e) => setBannerForm((v) => ({ ...v, ends_at: e.target.value }))} />
                  </div>
                  <div className="scms-field">
                    <label>Display order</label>
                    <input className="scms-input" type="number" min="0" step="1" value={bannerForm.sort_order ?? 0} onChange={(e) => setBannerForm((v) => ({ ...v, sort_order: e.target.value }))} />
                  </div>
                  <div className="scms-field">
                    <label>Banner visibility</label>
                    <label className="scms-check">
                      <input type="checkbox" checked={Boolean(bannerForm.is_active)} onChange={(e) => setBannerForm((v) => ({ ...v, is_active: e.target.checked }))} />
                      Enabled when published and within its schedule
                    </label>
                  </div>
                </div>
              </div>
              <div className="scms-modal-foot">
                <button className="scms-btn" type="button" onClick={closeBannerForm} disabled={saving}>Cancel</button>
                <button className="scms-btn" type="submit" disabled={saving}>
                  {saving ? <LoaderCircle className="scms-spin" size={16} /> : <Save size={16} />}
                  Save draft
                </button>
                <button className="scms-btn scms-primary" type="button" disabled={saving} onClick={(event) => {
                  const form = event.currentTarget.closest('.scms-modal').querySelector('form');
                  if (form?.reportValidity()) saveBanner({ preventDefault() {} }, true);
                }}>
                  <Send size={16} /> Publish
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {showSectionForm && (
        <div className="scms-overlay" role="presentation">
          <section className="scms-modal" role="dialog" aria-modal="true" aria-labelledby="scms-section-title">
            <div className="scms-modal-head">
              <div>
                <h2 id="scms-section-title">{editingSectionId ? 'Edit section draft' : 'Create homepage section'}</h2>
                <p>Save as a draft first, then publish when ready.</p>
              </div>
              <button className="scms-icon" type="button" aria-label="Close" onClick={closeSectionForm}><X size={17} /></button>
            </div>
            <form onSubmit={saveSection}>
              <div className="scms-modal-body">
                <div className="scms-grid">
                  <div className="scms-field">
                    <label>Section key *</label>
                    <input className="scms-input" value={sectionForm.section_key} onChange={(e) => setSectionForm((v) => ({ ...v, section_key: slugify(e.target.value) }))} placeholder="featured-products" required />
                    <small>Unique identifier, for example featured-products or vendor-showcase.</small>
                  </div>
                  <div className="scms-field">
                    <label>Section type</label>
                    <input className="scms-input" value={sectionForm.section_type} onChange={(e) => setSectionForm((v) => ({ ...v, section_type: e.target.value }))} placeholder="featured_products" />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Section title *</label>
                    <input className="scms-input" value={sectionForm.title} onChange={(e) => setSectionForm((v) => ({ ...v, title: e.target.value }))} required maxLength={180} />
                  </div>
                  <div className="scms-field scms-span">
                    <label>Subtitle</label>
                    <input className="scms-input" value={sectionForm.subtitle} onChange={(e) => setSectionForm((v) => ({ ...v, subtitle: e.target.value }))} maxLength={300} />
                  </div>
                  <div className="scms-field">
                    <label>Homepage placement</label>
                    <select
                      className="scms-select"
                      value={sectionForm.placement || DEFAULT_SECTION_PLACEMENT}
                      onChange={(e) =>
                        setSectionForm((v) => ({
                          ...v,
                          placement: e.target.value,
                        }))
                      }
                    >
                      {SECTION_PLACEMENTS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <small>Choose where this section appears on the public store homepage.</small>
                  </div>
                  <div className="scms-field">
                    <label>Display order</label>
                    <input className="scms-input" type="number" min="0" step="1" value={sectionForm.sort_order} onChange={(e) => setSectionForm((v) => ({ ...v, sort_order: e.target.value }))} />
                  </div>
                  <div className="scms-field">
                    <label>Section visibility</label>
                    <label className="scms-check">
                      <input type="checkbox" checked={Boolean(sectionForm.is_enabled)} onChange={(e) => setSectionForm((v) => ({ ...v, is_enabled: e.target.checked }))} />
                      Enabled
                    </label>
                  </div>
                  <div className="scms-field scms-span">
                    <label>Section content (JSON)</label>
                    <textarea className="scms-textarea scms-json" value={sectionForm.content} onChange={(e) => setSectionForm((v) => ({ ...v, content: e.target.value }))} spellCheck={false} />
                    <small>This stores structured section settings. The placement selector above is saved into this JSON automatically; other content properties are preserved.</small>
                  </div>
                </div>
              </div>
              <div className="scms-modal-foot">
                <button className="scms-btn" type="button" onClick={closeSectionForm} disabled={saving}>Cancel</button>
                <button className="scms-btn scms-primary" type="submit" disabled={saving}>
                  {saving ? <LoaderCircle className="scms-spin" size={16} /> : <Save size={16} />}
                  Save draft
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {showDocumentForm && (
        <div className="scms-overlay" role="presentation">
          <section className="scms-modal" role="dialog" aria-modal="true" aria-labelledby="scms-document-title">
            <div className="scms-modal-head">
              <div>
                <h2 id="scms-document-title">Edit {documentForm.document_type} content</h2>
                <p>Changes are saved as a draft until you publish them.</p>
              </div>
              <button className="scms-icon" type="button" aria-label="Close" onClick={() => setShowDocumentForm(false)}><X size={17} /></button>
            </div>
            <form onSubmit={saveDocument}>
              <div className="scms-modal-body">
                <div className="scms-grid">
                  <div className="scms-field scms-span">
                    <label>Document title</label>
                    <input className="scms-input" value={documentForm.title} onChange={(e) => setDocumentForm((v) => ({ ...v, title: e.target.value }))} required />
                  </div>
                  {documentForm.document_type === 'homepage_categories' ? (
                    <>
                      <div className="scms-field scms-span"><p>Manage the image cards in the homepage “Shop by category” section. Add an image URL, descriptive alt text and an optional destination for each card.</p><button className="scms-btn" type="button" onClick={() => addDocumentArrayItem('items', { title: '', category_name: '', description: '', image_url: '', alt_text: '', link_url: '', enabled: true })}><Plus size={15} /> Add category card</button></div>
                      {(Array.isArray(documentPayload.items) ? documentPayload.items : []).map((item, index) => (
                        <div className="scms-nested-card scms-span" key={`home-category-${index}`}>
                          <div className="scms-inline-head"><strong>Category card {index + 1}</strong><span><button className="scms-text-danger" type="button" onClick={() => moveDocumentArrayItem('items', index, -1)} disabled={index === 0}>Move up</button><button className="scms-text-danger" type="button" onClick={() => moveDocumentArrayItem('items', index, 1)} disabled={index === documentPayload.items.length - 1}>Move down</button></span><label className="scms-check"><input type="checkbox" checked={item.enabled !== false} onChange={(e) => updateDocumentArrayItem('items', index, 'enabled', e.target.checked)} /> Show on homepage</label><button className="scms-text-danger" type="button" onClick={() => removeDocumentArrayItem('items', index)}>Remove</button></div>
                          <div className="scms-grid">
                            <div className="scms-field"><label>Card title *</label><input className="scms-input" value={item.title || ''} onChange={(e) => updateDocumentArrayItem('items', index, 'title', e.target.value)} placeholder="Physical Products" /></div>
                            <div className="scms-field"><label>Match store category name</label><input className="scms-input" value={item.category_name || ''} onChange={(e) => updateDocumentArrayItem('items', index, 'category_name', e.target.value)} placeholder="Physical Products" /></div>
                            <div className="scms-field scms-span"><label>Short description</label><input className="scms-input" value={item.description || ''} onChange={(e) => updateDocumentArrayItem('items', index, 'description', e.target.value)} placeholder="Everyday shopping" /></div>
                            <div className="scms-field scms-span"><label>Category image</label><input className="scms-input" value={item.image_url || ''} onChange={(e) => updateDocumentArrayItem('items', index, 'image_url', e.target.value)} placeholder="Paste an image URL or upload an image below" /><input className="scms-input" type="file" accept="image/*" onChange={(e) => uploadCategoryImage(index, e.target.files?.[0])} /><small>Upload JPG, PNG, WebP or another browser-supported image. Maximum 5 MB.</small>{item.image_url && <img src={item.image_url} alt={item.alt_text || item.title || ''} className="scms-category-preview" />}</div>
                            <div className="scms-field"><label>Image alt text</label><input className="scms-input" value={item.alt_text || ''} onChange={(e) => updateDocumentArrayItem('items', index, 'alt_text', e.target.value)} placeholder="Describe the category image" /></div>
                            <div className="scms-field"><label>Destination URL (optional)</label><input className="scms-input" value={item.link_url || ''} onChange={(e) => updateDocumentArrayItem('items', index, 'link_url', e.target.value)} placeholder="/store?category=slug or https://..." /></div>
                          </div>
                        </div>
                      ))}
                    </>
                  ) : documentForm.document_type === 'seo' ? (
                    <>
                      <div className="scms-field scms-span">
                        <label>SEO page title</label>
                        <input className="scms-input" value={documentPayload.title || ''} maxLength={70} onChange={(e) => updateDocumentPayload('title', e.target.value)} placeholder="Valuedam Online Store" />
                        <small>Use a clear title that describes the store. Aim for about 50–60 characters.</small>
                      </div>
                      <div className="scms-field scms-span">
                        <label>Meta description</label>
                        <textarea className="scms-textarea" value={documentPayload.description || ''} maxLength={320} onChange={(e) => updateDocumentPayload('description', e.target.value)} placeholder="Describe what customers can discover and buy on Valuedam." />
                        <small>{String(documentPayload.description || '').length}/320 characters. Keep it useful and natural.</small>
                      </div>
                      <div className="scms-field">
                        <label>Canonical URL</label>
                        <input className="scms-input" value={documentPayload.canonical_url || ''} onChange={(e) => updateDocumentPayload('canonical_url', e.target.value)} placeholder="https://valuedam.com.ng/store" />
                      </div>
                      <div className="scms-field">
                        <label>Keywords</label>
                        <input className="scms-input" value={documentPayload.keywords || ''} onChange={(e) => updateDocumentPayload('keywords', e.target.value)} placeholder="online store, physical products, digital products" />
                      </div>
                      <div className="scms-field scms-span">
                        <label>Social sharing image URL</label>
                        <input className="scms-input" value={documentPayload.og_image_url || ''} onChange={(e) => updateDocumentPayload('og_image_url', e.target.value)} placeholder="https://..." />
                        <small>Use an absolute HTTPS image URL suitable for social sharing previews.</small>
                      </div>
                      <div className="scms-field">
                        <label>Search engine indexing</label>
                        <select className="scms-select" value={documentPayload.robots || 'index,follow'} onChange={(e) => updateDocumentPayload('robots', e.target.value)}>
                          <option value="index,follow">Allow indexing and link following</option>
                          <option value="noindex,follow">Hide this page from search results</option>
                          <option value="noindex,nofollow">Hide page and do not follow links</option>
                        </select>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="scms-field">
                        <label>Footer heading</label>
                        <input className="scms-input" value={documentPayload.footer_title || ''} onChange={(e) => updateDocumentPayload('footer_title', e.target.value)} placeholder="Valuedam Online Store" />
                      </div>
                      <div className="scms-field">
                        <label>Tagline</label>
                        <input className="scms-input" value={documentPayload.tagline || ''} onChange={(e) => updateDocumentPayload('tagline', e.target.value)} placeholder="Your One-Stop Shop for Physical and Digital Products" />
                      </div>
                      <div className="scms-field scms-span">
                        <label>Copyright text</label>
                        <input className="scms-input" value={documentPayload.copyright_text || ''} onChange={(e) => updateDocumentPayload('copyright_text', e.target.value)} placeholder="All rights reserved." />
                      </div>
                      <div className="scms-field">
                        <label>Contact email</label>
                        <input className="scms-input" type="email" value={documentPayload.contact_email || ''} onChange={(e) => updateDocumentPayload('contact_email', e.target.value)} placeholder="support@example.com" />
                      </div>
                      <div className="scms-field">
                        <label>Contact phone</label>
                        <input className="scms-input" value={documentPayload.contact_phone || ''} onChange={(e) => updateDocumentPayload('contact_phone', e.target.value)} placeholder="+234..." />
                      </div>
                      <div className="scms-field scms-span">
                        <label>WhatsApp number</label>
                        <input className="scms-input" value={documentPayload.whatsapp_number || ''} onChange={(e) => updateDocumentPayload('whatsapp_number', e.target.value)} placeholder="234..." />
                        <small>Enter the international number, preferably digits only.</small>
                      </div>
                      <div className="scms-field scms-span">
                        <div className="scms-inline-head"><label>Footer columns and links</label><button className="scms-btn" type="button" onClick={() => updateDocumentPayload('columns', [...(Array.isArray(documentPayload.columns) ? documentPayload.columns : []), { title: 'New column', links: [] }])}><Plus size={15} /> Add column</button></div>
                        {(Array.isArray(documentPayload.columns) ? documentPayload.columns : []).map((column, columnIndex) => (
                          <div className="scms-nested-card" key={`footer-column-${columnIndex}`}>
                            <div className="scms-inline-head"><strong>Column {columnIndex + 1}</strong><span><button className="scms-text-danger" type="button" onClick={() => moveDocumentArrayItem('columns', columnIndex, -1)} disabled={columnIndex === 0}>Move up</button><button className="scms-text-danger" type="button" onClick={() => moveDocumentArrayItem('columns', columnIndex, 1)} disabled={columnIndex === documentPayload.columns.length - 1}>Move down</button><button className="scms-text-danger" type="button" onClick={() => removeDocumentArrayItem('columns', columnIndex)}>Remove column</button></span></div>
                            <input className="scms-input" value={column.title || ''} onChange={(e) => updateDocumentArrayItem('columns', columnIndex, 'title', e.target.value)} placeholder="Column heading" />
                            {(Array.isArray(column.links) ? column.links : []).map((link, linkIndex) => (
                              <div className="scms-link-editor" key={`footer-link-${columnIndex}-${linkIndex}`}>
                                <input className="scms-input" value={link.label || ''} onChange={(e) => { const links = [...(column.links || [])]; links[linkIndex] = { ...links[linkIndex], label: e.target.value }; updateDocumentArrayItem('columns', columnIndex, 'links', links); }} placeholder="Link text" />
                                <input className="scms-input" value={link.url || ''} onChange={(e) => { const links = [...(column.links || [])]; links[linkIndex] = { ...links[linkIndex], url: e.target.value }; updateDocumentArrayItem('columns', columnIndex, 'links', links); }} placeholder="/store or https://example.com" />
                                <span><button className="scms-text-danger" type="button" onClick={() => { const links = [...(column.links || [])]; if (linkIndex > 0) [links[linkIndex - 1], links[linkIndex]] = [links[linkIndex], links[linkIndex - 1]]; updateDocumentArrayItem('columns', columnIndex, 'links', links); }} disabled={linkIndex === 0}>↑</button><button className="scms-text-danger" type="button" onClick={() => { const links = [...(column.links || [])]; if (linkIndex < links.length - 1) [links[linkIndex + 1], links[linkIndex]] = [links[linkIndex], links[linkIndex + 1]]; updateDocumentArrayItem('columns', columnIndex, 'links', links); }} disabled={linkIndex === (column.links || []).length - 1}>↓</button><button className="scms-text-danger" type="button" onClick={() => { const links = [...(column.links || [])]; links.splice(linkIndex, 1); updateDocumentArrayItem('columns', columnIndex, 'links', links); }}>Remove</button></span>
                              </div>
                            ))}
                            <button className="scms-btn" type="button" onClick={() => updateDocumentArrayItem('columns', columnIndex, 'links', [...(Array.isArray(column.links) ? column.links : []), { label: '', url: '' }])}><Plus size={14} /> Add link</button>
                          </div>
                        ))}
                      </div>
                      <div className="scms-field scms-span">
                        <label>Social media links</label>
                        <div className="scms-grid">
                          {['facebook','instagram','tiktok','youtube','x'].map((platform) => (
                            <div className="scms-field" key={platform}><label>{platform.toUpperCase()} URL</label><input className="scms-input" value={documentPayload.social_links?.[platform] || ''} onChange={(e) => updateDocumentPayload('social_links', { ...(documentPayload.social_links || {}), [platform]: e.target.value })} placeholder="https://..." /></div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="scms-modal-foot">
                <button className="scms-btn" type="button" onClick={() => setShowDocumentForm(false)} disabled={saving}>Cancel</button>
                <button className="scms-btn scms-primary" type="submit" disabled={saving}>
                  {saving ? <LoaderCircle className="scms-spin" size={16} /> : <Save size={16} />}
                  Save draft
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
