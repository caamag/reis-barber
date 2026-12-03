import type { MonthStats } from '../services/stats'

/*
 * Relatório de clientes montado a partir de stats/{mês}.clients.
 * O cliente é identificado pelo telefone; se o mesmo e-mail aparecer com telefones
 * diferentes (ex: trocou de número), os registros são juntados numa pessoa só.
 */

export type Segment = 'fiel' | 'recorrente' | 'unica'

export type ClientRow = {
  id: string // telefone principal
  phones: string[]
  name: string
  email: string
  visits: number[] // uma posição por mês exibido (mais antigo → atual)
  total: number
  monthsActive: number
  lastIdx: number
  segment: Segment
  away: boolean // voltava com frequência, mas sumiu nos últimos 2 meses
}

export type ClientMonth = { month: string; unique: number; fresh: number; returning: number; visits: number }

export type ClientReport = {
  months: string[]
  clients: ClientRow[]
  perMonth: ClientMonth[]
  totals: { clients: number; visits: number; returningRate: number; avgVisits: number; away: number }
}

/** Regras dos grupos (com 12 meses de dados). */
export const FAITHFUL_MONTHS = 6 // veio em pelo menos 6 meses diferentes
export const AWAY_MONTHS = 2 // sem vir no mês atual nem no anterior

export function buildClientReport(stats: MonthStats[], months: string[]): ClientReport {
  const byMonth = new Map(stats.map((s) => [s.month, s]))

  // 1) Junta por telefone
  type Acc = { phone: string; name: string; email: string; visits: number[]; lastIdx: number }
  const byPhone = new Map<string, Acc>()
  months.forEach((m, i) => {
    for (const [phone, c] of Object.entries(byMonth.get(m)?.clients ?? {})) {
      const acc = byPhone.get(phone) ?? { phone, name: '', email: '', visits: months.map(() => 0), lastIdx: -1 }
      acc.visits[i] += c.n ?? 0
      // dados mais recentes ganham (nome/e-mail podem ter sido corrigidos)
      if (i >= acc.lastIdx) {
        acc.name = c.name || acc.name
        acc.email = c.email || acc.email
        acc.lastIdx = i
      }
      byPhone.set(phone, acc)
    }
  })

  // 2) Junta telefones diferentes que usam o mesmo e-mail
  const groups = new Map<string, Acc[]>()
  for (const acc of byPhone.values()) {
    const key = acc.email ? `e:${acc.email.toLowerCase()}` : `p:${acc.phone}`
    groups.set(key, [...(groups.get(key) ?? []), acc])
  }

  const clients: ClientRow[] = [...groups.values()].map((list) => {
    const latest = list.reduce((a, b) => (b.lastIdx > a.lastIdx ? b : a))
    const visits = months.map((_, i) => list.reduce((s, a) => s + a.visits[i], 0))
    const monthsActive = visits.filter((v) => v > 0).length
    const total = visits.reduce((s, v) => s + v, 0)
    const lastIdx = visits.reduce((last, v, i) => (v > 0 ? i : last), -1)
    const segment: Segment = monthsActive >= FAITHFUL_MONTHS ? 'fiel' : monthsActive >= 2 ? 'recorrente' : 'unica'
    return {
      id: latest.phone,
      phones: list.map((a) => a.phone),
      name: latest.name,
      email: latest.email,
      visits,
      total,
      monthsActive,
      lastIdx,
      segment,
      away: monthsActive >= 2 && lastIdx <= months.length - 1 - AWAY_MONTHS,
    }
  })
  clients.sort((a, b) => b.total - a.total || b.lastIdx - a.lastIdx || a.name.localeCompare(b.name, 'pt-BR'))

  // 3) Por mês: quantos vieram, quantos eram novos (primeira vez na janela) e quantos voltaram
  const firstIdx = new Map(clients.map((c) => [c.id, c.visits.findIndex((v) => v > 0)]))
  const perMonth: ClientMonth[] = months.map((month, i) => {
    let unique = 0
    let fresh = 0
    let visits = 0
    for (const c of clients) {
      if (c.visits[i] === 0) continue
      unique++
      visits += c.visits[i]
      if (firstIdx.get(c.id) === i) fresh++
    }
    return { month, unique, fresh, returning: unique - fresh, visits }
  })

  const totalVisits = clients.reduce((s, c) => s + c.total, 0)
  return {
    months,
    clients,
    perMonth,
    totals: {
      clients: clients.length,
      visits: totalVisits,
      returningRate: clients.length ? (clients.filter((c) => c.monthsActive >= 2).length / clients.length) * 100 : 0,
      avgVisits: clients.length ? totalVisits / clients.length : 0,
      away: clients.filter((c) => c.away).length,
    },
  }
}

export const SEGMENT_LABEL: Record<Segment, string> = {
  fiel: 'Fiel',
  recorrente: 'Recorrente',
  unica: 'Só 1 mês',
}
