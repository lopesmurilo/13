import { createClient } from '@supabase/supabase-js';

export const BUCKET_NAME = 'fotos-camera';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

const hasPlaceholderValues =
  supabaseUrl.includes('seu-projeto.supabase.co') ||
  supabaseAnonKey.includes('sua-chave-anon-publica-aqui');

export const isSupabaseConfigured =
  Boolean(supabaseUrl && supabaseAnonKey) &&
  !hasPlaceholderValues &&
  /^https?:\/\//i.test(supabaseUrl);

/**
 * Cliente Supabase inicializado apenas quando as variáveis de ambiente
 * VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY estão configuradas.
 */
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
