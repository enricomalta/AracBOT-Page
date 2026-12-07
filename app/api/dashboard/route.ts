import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { fetchBinanceTicker } from '@/lib/market'

const empty = { chart: [], indicators: [], patterns: [], predictions: [], signals: [], executions: [], performance: [], risk: [], accuracy: [], market: {}, currentSignal: null, lastRun: null }

// O selector 1H/4H/24H/7D/30D define a GRANULAÇÃO do candle exibido no gráfico,
// não uma janela de tempo rolante. Cada opção mapeia para o valor de `timeframe`
// armazenado em price_history. (Mantido para compatibilidade com o schema do
// Supabase; o gráfico em tempo real agora usa /api/market/klines da Binance.)
const RANGE_TO_TIMEFRAME: Record<string, string> = {
  '1H': '1h',
  '4H': '4h',
  '24H': '24h',
  '7D': '7d',
  '30D': '30d',
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const range = url.searchParams.get('range') ?? '1H'
  const timeframe = RANGE_TO_TIMEFRAME[range] ?? RANGE_TO_TIMEFRAME['1H']

  // 1) Dados de MERÇADO em tempo real da Binance — são a fonte principal de
  //    preço/variação/volume para os cards e o market overview. Funcionam
  //    independente do Supabase.
  const binanceMarket = await fetchBinanceTicker('BTCUSDT')
  const market = binanceMarket
    ? {
        price: binanceMarket.price,
        change: binanceMarket.change,
        volume: binanceMarket.volume,
        symbol: binanceMarket.symbol,
        timeframe: binanceMarket.timeframe,
        updatedAt: binanceMarket.updatedAt,
      }
    : { price: null, change: null, volume: null, symbol: 'BTCUSDT', timeframe: '1d', updatedAt: null }

  // 2) Dados do BOT (sinais, previsões, histórico, posições) do Supabase.
  //    Se o Supabase não estiver configurado ou não tiver dados, a página
  //    segue funcionando com os dados de mercado da Binance acima.
  let supabase = null
  try {
    supabase = await createClient()
  } catch {
    supabase = null
  }

  let user = null
  if (supabase) {
    try {
      const { data: { user: u } } = await supabase.auth.getUser()
      user = u
    } catch {
      user = null
    }
  }

  // Sem cliente Supabase ou sem sessão: retorna dados de mercado da Binance
  // e dados vazios do bot — a página não é bloqueada.
  if (!supabase || !user) {
    return NextResponse.json({
      ...empty,
      market,
      // indica que os dados do bot não estão disponíveis, mas o mercado está.
      lastRun: null,
    })
  }

  // Consultas do Supabase. Cada uma é tolerante a falhas/vazio.
  const [pricesRes, detected, collected, recipes, predictions, runs, suggestions, positions] = await Promise.allSettled([
    supabase.from('price_history').select('timestamp,symbol,timeframe,open,high,low,close,volume').eq('symbol', 'BTCUSDT').eq('timeframe', timeframe).order('timestamp', { ascending: false }).limit(200),
    supabase.from('patterns_detected').select('timestamp,pattern_name,signal_type,confidence,combined_confidence,prediction,timeframe,status,result,profit_loss,price_detection').order('timestamp', { ascending: false }).limit(50),
    supabase.from('collected_signals').select('timestamp,pattern,confidence,signal,price,market_data').order('timestamp', { ascending: false }).limit(50),
    supabase.from('ml_recipe_runs').select('created_at,symbol,timeframe,total_predictions,accuracy').order('created_at', { ascending: false }).limit(50),
    supabase.from('ml_recipe_predictions').select('timestamp,predicted_direction,actual_direction,confidence,was_correct').order('timestamp', { ascending: false }).limit(50),
    supabase.from('analysis_runs').select('started_at,finished_at,status,summary,error').order('started_at', { ascending: false }).limit(50),
    supabase.from('trade_suggestions').select('id,symbol,pattern,confidence,entry_price,position_size,quantity,stop_loss,take_profit,status,expires_at').order('created_at', { ascending: false }).limit(20),
    supabase.from('positions').select('id,symbol,pattern,entry_price,exit_price,quantity,position_size,status,profit_loss,created_at,closed_at').order('created_at', { ascending: false }).limit(20),
  ])

  const ok = (r: PromiseSettledResult<any>) => r.status === 'fulfilled' && r.value
  const prices = ok(pricesRes)
  const detectedData = ok(detected)
  const collectedData = ok(collected)
  const recipesData = ok(recipes)
  const predictionsData = ok(predictions)
  const runsData = ok(runs)
  const suggestionsData = ok(suggestions)
  const positionsData = ok(positions)

  // Candles do Supabase (se houver) para o campo `chart` do dashboard.
  // O gráfico principal usa /api/market/klines; este chart é mantido para
  // compatibilidade com rotas secundárias.
  const priceRows = [...(prices?.data ?? [])].reverse()
  const latest = priceRows.at(-1)

  const latestSignal = collectedData?.data?.[0] ?? null
  const latestPattern = detectedData?.data?.[0] ?? null
  const latestRun = runsData?.data?.[0] ?? null

  return NextResponse.json({
    ...empty,
    chart: priceRows.map((row: any) => ({
      time: new Date(row.timestamp).toLocaleString('pt-BR'),
      price: Number(row.close),
    })),
    // mercado sempre da Binance (dados reais em tempo real)
    market,
    indicators: latest
      ? [['Open', Number(latest.open).toFixed(2), 'Live', 'positive'], ['High', Number(latest.high).toFixed(2), 'Live', 'positive'], ['Low', Number(latest.low).toFixed(2), 'Live', 'neutral'], ['Volume', Number(latest.volume).toLocaleString('en-US'), 'Live', 'positive']]
      : [],
    currentSignal: latestSignal
      ? { signal: latestSignal.signal, confidence: Number(latestSignal.confidence), pattern: latestSignal.pattern, price: Number(latestSignal.price), timestamp: latestSignal.timestamp }
      : latestPattern
        ? { signal: latestPattern.prediction, confidence: Number(latestPattern.combined_confidence || latestPattern.confidence), pattern: latestPattern.pattern_name, price: Number(latestPattern.price_detection), timestamp: latestPattern.timestamp }
        : null,
    lastRun: latestRun ?? null,
    predictions: (predictionsData?.data ?? []).map((row: any) => [new Date(row.timestamp).toLocaleString('pt-BR'), timeframe, latest ? `$${Number(latest.close).toLocaleString('en-US')}` : '—', row.predicted_direction, '—', `${Number(row.confidence).toFixed(1)}%`, row.actual_direction ?? '—', row.was_correct === null ? '—' : row.was_correct ? 'Acerto' : 'Erro', '—', row.was_correct === null ? 'Pending' : 'Validated']),
    patterns: (detectedData?.data ?? []).map((row: any) => [row.pattern_name, row.timeframe, row.prediction, `${Number(row.combined_confidence || row.confidence).toFixed(1)}%`, new Date(row.timestamp).toLocaleString('pt-BR'), row.status]),
    signals: (collectedData?.data ?? []).map((row: any) => [new Date(row.timestamp).toLocaleString('pt-BR'), row.pattern, row.signal, `${Number(row.confidence).toFixed(1)}%`, `$${Number(row.price).toLocaleString('en-US')}`, row.pattern, 'AracBot', 'Active']),
    performance: (recipesData?.data ?? []).map((row: any) => ['ML Recipe', row.timeframe, String(row.total_predictions), `${Number(row.accuracy).toFixed(1)}%`, '—', new Date(row.created_at).toLocaleString('pt-BR')]),
    executions: (runsData?.data ?? []).map((row: any) => [new Date(row.started_at).toLocaleString('pt-BR'), row.status, row.finished_at ? 'Concluído' : 'Em execução', 'Supabase', '—', '—', row.error ?? 'Nenhum']),
    risk: (positionsData?.data ?? []).map((row: any) => [row.symbol, `${row.status} · ${row.quantity}`]),
    accuracy: (recipesData?.data ?? []).map((row: any) => ({ day: new Date(row.created_at).toLocaleDateString('pt-BR'), value: Number(row.accuracy) })),
    suggestions: suggestionsData?.data ?? [],
    positions: positionsData?.data ?? [],
  })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
