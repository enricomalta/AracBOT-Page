import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY

  // Se as env não estão configuradas, não criamos o cliente — os routes
  // devem tratar isso e retornar um erro estruturado (não um 500 bruto).
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Variáveis SUPABASE_URL e SUPABASE_ANON_KEY não configuradas no ambiente.')
  }

  const cookieStore = await cookies()
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll() },
      setAll(cookiesToSet) {
        try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) } catch {}
      },
    },
  })
}
