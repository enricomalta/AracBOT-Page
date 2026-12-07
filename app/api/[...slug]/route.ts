import { NextResponse } from 'next/server'

// Catch-all para /api/* não mapeada. Retorna JSON 404 explícito, em vez de
// responder 200/HTML (que mascarava falhas quando este catch-all re-exportava
// o dashboard). Rotas específicas (/api/dashboard, /api/auth/*,
// /api/market/klines, /api/trade/purchase) têm prioridade e não passam por
// aqui.

async function notFound(request: Request) {
  const url = new URL(request.url)
  return NextResponse.json(
    { error: 'Rota de API não encontrada', method: request.method, path: url.pathname },
    { status: 404 },
  )
}

export const GET = notFound
export const POST = notFound
export const PUT = notFound
export const PATCH = notFound
export const DELETE = notFound
export const HEAD = notFound
export const OPTIONS = notFound

export const dynamic = 'force-dynamic'
