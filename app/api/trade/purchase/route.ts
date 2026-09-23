import { createHmac } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

function number(value: unknown, name: string) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`${name} inválido`)
  return parsed
}

async function placeBinanceBuy(symbol: string, quantity: number) {
  const apiKey = process.env.BINANCE_API_KEY
  const secret = process.env.BINANCE_API_SECRET
  if (!apiKey || !secret) throw new Error('Credenciais de execução não configuradas')
  const base = process.env.USE_BINANCE_DEMO === 'true' ? 'https://demo-api.binance.com' : 'https://api.binance.com'
  const params = new URLSearchParams({ symbol, side: 'BUY', type: 'MARKET', quantity: String(quantity), recvWindow: '5000', timestamp: String(Date.now()) })
  params.set('signature', createHmac('sha256', secret).update(params.toString()).digest('hex'))
  const response = await fetch(`${base}/api/v3/order?${params}`, { method: 'POST', headers: { 'X-MBX-APIKEY': apiKey }, cache: 'no-store' })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(String(body.msg ?? 'A corretora recusou a ordem'))
  return body
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  if (process.env.ENABLE_LIVE_TRADING !== 'true') return NextResponse.json({ error: 'Execução desabilitada pelo backend' }, { status: 409 })

  const body = await request.json().catch(() => null)
  const suggestionId = Number(body?.suggestionId)
  if (!Number.isInteger(suggestionId) || suggestionId <= 0) return NextResponse.json({ error: 'Sugestão inválida' }, { status: 400 })

  const admin = createAdminClient()
  const { data: suggestion, error } = await admin.from('trade_suggestions').select('id,symbol,pattern,entry_price,position_size,quantity,stop_loss,take_profit,status,expires_at').eq('id', suggestionId).single()
  if (error || !suggestion) return NextResponse.json({ error: 'Sugestão não encontrada' }, { status: 404 })
  if (suggestion.status !== 'pending' || new Date(suggestion.expires_at).getTime() <= Date.now()) return NextResponse.json({ error: 'Sugestão expirada ou já processada' }, { status: 409 })

  const quantity = number(suggestion.quantity, 'quantity')
  const { data: claimed, error: claimError } = await admin.from('trade_suggestions').update({ status: 'approval_in_progress', approved_by: user.id }).eq('id', suggestionId).eq('status', 'pending').select('id').maybeSingle()
  if (claimError || !claimed) return NextResponse.json({ error: 'Sugestão já está sendo processada' }, { status: 409 })

  try {
    const order = await placeBinanceBuy(String(suggestion.symbol).replace('/', '').toUpperCase(), quantity)
    const { data: position, error: positionError } = await admin.from('positions').insert({ suggestion_id: suggestion.id, symbol: suggestion.symbol, pattern: suggestion.pattern, entry_price: suggestion.entry_price, quantity, position_size: suggestion.position_size, stop_loss: suggestion.stop_loss, take_profit: suggestion.take_profit, buy_order_id: String(order.orderId), approved_by: user.id }).select('id,symbol,quantity,status,created_at').single()
    if (positionError) throw positionError
    await admin.from('trade_suggestions').update({ status: 'approved', approved_at: new Date().toISOString(), approved_by: user.id, execution_error: null }).eq('id', suggestion.id)
    return NextResponse.json({ position, orderId: order.orderId })
  } catch (cause) {
    await admin.from('trade_suggestions').update({ status: 'pending', execution_error: cause instanceof Error ? cause.message : 'Falha na execução' }).eq('id', suggestion.id).eq('status', 'approval_in_progress')
    return NextResponse.json({ error: 'A compra não foi executada' }, { status: 502 })
  }
}
