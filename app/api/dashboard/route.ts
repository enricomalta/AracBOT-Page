import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const empty = { chart: [], indicators: [], patterns: [], predictions: [], signals: [], executions: [], performance: [], risk: [], accuracy: [], market: {}, currentSignal: null, lastRun: null }

// O selector 1H/4H/24H/7D/30D define a GRANULAÇÃO do candle exibido no gráfico,
// não uma janela de tempo rolante. Cada opção mapeia para o valor de `timeframe`
// armazenado em price_history.
const RANGE_TO_TIMEFRAME: Record<string, string> = {
  '1H': '1h',
  '4H': '4h',
  '24H': '24h',
  '7D': '7d',
  '30D': '30d',
}
// Quantidade de candles de 1h necessários para um lote de cada range
// (4h = 4 candles de 1h, 24h = 24, 7d = 168, 30d = 720). Usado para agregar
// candles de 1h quando o Supabase não tem candles na granulação solicitada.
const RANGE_CANDLES_PER_LOT: Record<string, number> = {
  '1H': 1,
  '4H': 4,
  '24H': 24,
  '7D': 168,
  '30D': 720,
}
// Candles de 1h suficientes para agregar ranges longos (30D = 720 por lote).
// 2000 cobre ~83 dias de candles 1h, permitindo vários lotes para 30D/7D/24H/4H.
const BASE_LIMIT = 2000

// Agrega candles de 1h (mais finos) em lotes do size do timeframe, produzindo
// candles OHLC da granulação solicitada. Se não houver dados na granulação
// pedida, o frontend recebe candles agregados e o gráfico não fica vazio.
function aggregateCandles(rows: any[], candlesPerLote: number) {
  if (candlesPerLote <= 1) return rows
  const asc = [...rows].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
  const lots: any[] = []
  for (let i = 0; i < asc.length; i += candlesPerLote) {
    const slice = asc.slice(i, i + candlesPerLote)
    const closes = slice.map((r) => Number(r.close))
    lots.push({
      timestamp: slice[slice.length - 1].timestamp,
      symbol: slice[0].symbol,
      timeframe: 'aggregated',
      open: Number(slice[0].open),
      high: Math.max(...slice.map((r) => Number(r.high))),
      low: Math.min(...slice.map((r) => Number(r.low))),
      close: closes[closes.length - 1],
      volume: slice.reduce((sum, r) => sum + Number(r.volume || 0), 0),
    })
  }
  return lots
}

export async function GET(request: Request) {
  let supabase
  try {
    supabase = await createClient()
  } catch {
    return NextResponse.json({ error: 'Supabase não configurado no ambiente. Verifique as variáveis SUPABASE_URL e SUPABASE_ANON_KEY.' }, { status: 503 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  // range opcional via query string (?range=24H); padrão 1H.
  const url = new URL(request.url)
  const range = url.searchParams.get('range') ?? '1H'
  const timeframe = RANGE_TO_TIMEFRAME[range] ?? RANGE_TO_TIMEFRAME['1H']
  const candlesPerLote = RANGE_CANDLES_PER_LOT[range] ?? 1
  // Label do eixo X: horário para candles intra-dia; data para candles diários/semanais/mensais.
  const showDate = range === '24H' || range === '7D' || range === '30D'

  let prices, detected, collected, recipes, predictions, runs, suggestions, positions
  let basePrices
  try {
    // Busca os candles da granulação solicitada E os de 1h (para agregação se necessário).
    const [pricesRes, baseRes, detected, collected, recipes, predictions, runs, suggestions, positions] = await Promise.all([
      supabase.from('price_history').select('timestamp,symbol,timeframe,open,high,low,close,volume').eq('symbol', 'BTCUSDT').eq('timeframe', timeframe).order('timestamp', { ascending: false }).limit(CHART_LIMIT),
      supabase.from('price_history').select('timestamp,symbol,timeframe,open,high,low,close,volume').eq('symbol', 'BTCUSDT').eq('timeframe', '1h').order('timestamp', { ascending: false }).limit(BASE_LIMIT),
      supabase.from('patterns_detected').select('timestamp,pattern_name,signal_type,confidence,combined_confidence,prediction,timeframe,status,result,profit_loss,price_detection').order('timestamp', { ascending: false }).limit(50),
      supabase.from('collected_signals').select('timestamp,pattern,confidence,signal,price,market_data').order('timestamp', { ascending: false }).limit(50),
      supabase.from('ml_recipe_runs').select('created_at,symbol,timeframe,total_predictions,accuracy').order('created_at', { ascending: false }).limit(50),
      supabase.from('ml_recipe_predictions').select('timestamp,predicted_direction,actual_direction,confidence,was_correct').order('timestamp', { ascending: false }).limit(50),
      supabase.from('analysis_runs').select('started_at,finished_at,status,summary,error').order('started_at', { ascending: false }).limit(50),
      supabase.from('trade_suggestions').select('id,symbol,pattern,confidence,entry_price,position_size,quantity,stop_loss,take_profit,status,expires_at').order('created_at', { ascending: false }).limit(20),
      supabase.from('positions').select('id,symbol,pattern,entry_price,exit_price,quantity,position_size,status,profit_loss,created_at,closed_at').order('created_at', { ascending: false }).limit(20),
    ])
    prices = pricesRes
    basePrices = baseRes
  } catch (err) {
    return NextResponse.json({ error: 'Falha ao consultar dados do AracBot', detail: String(err) }, { status: 502 })
  }

  // Verificação de erro nas consultas (inclui preços da granulação e de 1h).
  const results = [prices, basePrices, detected, collected, recipes, predictions, runs, suggestions, positions]
  const failed = results.find((result) => result.error)
  if (failed?.error) {
    const detail = Array.isArray(results) ? JSON.stringify(failed.error) : ''
    return NextResponse.json({ error: 'Falha ao consultar dados do AracBot', detail }, { status: 502 })
  }

  // Se o timeframe solicitado não tem candles, agrega os de 1h para essa granulação.
  let priceRowsData = (prices.data ?? [])
  if (priceRowsData.length === 0 && (basePrices.data ?? []).length > 0) {
    priceRowsData = aggregateCandles(basePrices.data, candlesPerLote)
  }

  const priceRows = [...priceRowsData].reverse()
  const latest = priceRows.at(-1)
  const previous = priceRows.at(-2)
  const change = latest && previous && Number(previous.close) !== 0 ? ((Number(latest.close) - Number(previous.close)) / Number(previous.close)) * 100 : null
  const latestSignal = collected.data?.[0] ?? null
  const latestPattern = detected.data?.[0] ?? null
  const latestRun = runs.data?.[0] ?? null
  const latestRecipe = recipes.data?.[0] ?? null

  return NextResponse.json({
    ...empty,
    chart: priceRows.map((row) => {
      const time = showDate
        ? new Date(row.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        : new Date(row.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      return { time, price: Number(row.close) }
    }),
    market: { price: latest ? Number(latest.close) : null, change, volume: latest ? Number(latest.volume) : null, symbol: latest?.symbol ?? 'BTCUSDT', timeframe: timeframe, updatedAt: latest?.timestamp ?? null },
    indicators: latest ? [['Open', Number(latest.open).toFixed(2), 'Live', 'positive'], ['High', Number(latest.high).toFixed(2), 'Live', 'positive'], ['Low', Number(latest.low).toFixed(2), 'Live', 'neutral'], ['Volume', Number(latest.volume).toLocaleString('en-US'), 'Live', 'positive']] : [],
    currentSignal: latestSignal ? { signal: latestSignal.signal, confidence: Number(latestSignal.confidence), pattern: latestSignal.pattern, price: Number(latestSignal.price), timestamp: latestSignal.timestamp } : latestPattern ? { signal: latestPattern.prediction, confidence: Number(latestPattern.combined_confidence || latestPattern.confidence), pattern: latestPattern.pattern_name, price: Number(latestPattern.price_detection), timestamp: latestPattern.timestamp } : null,
    lastRun: latestRun,
    predictions: (predictions.data ?? []).map((row) => [new Date(row.timestamp).toLocaleString('pt-BR'), latest?.timeframe ?? '1m', latest ? `$${Number(latest.close).toLocaleString('en-US')}` : '—', row.predicted_direction, '—', `${Number(row.confidence).toFixed(1)}%`, row.actual_direction ?? '—', row.was_correct === null ? '—' : row.was_correct ? 'Acerto' : 'Erro', '—', row.was_correct === null ? 'Pending' : 'Validated']),
    patterns: (detected.data ?? []).map((row) => [row.pattern_name, row.timeframe, row.prediction, `${Number(row.combined_confidence || row.confidence).toFixed(1)}%`, new Date(row.timestamp).toLocaleString('pt-BR'), row.status]),
    signals: (collected.data ?? []).map((row) => [new Date(row.timestamp).toLocaleString('pt-BR'), row.pattern, row.signal, `${Number(row.confidence).toFixed(1)}%`, `$${Number(row.price).toLocaleString('en-US')}`, row.pattern, 'AracBot', 'Active']),
    performance: (recipes.data ?? []).map((row) => ['ML Recipe', row.timeframe, String(row.total_predictions), `${Number(row.accuracy).toFixed(1)}%`, '—', new Date(row.created_at).toLocaleString('pt-BR')]),
    executions: (runs.data ?? []).map((row) => [new Date(row.started_at).toLocaleString('pt-BR'), row.status, row.finished_at ? 'Concluído' : 'Em execução', 'Supabase', '—', '—', row.error ?? 'Nenhum']),
    risk: (positions.data ?? []).map((row) => [row.symbol, `${row.status} · ${row.quantity}`]),
    accuracy: (recipes.data ?? []).map((row) => ({ day: new Date(row.created_at).toLocaleDateString('pt-BR'), value: Number(row.accuracy) })),
    suggestions: suggestions.data ?? [],
    positions: positions.data ?? [],
    recipe: latestRecipe,
  })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
