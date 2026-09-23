import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const empty = { chart: [], indicators: [], patterns: [], predictions: [], signals: [], executions: [], performance: [], risk: [], accuracy: [], market: {} }

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const [prices, detected, collected, recipes, runs] = await Promise.all([
    supabase.from('price_history').select('timestamp,symbol,timeframe,open,high,low,close,volume').eq('symbol', 'BTCUSDT').order('timestamp', { ascending: false }).limit(200),
    supabase.from('patterns_detected').select('timestamp,pattern_name,signal_type,confidence,combined_confidence,prediction,timeframe,status,result,profit_loss').order('timestamp', { ascending: false }).limit(50),
    supabase.from('collected_signals').select('timestamp,pattern,confidence,signal,price,market_data').order('timestamp', { ascending: false }).limit(50),
    supabase.from('ml_recipe_runs').select('created_at,symbol,timeframe,total_predictions,accuracy').order('created_at', { ascending: false }).limit(50),
    supabase.from('analysis_runs').select('started_at,finished_at,status,summary,error').order('started_at', { ascending: false }).limit(50),
  ])

  const errors = [prices, detected, collected, recipes, runs].find((result) => result.error)
  if (errors?.error) return NextResponse.json({ error: 'Falha ao consultar dados do AracBot' }, { status: 500 })
  const priceRows = [...(prices.data ?? [])].reverse()
  const latest = priceRows.at(-1)
  const previous = priceRows.at(-2)
  const change = latest && previous ? ((Number(latest.close) - Number(previous.close)) / Number(previous.close)) * 100 : 0

  return NextResponse.json({
    ...empty,
    chart: priceRows.map((row) => ({ time: new Date(row.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), price: Number(row.close) })),
    market: { price: latest ? Number(latest.close) : null, change, volume: latest ? Number(latest.volume) : null, symbol: latest?.symbol ?? 'BTCUSDT', timeframe: latest?.timeframe ?? '1m' },
    patterns: (detected.data ?? []).map((row) => [row.pattern_name, row.timeframe, row.prediction, `${Number(row.combined_confidence || row.confidence).toFixed(1)}%`, new Date(row.timestamp).toLocaleString('pt-BR'), row.status]),
    signals: (collected.data ?? []).map((row) => [new Date(row.timestamp).toLocaleString('pt-BR'), 'BTCUSDT', row.signal, `${Number(row.confidence).toFixed(1)}%`, `$${Number(row.price).toLocaleString('en-US')}`, row.pattern, 'AracBot', 'Active']),
    performance: (recipes.data ?? []).map((row) => ['ML Recipe', row.timeframe, String(row.total_predictions), `${Number(row.accuracy).toFixed(1)}%`, '—', new Date(row.created_at).toLocaleString('pt-BR')]),
    executions: (runs.data ?? []).map((row) => [new Date(row.started_at).toLocaleString('pt-BR'), row.status, row.finished_at ? 'Concluído' : 'Em execução', 'Supabase', '—', '—', row.error ?? 'Nenhum']),
  })
}
