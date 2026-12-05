import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  let supabase
  try {
    supabase = await createClient()
  } catch {
    // Sem Supabase configurado — trata como não autenticado.
    return NextResponse.json({ authenticated: false })
  }
  const { data } = await supabase.auth.getUser()
  return NextResponse.json({ authenticated: Boolean(data.user) })
}
