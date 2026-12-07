import { NextResponse } from 'next/server'

// O gráfico de preço usa candles de mercado em TEMPO REAL da Binance,
// não do back-end/Supabase. A Binance oferece o endpoint público de klines
// (sem auth): /api/v3/klines?symbol=BTCUSDT&interval=...&limit=...
//
// IMPORTANTE: o host principal `api.binance.com` está restrito geograficamente
// em alguns países. O host público de DADOS `data-api.binance.vision` serve os
// mesmos endpoints públicos sem restrição geográfica e sem auth, e é o
// recomendado pela Binance para dados de mercado. Usamos ele como primário
// e tentamos fallbacks caso fique indisponível.
const BINANCE_HOSTS = [
  'https://data-api.binance.vision', // público global, sem geo-restrição
  'https://api.binance.com',
  'https://api1.binance.com',
  'https://api2.binance.com',
]

// Cada range do selector mapeia para um intervalo válido da Binance.
const RANGE_TO_INTERVAL: Record<string, string> = {
  '1H': '1h',
  '4H': '4h',
  '24H': '1d',
  '7D': '1w',
  '30D': '1M',
}
// Candles exibidos por range (limite da Binance é 1000; usamos valores
// pequenos para gráficos legíveis e evitar limites de rate).
const RANGE_LIMIT: Record<string, number> = {
  '1H': 48,   // ~2 dias de candles 1h
  '4H': 48,   // ~8 dias de candles 4h
  '24H': 30,  // ~30 dias de candles diários
  '7D': 52,   // ~1 ano de candles semanais
  '30D': 24,  // ~2 anos de candles mensais
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const range = url.searchParams.get('range') ?? '1H'
  const interval = RANGE_TO_INTERVAL[range] ?? '1h'
  const limit = RANGE_LIMIT[range] ?? 48
  const showDate = range === '24H' || range === '7D' || range === '30D'

  const endpoint = `/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`

  // Tenta cada host sequencialmente até obter resposta válida.
  let klines: any[] | null = null
  let lastError = ''
  for (const host of BINANCE_HOSTS) {
    try {
      const res = await fetch(`${host}${endpoint}`, {
        headers: { 'User-Agent': 'AracBot-Page' },
        // cache curto só no edge, a resposta ainda é dinâmica
        cache: 'no-store',
      })
      if (!res.ok) {
        lastError = `${host} HTTP ${res.status}`
        continue
      }
      const data = await res.json()
      if (Array.isArray(data) && data.length > 0) {
        klines = data
        break
      }
      lastError = `${host} sem candles`
    } catch (err) {
      lastError = `${host} ${String(err)}`
    }
  }

  if (!klines) {
    return NextResponse.json(
      { error: 'Falha ao buscar candles da Binance', detail: lastError, range, interval },
      { status: 502 },
    )
  }

  // Klines da Binance: [openTime, open, high, low, close, volume, closeTime, ...]
  const rows = klines.map((k) => ({
    timestamp: new Date(Number(k[0])).toISOString(),
    time: showDate
      ? new Date(Number(k[0])).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      : new Date(Number(k[0])).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  })).reverse() // mais antigo -> mais recente (eixo X crescente)

  const latest = rows.at(-1)
  const first = rows[0]
  const change =
    first && latest && Number(first.close) !== 0
      ? ((Number(latest.close) - Number(first.close)) / Number(first.close)) * 100
      : null

  return NextResponse.json({
    range,
    interval,
    chart: rows.map((row) => ({ time: row.time, price: row.close })),
    market: {
      price: latest ? latest.close : null,
      change,
      volume: latest ? latest.volume : null,
      symbol: 'BTCUSDT',
      timeframe: interval,
      updatedAt: latest?.timestamp ?? null,
    },
  })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
