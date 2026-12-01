import { growth } from './format'
import { sumCounters, type Counter, type MonthStats } from '../services/stats'

export type MonthRow = {
  month: string
  services: Counter
  products: Counter
  total: number
  growth: number | null // % em relação ao mês anterior
}

export type Ranked = { key: string; name: string; n: number; v: number }

export type Report = {
  months: string[]
  rows: MonthRow[]
  services: Ranked[]
  products: Ranked[]
  totals: { services: Counter; products: Counter; total: number }
}

/** Junta os documentos mensais na estrutura usada pela tela e pelo PDF. */
export function buildReport(stats: MonthStats[], months: string[]): Report {
  const byMonth = new Map(stats.map((s) => [s.month, s]))
  const rows: MonthRow[] = months.map((month): MonthRow => {
    const s = byMonth.get(month)
    const services = s ? sumCounters(s.services) : { n: 0, v: 0 }
    const products = s ? sumCounters(s.products) : { n: 0, v: 0 }
    return { month, services, products, total: services.v + products.v, growth: null }
  })
  rows.forEach((r, i) => (r.growth = i > 0 ? growth(r.total, rows[i - 1].total) : null))

  return {
    months,
    rows,
    ...rank(months.map((m) => byMonth.get(m)).filter((s): s is MonthStats => !!s)),
    totals: {
      services: rows.reduce((a, r) => ({ n: a.n + r.services.n, v: a.v + r.services.v }), { n: 0, v: 0 }),
      products: rows.reduce((a, r) => ({ n: a.n + r.products.n, v: a.v + r.products.v }), { n: 0, v: 0 }),
      total: rows.reduce((a, r) => a + r.total, 0),
    },
  }
}

/** Ranking de serviços e produtos (por valor) somando os meses informados. */
export function rank(stats: MonthStats[]): { services: Ranked[]; products: Ranked[] } {
  const services = new Map<string, Ranked>()
  const products = new Map<string, Ranked>()
  for (const s of stats) {
    for (const [name, c] of Object.entries(s.services)) {
      const r = services.get(name) ?? { key: name, name, n: 0, v: 0 }
      r.n += c.n ?? 0
      r.v += c.v ?? 0
      services.set(name, r)
    }
    for (const [id, c] of Object.entries(s.products)) {
      const r = products.get(id) ?? { key: id, name: c.name, n: 0, v: 0 }
      r.n += c.n ?? 0
      r.v += c.v ?? 0
      r.name = c.name || r.name
      products.set(id, r)
    }
  }
  const sort = (m: Map<string, Ranked>) => [...m.values()].filter((r) => r.n > 0).sort((a, b) => b.v - a.v)
  return { services: sort(services), products: sort(products) }
}

/** Topo "redondo" para o eixo do gráfico. */
export function niceMax(value: number) {
  if (value <= 0) return 100
  const pow = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= value) ?? 10
  return step * pow
}
