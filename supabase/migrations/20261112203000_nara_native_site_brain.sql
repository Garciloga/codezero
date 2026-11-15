-- Nara Native Site Brain: public Garciloga website evidence only.
-- No external LLM provider, authenticated pages or tenant records.

CREATE TABLE IF NOT EXISTS public.nara_site_pages (
  url text PRIMARY KEY,
  title text NOT NULL,
  page_text text NOT NULL,
  search_text text NOT NULL,
  content_sha256 text NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_changed_at timestamptz NOT NULL DEFAULT now(),
  last_checked_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nara_site_pages_origin
    CHECK (url ~ '^https://garciloga[.]com(/[^?#]*)?$'),
  CONSTRAINT nara_site_pages_search_size
    CHECK (char_length(search_text) BETWEEN 40 AND 40000),
  CONSTRAINT nara_site_pages_body_size
    CHECK (char_length(page_text) BETWEEN 80 AND 24000),
  CONSTRAINT nara_site_pages_title_size
    CHECK (char_length(title) BETWEEN 1 AND 180),
  CONSTRAINT nara_site_pages_hash
    CHECK (content_sha256 ~ '^[0-9a-f]{64}$')
);

ALTER TABLE public.nara_site_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nara_site_pages FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.nara_site_pages TO service_role;

CREATE INDEX IF NOT EXISTS nara_site_pages_search_idx
  ON public.nara_site_pages
  USING gin (to_tsvector('simple', search_text));

-- SECURITY INVOKER: even if callable by a role with access, the function
-- cannot elevate privileges. Execute is explicitly limited to service_role.
CREATE OR REPLACE FUNCTION public.nara_site_search(
  p_terms text[],
  p_limit integer DEFAULT 40
)
RETURNS TABLE(
  source_url text,
  source_title text,
  source_text text,
  source_checked_at timestamptz
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  WITH safe_queries AS MATERIALIZED (
    SELECT DISTINCT
      CASE
        WHEN t.term ~ '^[a-z0-9]{3,40}$'
        THEN to_tsquery('simple', t.term || ':*')
        ELSE NULL::tsquery
      END AS query
    FROM unnest(p_terms) AS t(term)
  )
  SELECT p.url, p.title, p.page_text, p.last_checked_at
  FROM public.nara_site_pages AS p
  WHERE p_terms IS NOT NULL
    AND cardinality(p_terms) BETWEEN 1 AND 20
    AND p.last_checked_at >= now() - interval '30 days'
    AND EXISTS (
      SELECT 1
      FROM safe_queries AS q
      WHERE q.query IS NOT NULL
        AND to_tsvector('simple', p.search_text) @@ q.query
    )
  ORDER BY (
    SELECT count(*)
    FROM safe_queries AS q
    WHERE q.query IS NOT NULL
      AND to_tsvector('simple', p.search_text) @@ q.query
  ) DESC, p.last_checked_at DESC, p.url
  LIMIT least(greatest(coalesce(p_limit, 40), 1), 40);
$$;

REVOKE ALL ON FUNCTION public.nara_site_search(text[], integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nara_site_search(text[], integer)
  TO service_role;

COMMENT ON TABLE public.nara_site_pages IS
  'Public Garciloga website evidence only. This is NOT neural model weights and excludes tenant data.';
