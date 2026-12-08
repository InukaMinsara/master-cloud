-- MASTER PLAY: Supabase PostgreSQL Schema with Strict Row-Level Security (RLS)
-- Safe to run against an existing MASTER CLOUD Supabase project.

CREATE TABLE IF NOT EXISTS public.play_playlists (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  artwork_url TEXT,
  tracks JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.play_favorites (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  track_data JSONB NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS public.play_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  track_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  track_data JSONB NOT NULL,
  position_sec DOUBLE PRECISION DEFAULT 0,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.play_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  visualizer_mode TEXT NOT NULL DEFAULT 'bars',
  visualizer_sensitivity DOUBLE PRECISION NOT NULL DEFAULT 1.15,
  eq_preset TEXT NOT NULL DEFAULT 'flat',
  enable_cors_relay BOOLEAN NOT NULL DEFAULT TRUE,
  enable_youtube BOOLEAN NOT NULL DEFAULT TRUE,
  volume DOUBLE PRECISION NOT NULL DEFAULT 0.85,
  playback_rate DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.play_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.play_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.play_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.play_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "play_playlists_owner_all" ON public.play_playlists;
CREATE POLICY "play_playlists_owner_all" ON public.play_playlists
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "play_favorites_owner_all" ON public.play_favorites;
CREATE POLICY "play_favorites_owner_all" ON public.play_favorites
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "play_history_owner_all" ON public.play_history;
CREATE POLICY "play_history_owner_all" ON public.play_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "play_preferences_owner_all" ON public.play_preferences;
CREATE POLICY "play_preferences_owner_all" ON public.play_preferences
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
