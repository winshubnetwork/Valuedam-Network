
BEGIN;

-- =========================================================
-- ValueDam Store: Foundation Migration 001
-- Creates new Store tables without modifying existing tables.
-- =========================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Store configuration
CREATE TABLE IF NOT EXISTS public.store_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_name text NOT NULL DEFAULT 'ValueDam Store',
  store_enabled boolean NOT NULL DEFAULT false,
  currency text NOT NULL DEFAULT 'NGN',
  default_platform_commission numeric(7,4) NOT NULL DEFAULT 0
    CHECK (default_platform_commission >= 0
       AND default_platform_commission <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Product categories
CREATE TABLE IF NOT EXISTS public.store_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  image_url text,
  parent_id uuid REFERENCES public.store_categories(id)
    ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Sellers and seller applications
-- Platform-owned products may use seller_type = 'platform'
-- with a null user_id. Third-party sellers need an account.
CREATE TABLE IF NOT EXISTS public.store_sellers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id)
    ON DELETE SET NULL,
  seller_type text NOT NULL DEFAULT 'third_party'
    CHECK (seller_type IN ('platform', 'third_party')),
  business_name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  logo_url text,
  contact_email text,
  contact_phone text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending', 'approved', 'rejected', 'suspended'
    )),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_seller_account_check CHECK (
    (seller_type = 'platform' AND user_id IS NULL)
    OR
    (seller_type = 'third_party' AND user_id IS NOT NULL)
  )
);

-- 4. Products
CREATE TABLE IF NOT EXISTS public.store_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.store_sellers(id),
  category_id uuid REFERENCES public.store_categories(id)
    ON DELETE SET NULL,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  sku text,
  short_description text,
  description text,
  price numeric(14,2) NOT NULL CHECK (price >= 0),
  compare_at_price numeric(14,2)
    CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  stock_quantity integer NOT NULL DEFAULT 0
    CHECK (stock_quantity >= 0),
  track_inventory boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN (
      'draft', 'pending_review', 'active', 'rejected', 'archived'
    )),
  featured boolean NOT NULL DEFAULT false,
  meta_title text,
  meta_description text,
  canonical_url text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS store_products_sku_unique
  ON public.store_products (sku)
  WHERE sku IS NOT NULL;

CREATE INDEX IF NOT EXISTS store_products_status_created_idx
  ON public.store_products (status, created_at DESC);

CREATE INDEX IF NOT EXISTS store_products_seller_idx
  ON public.store_products (seller_id);

CREATE INDEX IF NOT EXISTS store_products_category_idx
  ON public.store_products (category_id);

-- 5. Product images
CREATE TABLE IF NOT EXISTS public.store_product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.store_products(id)
    ON DELETE CASCADE,
  storage_path text,
  external_url text,
  alt_text text,
  sort_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_product_image_source_check CHECK (
    (storage_path IS NOT NULL AND external_url IS NULL)
    OR
    (storage_path IS NULL AND external_url IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS store_product_images_product_idx
  ON public.store_product_images (product_id, sort_order);

-- =========================================================
-- Security helper functions
-- SECURITY DEFINER avoids recursive RLS policy lookups.
-- =========================================================

CREATE OR REPLACE FUNCTION public.store_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles ap
    WHERE ap.user_id = (SELECT auth.uid())
      AND ap.role IN ('admin', 'editor')
      AND ap.active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.store_is_approved_seller(
  p_seller_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.store_sellers s
    WHERE s.id = p_seller_id
      AND s.user_id = (SELECT auth.uid())
      AND s.seller_type = 'third_party'
      AND s.status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.store_is_product_owner(
  p_product_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.store_products p
    JOIN public.store_sellers s ON s.id = p.seller_id
    WHERE p.id = p_product_id
      AND s.user_id = (SELECT auth.uid())
      AND s.seller_type = 'third_party'
      AND s.status = 'approved'
  );
$$;

-- Prevent sellers from approving their own products or
-- transferring product ownership through direct API calls.
CREATE OR REPLACE FUNCTION public.store_guard_product_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF public.store_is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.store_is_approved_seller(NEW.seller_id) THEN
      RAISE EXCEPTION 'An approved seller account is required.';
    END IF;

    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'New seller products must start as drafts.';
    END IF;

    NEW.featured := false;
    NEW.published_at := NULL;
    NEW.created_by := (SELECT auth.uid());
    NEW.updated_by := (SELECT auth.uid());
    RETURN NEW;
  END IF;

  IF NEW.seller_id IS DISTINCT FROM OLD.seller_id THEN
    RAISE EXCEPTION 'Product ownership cannot be changed by sellers.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.featured IS DISTINCT FROM OLD.featured
     OR NEW.published_at IS DISTINCT FROM OLD.published_at
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.updated_by IS DISTINCT FROM OLD.updated_by THEN
    RAISE EXCEPTION
      'Only an administrator can change product moderation fields.';
  END IF;

  NEW.updated_by := (SELECT auth.uid());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_products_guard_changes
  ON public.store_products;

CREATE TRIGGER store_products_guard_changes
BEFORE INSERT OR UPDATE ON public.store_products
FOR EACH ROW EXECUTE FUNCTION public.store_guard_product_changes();

-- =========================================================
-- Row Level Security
-- =========================================================

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_product_images ENABLE ROW LEVEL SECURITY;

-- Store settings: administrators only for now.
DROP POLICY IF EXISTS store_settings_admin_all
  ON public.store_settings;

CREATE POLICY store_settings_admin_all
ON public.store_settings
FOR ALL TO authenticated
USING ((SELECT public.store_is_admin()))
WITH CHECK ((SELECT public.store_is_admin()));

-- Categories: active categories can be viewed publicly.
DROP POLICY IF EXISTS store_categories_public_read
  ON public.store_categories;
DROP POLICY IF EXISTS store_categories_admin_all
  ON public.store_categories;

CREATE POLICY store_categories_public_read
ON public.store_categories
FOR SELECT TO anon, authenticated
USING (is_active = true OR (SELECT public.store_is_admin()));

CREATE POLICY store_categories_admin_all
ON public.store_categories
FOR ALL TO authenticated
USING ((SELECT public.store_is_admin()))
WITH CHECK ((SELECT public.store_is_admin()));

-- Seller applications: users can apply for themselves.
-- They cannot directly approve or update their application.
DROP POLICY IF EXISTS store_sellers_public_read
  ON public.store_sellers;
DROP POLICY IF EXISTS store_sellers_apply
  ON public.store_sellers;
DROP POLICY IF EXISTS store_sellers_admin_all
  ON public.store_sellers;

CREATE POLICY store_sellers_read_own_or_admin
ON public.store_sellers
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.store_is_admin())
);

CREATE POLICY store_sellers_apply
ON public.store_sellers
FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND seller_type = 'third_party'
  AND status = 'pending'
);

CREATE POLICY store_sellers_admin_all
ON public.store_sellers
FOR ALL TO authenticated
USING ((SELECT public.store_is_admin()))
WITH CHECK ((SELECT public.store_is_admin()));

-- Prevent applicants from inserting forged approval/review fields.
-- Admins may create platform seller records or manage applications.
CREATE OR REPLACE FUNCTION public.store_guard_seller_application()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF public.store_is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM (SELECT auth.uid())
     OR NEW.seller_type <> 'third_party'
     OR NEW.status <> 'pending'
     OR NEW.reviewed_by IS NOT NULL
     OR NEW.reviewed_at IS NOT NULL
     OR NEW.review_notes IS NOT NULL THEN
    RAISE EXCEPTION 'Seller applications must be submitted as pending by the signed-in user.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_sellers_guard_application
  ON public.store_sellers;

CREATE TRIGGER store_sellers_guard_application
BEFORE INSERT ON public.store_sellers
FOR EACH ROW
EXECUTE FUNCTION public.store_guard_seller_application();

-- Products: published products are public.
-- Sellers can manage their own products only after approval.
DROP POLICY IF EXISTS store_products_public_read
  ON public.store_products;
DROP POLICY IF EXISTS store_products_seller_insert
  ON public.store_products;
DROP POLICY IF EXISTS store_products_seller_update
  ON public.store_products;
DROP POLICY IF EXISTS store_products_seller_delete
  ON public.store_products;
DROP POLICY IF EXISTS store_products_admin_all
  ON public.store_products;

CREATE POLICY store_products_public_read
ON public.store_products
FOR SELECT TO anon, authenticated
USING (
  status = 'active'
  OR (SELECT public.store_is_admin())
  OR (SELECT public.store_is_product_owner(id))
);

CREATE POLICY store_products_seller_insert
ON public.store_products
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.store_is_approved_seller(seller_id))
  AND status = 'draft'
);

CREATE POLICY store_products_seller_update
ON public.store_products
FOR UPDATE TO authenticated
USING (
  (SELECT public.store_is_product_owner(id))
)
WITH CHECK (
  (SELECT public.store_is_product_owner(id))
);

CREATE POLICY store_products_seller_delete
ON public.store_products
FOR DELETE TO authenticated
USING (
  (SELECT public.store_is_product_owner(id))
  AND status = 'draft'
);

CREATE POLICY store_products_admin_all
ON public.store_products
FOR ALL TO authenticated
USING ((SELECT public.store_is_admin()))
WITH CHECK ((SELECT public.store_is_admin()));

-- Product image metadata: public can read images for active
-- products. Owners and admins can manage image metadata.
DROP POLICY IF EXISTS store_product_images_read
  ON public.store_product_images;
DROP POLICY IF EXISTS store_product_images_seller_insert
  ON public.store_product_images;
DROP POLICY IF EXISTS store_product_images_seller_update
  ON public.store_product_images;
DROP POLICY IF EXISTS store_product_images_seller_delete
  ON public.store_product_images;
DROP POLICY IF EXISTS store_product_images_admin_all
  ON public.store_product_images;

CREATE POLICY store_product_images_read
ON public.store_product_images
FOR SELECT TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.store_products p
    WHERE p.id = product_id
      AND p.status = 'active'
  )
  OR (SELECT public.store_is_admin())
  OR (SELECT public.store_is_product_owner(product_id))
);

CREATE POLICY store_product_images_seller_insert
ON public.store_product_images
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.store_is_product_owner(product_id))
);

CREATE POLICY store_product_images_seller_update
ON public.store_product_images
FOR UPDATE TO authenticated
USING (
  (SELECT public.store_is_product_owner(product_id))
)
WITH CHECK (
  (SELECT public.store_is_product_owner(product_id))
);

CREATE POLICY store_product_images_seller_delete
ON public.store_product_images
FOR DELETE TO authenticated
USING (
  (SELECT public.store_is_product_owner(product_id))
);

CREATE POLICY store_product_images_admin_all
ON public.store_product_images
FOR ALL TO authenticated
USING ((SELECT public.store_is_admin()))
WITH CHECK ((SELECT public.store_is_admin()));

-- =========================================================
-- Product image storage
-- Public read supports fast product pages and SEO.
-- Uploads remain restricted to approved sellers/admins.
-- =========================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'store-product-images',
  'store-product-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS store_product_images_bucket_public_read
  ON storage.objects;
DROP POLICY IF EXISTS store_product_images_bucket_insert
  ON storage.objects;
DROP POLICY IF EXISTS store_product_images_bucket_update
  ON storage.objects;
DROP POLICY IF EXISTS store_product_images_bucket_delete
  ON storage.objects;

CREATE POLICY store_product_images_bucket_public_read
ON storage.objects
FOR SELECT TO anon, authenticated
USING (bucket_id = 'store-product-images');

-- Object path format: <seller-uuid>/<product-uuid>/<filename>
CREATE POLICY store_product_images_bucket_insert
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'store-product-images'
  AND (
    (SELECT public.store_is_admin())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND (storage.foldername(name))[2] IS NOT NULL
      AND (SELECT public.store_is_approved_seller(
        (storage.foldername(name))[1]::uuid
      ))
      AND EXISTS (
        SELECT 1
        FROM public.store_products p
        WHERE p.id = (storage.foldername(name))[2]::uuid
          AND p.seller_id = (storage.foldername(name))[1]::uuid
      )
    )
  )
);

CREATE POLICY store_product_images_bucket_update
ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'store-product-images'
  AND (
    (SELECT public.store_is_admin())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND (storage.foldername(name))[2] IS NOT NULL
      AND (SELECT public.store_is_approved_seller(
        (storage.foldername(name))[1]::uuid
      ))
      AND EXISTS (
        SELECT 1
        FROM public.store_products p
        WHERE p.id = (storage.foldername(name))[2]::uuid
          AND p.seller_id = (storage.foldername(name))[1]::uuid
      )
    )
  )
)
WITH CHECK (
  bucket_id = 'store-product-images'
  AND (
    (SELECT public.store_is_admin())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND (storage.foldername(name))[2] IS NOT NULL
      AND (SELECT public.store_is_approved_seller(
        (storage.foldername(name))[1]::uuid
      ))
      AND EXISTS (
        SELECT 1
        FROM public.store_products p
        WHERE p.id = (storage.foldername(name))[2]::uuid
          AND p.seller_id = (storage.foldername(name))[1]::uuid
      )
    )
  )
);

CREATE POLICY store_product_images_bucket_delete
ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'store-product-images'
  AND (
    (SELECT public.store_is_admin())
    OR (
      (storage.foldername(name))[1] IS NOT NULL
      AND (storage.foldername(name))[2] IS NOT NULL
      AND (SELECT public.store_is_approved_seller(
        (storage.foldername(name))[1]::uuid
      ))
      AND EXISTS (
        SELECT 1
        FROM public.store_products p
        WHERE p.id = (storage.foldername(name))[2]::uuid
          AND p.seller_id = (storage.foldername(name))[1]::uuid
      )
    )
  )
);

-- =========================================================
-- Grants: RLS still controls which rows can be accessed.
-- =========================================================

GRANT SELECT ON public.store_categories,
  public.store_products,
  public.store_product_images
TO anon, authenticated;

-- Seller application/contact records are private.
GRANT SELECT ON public.store_sellers
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.store_settings,
   public.store_categories,
   public.store_sellers,
   public.store_products,
   public.store_product_images
TO authenticated;

GRANT EXECUTE ON FUNCTION public.store_is_admin()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.store_is_approved_seller(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.store_is_product_owner(uuid)
TO authenticated;

COMMIT;
