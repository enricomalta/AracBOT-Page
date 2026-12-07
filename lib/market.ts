// Helpers para dados de mercado da Binance, usados pelos API routes do
// frontend (backend Next.js). Centraliza a integração com a Binance para que
// qualquer endpoint (gráfico, dashboard, cards) consuma a mesma fonte de
// dados de mercado em tempo real.
//
// IMPORTANTE: o host principal `api.binance.com` está restrito geograficamente
// em alguns países. O host público de DADOS `data-api.binance.vision` serve os
// mesmos endpoints públicos sem restrição geográfica e sem auth, e é o
// recomendado pela Binance para dados de mercado. Usamos ele como primário
// e tentamos fallbacks caso fique indisponível.

export const BINANCE_HOSTS = [
  'https://data-api.binance.vision', // público global, sem geo-restrição
  'https://api.binance.com',
  'https://api1.binance.com',
  'https://api2.binance.com',
]

export interface BinanceKline {
  time: string
  price: number
}

export interface BinanceMarket {
  price: number | null
  change: number | null
  volume: number | null
  symbol: string
  timeframe: string
  updatedAt: string | null
}

// Busca o ticker 24h da Binance: preço atual, variação % e volume.
// Cada range do selector define a granulação do candle do gráfico; o ticker
// sempre traz a variação de 24h, que é o que os cards de mercado exibem.
export async function fetchBinanceTicker(symbol = 'BTCUSDT'): Promise<BinanceMarket | null> {
  const path = `/api/v3/ticker/24hr?symbol=${symbol}`
  for (const host of BINANCE_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: { 'User-Agent': 'AracBot-Page' },
        cache: 'no-store',
      })
      if (!res.ok) continue
      const data = await res.json()
      if (data && data.price != null) {
        return {
          price: Number(data.price),
          change: data.priceChangePercent != null ? Number(data.priceChangePercent) : null,
          volume: data.volume != null ? Number(data.volume) : null,
          symbol,
          timeframe: '1d',
          updatedAt: data.closeTime ? new Date(Number(data.closeTime)).toISOString() : null,
        }
      }
    } catch {
      // tenta o próximo host
    }
  }
  return null
}

// Busca candles OHLC da Binance para o gráfico.
// Cada range do selector mapeia para um intervalo válido da Binance.
export const RANGE_TO_INTERVAL: Record<string, string> = {
  '1H': '1h',
  '4H': '4h',
  '24H': '1d',
  '7D': '1w',
  '30D': '1M',
}

// Candles exibidos por range (limite da Binance é 1000; usamos valores
// pequenos para gráficos legíveis e evitar limites de rate).
export const RANGE_LIMIT: Record<string, number> = {
  '1H': 48,   // ~2 dias de candles 1h
  '4H': 48,   // ~8 dias de candles 4h
  '24H': 30,  // ~30 dias de candles diários
  '7D': 52,   // ~1 ano de candles semanais
  '30D': 24,  // ~2 anos de candles mensais
}

export async function fetchBinanceKlines(
  range: string,
  symbol = 'BTCUSDT',
): Promise<{ interval: string; chart: BinanceKline[]; market: BinanceMarket } | null> {
  const interval = RANGE_TO_INTERVAL[range] ?? '1h'
  const limit = RANGE_LIMIT[range] ?? 48
  const path = `/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`

  for (const host of BINANCE_HOSTS) {
    try {
      const res = await fetch(`${host}${path}`, {
        headers: { 'User-Agent': 'AracBot-Page' },
        cache: 'no-store',
      })
      if (!res.ok) continue
      const klines: any[] = await res.json()
      if (!Array.isArray(klines) || klines.length === 0) continue

      // Klines da Binance: [openTime, open, high, low, close, volume, closeTime, ...]
      // Retornado mais antigo -> mais recente (eixo X crescente).
      const asc = [...klines].reverse()
      const rows = asc.map((k) => ({
        timestamp: new Date(Number(k[0])).toISOString(),
        close: Number(k[4]),
        volume: Number(k[5]),
      }))

      const latest = rows[rows.length - 1]
      const first = rows[0]
      const change =
        first && latest && Number(first.close) !== 0
          ? ((Number(latest.close) - Number(first.close)) / Number(first.close)) * 100
          : null

      const showDate = range === '24H' || range === '7D' || range === '30D'
      const chart: BinanceKline[] = rows.map((row) => ({
        time: showDate
          ? new Date(row.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
          : new Date(row.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        price: row.close,
      }))

      return {
        interval,
        chart,
        market: {
          price: latest ? latest.close : null,
          change,
          volume: latest ? latest.volume : null,
          symbol,
          timeframe: interval,
          updatedAt: latest?.timestamp ?? null,
        },
      }
    } catch {
      // tenta o próximo host
    }
  }
  return null
}
