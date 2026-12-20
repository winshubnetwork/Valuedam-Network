
/* ============================================================
   VALUEDAM ONLINE STORE CMS
   BATCH 1: DATABASE FOUNDATION AND SECURITY
   Project: Valuedam Network
   Purpose: Dedicated Store homepage, banners, footer and SEO CMS

   IMPORTANT:
   - Does not modify the existing homepage_content table.
   - Does not modify products, orders or payment tables.
   - Uses the existing admin_profiles table for permissions.
   - Admin roles allowed: admin and editor.
   ============================================================ */


/* ============================================================
   1. ADMINISTRATOR PERMISSION FUNCTION
   ============================================================ */

CREATE OR REPLACE FUNCTION public.store_cms_is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles
    WHERE user_id = auth.uid()
      AND active = TRUE
      AND role IN ('admin', 'editor')
  );
$$;

REVOKE ALL ON FUNCTION public.store_cms_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.store_cms_is_admin() TO authenticated;


/* ============================================================
   2. HOMEPAGE BANNERS
   Supports multiple promotional banners, desktop/mobile images,
   scheduling, CTA buttons, ordering and publishing.
   ============================================================ */

CREATE TABLE IF NOT EXISTS public.store_homepage_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  title TEXT NOT NULL,
  eyebrow TEXT,
  heading TEXT,
  description TEXT,

  desktop_image_url TEXT,
  mobile_image_url TEXT,
  alt_text TEXT,

  button_text TEXT,
  button_url TEXT,

  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,

  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_homepage_banners_public
ON public.store_homepage_banners
(status, is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_store_homepage_banners_schedule
ON public.store_homepage_banners
(starts_at, ends_at);


/* ============================================================
   3. HOMEPAGE SECTIONS
   Supports featured products, categories, promotional sections,
   vendor showcases and future reusable section types.
   ============================================================ */

CREATE TABLE IF NOT EXISTS public.store_homepage_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  section_key TEXT NOT NULL,
  section_type TEXT NOT NULL,

  title TEXT,
  subtitle TEXT,
  content JSONB NOT NULL DEFAULT '{}'::JSONB,

  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,

  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_sections_one_draft
ON public.store_homepage_sections (section_key)
WHERE status = 'draft';

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_sections_one_published
ON public.store_homepage_sections (section_key)
WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_store_homepage_sections_public
ON public.store_homepage_sections
(status, is_enabled, sort_order);


/* ============================================================
   4. HOMEPAGE, FOOTER AND SEO DOCUMENTS
   One flexible JSON document per content type and publication
   state. This keeps the CMS flexible as it grows.
   ============================================================ */

CREATE TABLE IF NOT EXISTS public.store_cms_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  document_type TEXT NOT NULL
    CHECK (
      document_type IN (
        'homepage',
        'footer',
        'seo'
      )
    ),

  title TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::JSONB,

  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),

  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_cms_documents_one_draft
ON public.store_cms_documents (document_type)
WHERE status = 'draft';

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_cms_documents_one_published
ON public.store_cms_documents (document_type)
WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_store_cms_documents_public
ON public.store_cms_documents (document_type, status);


/* ============================================================
   5. AUTOMATIC UPDATED_AT FUNCTION
   ============================================================ */

CREATE OR REPLACE FUNCTION public.store_cms_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


/* Attach timestamp triggers */

DROP TRIGGER IF EXISTS trg_store_banners_updated_at
ON public.store_homepage_banners;

CREATE TRIGGER trg_store_banners_updated_at
BEFORE UPDATE ON public.store_homepage_banners
FOR EACH ROW
EXECUTE FUNCTION public.store_cms_set_updated_at();


DROP TRIGGER IF EXISTS trg_store_sections_updated_at
ON public.store_homepage_sections;

CREATE TRIGGER trg_store_sections_updated_at
BEFORE UPDATE ON public.store_homepage_sections
FOR EACH ROW
EXECUTE FUNCTION public.store_cms_set_updated_at();


DROP TRIGGER IF EXISTS trg_store_documents_updated_at
ON public.store_cms_documents;

CREATE TRIGGER trg_store_documents_updated_at
BEFORE UPDATE ON public.store_cms_documents
FOR EACH ROW
EXECUTE FUNCTION public.store_cms_set_updated_at();


/* ============================================================
   6. ENABLE ROW LEVEL SECURITY
   ============================================================ */

ALTER TABLE public.store_homepage_banners
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_homepage_sections
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_cms_documents
ENABLE ROW LEVEL SECURITY;


/* ============================================================
   7. REMOVE OLD VERSIONS OF THIS BATCH'S POLICIES
   Makes the policy section safe to run again.
   ============================================================ */

DROP POLICY IF EXISTS "store cms admins manage banners"
ON public.store_homepage_banners;

DROP POLICY IF EXISTS "store cms public read banners"
ON public.store_homepage_banners;

DROP POLICY IF EXISTS "store cms admins manage sections"
ON public.store_homepage_sections;

DROP POLICY IF EXISTS "store cms public read sections"
ON public.store_homepage_sections;

DROP POLICY IF EXISTS "store cms admins manage documents"
ON public.store_cms_documents;

DROP POLICY IF EXISTS "store cms public read documents"
ON public.store_cms_documents;


/* ============================================================
   8. BANNER SECURITY POLICIES
   Administrators can manage all banners.
   Visitors can only read currently published and active banners.
   ============================================================ */

CREATE POLICY "store cms admins manage banners"
ON public.store_homepage_banners
FOR ALL
TO authenticated
USING (public.store_cms_is_admin())
WITH CHECK (public.store_cms_is_admin());

CREATE POLICY "store cms public read banners"
ON public.store_homepage_banners
FOR SELECT
TO anon, authenticated
USING (
  status = 'published'
  AND is_active = TRUE
  AND (starts_at IS NULL OR starts_at <= NOW())
  AND (ends_at IS NULL OR ends_at > NOW())
);


/* ============================================================
   9. HOMEPAGE SECTION SECURITY POLICIES
   Administrators can manage all sections.
   Visitors can only read published and enabled sections.
   ============================================================ */

CREATE POLICY "store cms admins manage sections"
ON public.store_homepage_sections
FOR ALL
TO authenticated
USING (public.store_cms_is_admin())
WITH CHECK (public.store_cms_is_admin());

CREATE POLICY "store cms public read sections"
ON public.store_homepage_sections
FOR SELECT
TO anon, authenticated
USING (
  status = 'published'
  AND is_enabled = TRUE
);


/* ============================================================
   10. HOMEPAGE, FOOTER AND SEO SECURITY POLICIES
   Administrators can manage all documents.
   Visitors can only read published documents.
   ============================================================ */

CREATE POLICY "store cms admins manage documents"
ON public.store_cms_documents
FOR ALL
TO authenticated
USING (public.store_cms_is_admin())
WITH CHECK (public.store_cms_is_admin());

CREATE POLICY "store cms public read documents"
ON public.store_cms_documents
FOR SELECT
TO anon, authenticated
USING (
  status = 'published'
);


/* ============================================================
   11. TABLE PERMISSIONS
   RLS policies above determine which records each role can access.
   ============================================================ */

GRANT SELECT ON public.store_homepage_banners TO anon, authenticated;
GRANT SELECT ON public.store_homepage_sections TO anon, authenticated;
GRANT SELECT ON public.store_cms_documents TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.store_homepage_banners
TO authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.store_homepage_sections
TO authenticated;

GRANT INSERT, UPDATE, DELETE
ON public.store_cms_documents
TO authenticated;


/* ============================================================
   12. VERIFICATION
   Run this section after the creation statements.
   ============================================================ */

SELECT
  table_name,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND table_name IN (
    'store_homepage_banners',
    'store_homepage_sections',
    'store_cms_documents'
  )
ORDER BY table_name;


SELECT
  tablename,
  policyname,
  roles,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'store_homepage_banners',
    'store_homepage_sections',
    'store_cms_documents'
  )
ORDER BY tablename, policyname;


/* ============================================================
   END OF BATCH 1
   Do not proceed to Batch 2 until Batch 1 is verified.
   ============================================================ */
