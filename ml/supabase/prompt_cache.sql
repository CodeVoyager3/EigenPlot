-- Supabase Free Tier Semantic & Fuzzy Prompt Cache for EigenPlot
-- Run this once in the Supabase SQL Editor.
-- Enables ~15ms cache hits for common natural-language math prompts without waking Render.

create extension if not exists pg_trgm;
create extension if not exists vector;

create table if not exists public.prompt_cache (
  id uuid primary key default gen_random_uuid(),
  prompt text not null,
  normalized_prompt text not null unique,
  equations jsonb not null,
  summary text not null default '',
  embedding vector(384),
  hit_count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Fast fuzzy text lookup (works immediately with zero embedding API calls)
create index if not exists prompt_cache_trgm_idx
  on public.prompt_cache
  using gin (normalized_prompt gin_trgm_ops);

-- Optional semantic vector lookup if you populate `embedding` via Supabase gte-small
create index if not exists prompt_cache_embedding_idx
  on public.prompt_cache
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 50);

create or replace function public.match_prompt_cache_fuzzy(
  query_text text,
  min_similarity real default 0.72
)
returns table (
  id uuid,
  equations jsonb,
  summary text,
  similarity real
)
language sql
stable
as $$
  select
    pc.id,
    pc.equations,
    pc.summary,
    similarity(pc.normalized_prompt, lower(trim(query_text))) as similarity
  from public.prompt_cache pc
  where similarity(pc.normalized_prompt, lower(trim(query_text))) >= min_similarity
  order by similarity desc
  limit 1;
$$;
