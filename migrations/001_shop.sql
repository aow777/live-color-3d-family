create table if not exists shop_config (
  name text primary key,
  value jsonb not null
);

create table if not exists shop_files (
  id text primary key,
  bytes bytea not null
);

create table if not exists uploads (
  id text primary key,
  name text not null,
  kind text not null,
  created_at timestamptz not null default now(),
  bytes bytea not null
);

create table if not exists drafts (
  id text primary key,
  created_at timestamptz not null,
  data jsonb not null
);

create table if not exists orders (
  id text primary key,
  created_at timestamptz not null,
  data jsonb not null
);
