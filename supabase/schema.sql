-- Run this in your Supabase SQL Editor to create the POS storage table.
create table if not exists public.pos_store (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.pos_store enable row level security;

-- Allow read/write access for the POS app (adjust for auth if you add login later)
create policy "Allow public read/write on pos_store"
  on public.pos_store
  for all
  using (true)
  with check (true);
