create extension if not exists "pgcrypto";

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'solo', 'pro')),
  status text not null default 'active' check (status in ('active', 'past_due', 'cancelled')),
  minutes_quota integer not null default 45,
  minutes_used integer not null default 0,
  paystack_customer_code text,
  paystack_subscription_code text unique,
  paystack_email_token text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled Client Call',
  discipline text not null default 'brand' check (discipline in ('brand', 'web', 'campaign', 'motion')),
  status text not null default 'uploading' check (status in ('uploading', 'queued', 'transcribing', 'synthesizing', 'ready', 'failed')),
  error_message text,
  r2_object_key text not null,
  duration_seconds integer default 0,
  transcript_json jsonb,
  brief_json jsonb,
  studio_branding jsonb,
  share_token text unique default encode(gen_random_bytes(12), 'hex'),
  is_public boolean not null default false,
  client_signed_off_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.subscriptions (user_id, email, plan_tier, minutes_quota)
  values (new.id, new.email, 'free', 45)
  on conflict (user_id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.reserve_audio_minutes(p_user_id uuid, p_minutes integer)
returns boolean as $$
declare
  rows_updated integer;
begin
  update public.subscriptions
  set minutes_used = minutes_used + p_minutes,
      updated_at = now()
  where user_id = p_user_id
    and status = 'active'
    and (minutes_used + p_minutes) <= minutes_quota;

  get diagnostics rows_updated = row_count;
  return rows_updated > 0;
end;
$$ language plpgsql security definer;

create or replace function public.refund_audio_minutes(p_user_id uuid, p_minutes integer)
returns void as $$
begin
  update public.subscriptions
  set minutes_used = greatest(0, minutes_used - p_minutes),
      updated_at = now()
  where user_id = p_user_id;
end;
$$ language plpgsql security definer;

alter table public.subscriptions enable row level security;
alter table public.briefs enable row level security;

drop policy if exists "Users view own subscription" on public.subscriptions;
create policy "Users view own subscription" on public.subscriptions for select using (auth.uid() = user_id);

drop policy if exists "Users manage own briefs" on public.briefs;
create policy "Users manage own briefs" on public.briefs for all using (auth.uid() = user_id);

drop policy if exists "Public shared briefs readable" on public.briefs;
create policy "Public shared briefs readable" on public.briefs for select using (is_public = true);

insert into storage.buckets (id, name, public)
values ('briefcraft-audio', 'briefcraft-audio', false)
on conflict (id) do nothing;

drop policy if exists "Authenticated users can upload audio" on storage.objects;
create policy "Authenticated users can upload audio"
on storage.objects for insert to authenticated
with check (bucket_id = 'briefcraft-audio');