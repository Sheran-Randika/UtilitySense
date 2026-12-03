-- Optional Supabase Cloud Synchronization Schema for UtilitySense
-- UtilitySense works 100% offline-first using local IndexedDB without this schema.
-- Only run this in your Supabase SQL Editor if enabling multi-device cloud backup.

CREATE TABLE IF NOT EXISTS public.households (
  id TEXT PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'LK',
  currency TEXT NOT NULL DEFAULT 'LKR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Colombo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.household_members_access (
  household_id TEXT NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.household_backups (
  household_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_backups ENABLE ROW LEVEL SECURITY;

-- Row-Level Security: Users may only access their own or shared households
CREATE POLICY "households_owner_access" ON public.households
  FOR ALL USING (
    auth.uid() = owner_id OR EXISTS (
      SELECT 1 FROM public.household_members_access m
      WHERE m.household_id = id AND m.user_id = auth.uid()
    )
  );

CREATE POLICY "household_backups_owner_access" ON public.household_backups
  FOR ALL USING (
    auth.uid() = user_id OR EXISTS (
      SELECT 1 FROM public.household_members_access m
      WHERE m.household_id = household_backups.household_id AND m.user_id = auth.uid()
    )
  );

-- Server-verified Pro Subscription Entitlements
-- IMPORTANT SECURITY RULE: Clients only receive SELECT access to their own subscription.
-- Only trusted payment webhook handlers (Stripe / PayHere / Paddle via service_role) write here.
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'pro', 'family_pro')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'canceled')),
  billing_provider TEXT NOT NULL DEFAULT 'payhere',
  provider_subscription_id TEXT,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "subscriptions_select_own_only" ON public.subscriptions
  FOR SELECT USING (auth.uid() = user_id);
