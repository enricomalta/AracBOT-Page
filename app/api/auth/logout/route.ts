import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST() {
  let supabase
  try {
    supabase = await createClient()
  } catch {
    return NextResponse.json({ ok: true })
  }
  await supabase.auth.signOut()
  return NextResponse.json({ ok: true })
}
