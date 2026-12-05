import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

// Next.js 16 renomeou o file convention `middleware` para `proxy`.
// O `proxy` roda antes de cada rota; por isso precisa ser tolerante a
// variáveis de ambiente ausentes — caso contrário derruba a página com 500.
export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'] }
