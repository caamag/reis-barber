import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  BarChart3,
  Download,
  HandCoins,
  Loader2,
  Package,
  Scissors,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import AdminHeader from '../../components/AdminHeader'
import DemoDataPanel from '../../components/DemoDataPanel'
import HBarChart from '../../components/HBarChart'
import ClientsReport from './ClientsReport'
import { buildClientReport } from '../../lib/clientReport'
import { formatPrice } from '../../data/business'
import { formatPercent, monthLong, monthShort } from '../../lib/format'
import { buildReport, niceMax, rank, type Ranked, type Report } from '../../lib/report'
import { nowInSaoPaulo } from '../../lib/schedule'
import { subscribeDebts } from '../../services/debts'
import { fetchStatsFrom, lastMonths, monthOf, purgeStatsBefore, type MonthStats } from '../../services/stats'

// Cores das séries (validadas para o fundo escuro e para daltonismo)
const C_SERVICES = '#a8853a'
const C_PRODUCTS = '#4d8be0'
const C_UP = '#4caf7d'
const C_DOWN = '#e06c6c'

const compact = (v: number) =>
  v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : formatPrice(v).replace(',00', '')

function Legend() {
  return (
    <div className="flex items-center gap-4 text-xs text-cream-muted">
      {[
        ['Serviços', C_SERVICES],
        ['Produtos', C_PRODUCTS],
      ].map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} /> {label}
        </span>
      ))}
    </div>
  )
}

/** Barras empilhadas (serviços + produtos) por mês, com tooltip ao passar o mouse/tocar. */
function RevenueChart({ report }: { report: Report }) {
  const max = niceMax(Math.max(...report.rows.map((r) => r.total), 0))
  const ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4)
  return (
    <>
    {/* Celular: barras horizontais, mês mais recente primeiro */}
    <div className="sm:hidden">
      <HBarChart
        max={max}
        rows={[...report.rows].reverse().map((r) => ({
          key: r.month,
          label: monthShort(r.month),
          total: formatPrice(r.total),
          segments: [
            { label: 'Serviços', value: r.services.v, color: C_SERVICES, text: formatPrice(r.services.v) },
            { label: 'Produtos', value: r.products.v, color: C_PRODUCTS, text: formatPrice(r.products.v) },
          ],
        }))}
      />
    </div>
    <div className="relative mt-6 hidden h-64 pl-14 sm:block">
      {/* grade */}
      <div className="pointer-events-none absolute inset-y-0 right-0 left-14 bottom-6">
        {ticks.map((t) => (
          <div
            key={t}
            className="absolute right-0 left-0 border-t border-ink-line/70"
            style={{ bottom: `${(t / max) * 100}%` }}
          >
            <span className="absolute -top-2 -left-14 w-12 text-right text-[0.65rem] text-stone">{compact(t)}</span>
          </div>
        ))}
      </div>
      <div className="relative flex h-full">
        {report.rows.map((r, i) => {
          const hs = (r.services.v / max) * 100
          const hp = (r.products.v / max) * 100
          const alignTip = i < 2 ? 'left-0' : i > report.rows.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'
          return (
            <div key={r.month} tabIndex={0} className="group relative flex h-full flex-1 flex-col outline-none">
              <div className="relative flex flex-1 flex-col items-center justify-end">
                <div className="absolute inset-0 rounded-md group-hover:bg-cream/5 group-focus:bg-cream/5" />
                <div className="relative flex w-3/5 max-w-7 flex-col gap-[2px]" style={{ height: `${hs + hp}%` }}>
                  {hp > 0 && (
                    <div className="w-full rounded-t-[4px]" style={{ flexGrow: hp, background: C_PRODUCTS }} />
                  )}
                  {hs > 0 && (
                    <div
                      className={`w-full ${hp > 0 ? '' : 'rounded-t-[4px]'}`}
                      style={{ flexGrow: hs, background: C_SERVICES }}
                    />
                  )}
                </div>
                {/* tooltip */}
                <div
                  className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden w-44 rounded-lg border border-ink-line bg-ink p-3 text-xs shadow-xl group-hover:block group-focus:block ${alignTip}`}
                >
                  <p className="font-semibold capitalize">{monthLong(r.month)}</p>
                  <p className="mt-1.5 flex items-center justify-between gap-2 text-cream-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: C_SERVICES }} /> Serviços ({r.services.n})
                    </span>
                    {formatPrice(r.services.v)}
                  </p>
                  <p className="mt-1 flex items-center justify-between gap-2 text-cream-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: C_PRODUCTS }} /> Produtos ({r.products.n})
                    </span>
                    {formatPrice(r.products.v)}
                  </p>
                  <p className="mt-1.5 flex justify-between border-t border-ink-line pt-1.5 font-semibold">
                    Total <span className="text-gold">{formatPrice(r.total)}</span>
                  </p>
                </div>
              </div>
              <span className="mt-1.5 h-4 text-center text-[0.65rem] text-stone">{monthShort(r.month).slice(0, 3)}</span>
            </div>
          )
        })}
      </div>
    </div>
    </>
  )
}

/** Crescimento mês a mês (%), barras para cima ou para baixo a partir do zero. */
function GrowthChart({ report }: { report: Report }) {
  const values = report.rows.map((r) => r.growth)
  const maxAbs = Math.max(10, ...values.map((v) => Math.abs(v ?? 0)))
  return (
    <>
    {/* Celular: barras horizontais saindo do centro (direita = cresceu, esquerda = caiu) */}
    <ul className="mt-5 flex flex-col gap-2 sm:hidden">
      {[...report.rows].reverse().map((r) => {
        const g = r.growth
        const w = g === null ? 0 : (Math.abs(g) / maxAbs) * 50
        return (
          <li key={r.month} className="flex items-center gap-3">
            <span className="w-12 shrink-0 text-xs text-stone">{monthShort(r.month)}</span>
            <div className="relative h-4 flex-1">
              <div className="absolute inset-y-0 left-1/2 border-l border-ink-line" />
              {g !== null && w > 0 && (
                <div
                  className={`absolute inset-y-0 ${g >= 0 ? 'left-1/2 rounded-r-[4px]' : 'right-1/2 rounded-l-[4px]'}`}
                  style={{ width: `${Math.max(w, 1)}%`, background: g >= 0 ? C_UP : C_DOWN }}
                />
              )}
            </div>
            <span
              className="w-14 shrink-0 text-right text-xs font-semibold"
              style={{ color: g === null ? undefined : g >= 0 ? C_UP : C_DOWN }}
            >
              {g === null ? <span className="text-stone">—</span> : formatPercent(g)}
            </span>
          </li>
        )
      })}
    </ul>
    <div className="mt-6 hidden h-48 sm:flex">
      {report.rows.map((r, i) => {
        const g = r.growth
        const h = g === null ? 0 : (Math.abs(g) / maxAbs) * 50
        const alignTip = i < 2 ? 'left-0' : i > report.rows.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'
        return (
          <div key={r.month} tabIndex={0} className="group relative flex flex-1 flex-col outline-none">
            <div className="relative flex-1">
              <div className="absolute inset-0 rounded-md group-hover:bg-cream/5 group-focus:bg-cream/5" />
              <div className="absolute right-0 left-0 top-1/2 border-t border-ink-line" />
              {g !== null && h > 0 && (
                <div
                  className={`absolute left-1/2 w-3/5 max-w-7 -translate-x-1/2 ${g >= 0 ? 'rounded-t-[4px]' : 'rounded-b-[4px]'}`}
                  style={{
                    height: `${Math.max(h, 0.8)}%`,
                    background: g >= 0 ? C_UP : C_DOWN,
                    ...(g >= 0 ? { bottom: '50%' } : { top: '50%' }),
                  }}
                />
              )}
              <div
                className={`pointer-events-none absolute top-0 z-10 hidden w-44 rounded-lg border border-ink-line bg-ink p-3 text-xs shadow-xl group-hover:block group-focus:block ${alignTip}`}
              >
                <p className="font-semibold capitalize">{monthLong(r.month)}</p>
                <p className="mt-1 text-cream-muted">Faturou {formatPrice(r.total)}</p>
                <p className="mt-1 font-semibold" style={{ color: g === null ? undefined : g >= 0 ? C_UP : C_DOWN }}>
                  {g === null ? 'Sem base no mês anterior' : `${formatPercent(g)} vs mês anterior`}
                </p>
              </div>
            </div>
            <span className="mt-1.5 h-4 text-center text-[0.65rem] text-stone">{monthShort(r.month).slice(0, 3)}</span>
          </div>
        )
      })}
    </div>
    </>
  )
}

function RankList({ title, icon, items, color }: { title: string; icon: ReactNode; items: Ranked[]; color: string }) {
  const max = items[0]?.v || 1
  const total = items.reduce((s, i) => s + i.v, 0)
  return (
    <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
      <h3 className="flex items-center justify-between gap-2 font-semibold">
        <span className="flex items-center gap-2">
          {icon} {title}
        </span>
        <span className="text-sm font-normal text-gold">{formatPrice(total)}</span>
      </h3>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-stone">Nenhum registro no período.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {items.map((it) => (
            <li key={it.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate">{it.name}</span>
                <span className="shrink-0 text-cream-muted">
                  <span className="text-stone">{it.n}× · </span>
                  {formatPrice(it.v)}
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-ink">
                <div className="h-2 rounded-full" style={{ width: `${(it.v / max) * 100}%`, background: color }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Reports() {
  const today = nowInSaoPaulo().date
  const current = monthOf(today)
  const months = useMemo(() => lastMonths(current), [current])

  const [stats, setStats] = useState<MonthStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [debtTotal, setDebtTotal] = useState(0)
  const [period, setPeriod] = useState<'all' | string>('all')
  const [exporting, setExporting] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [tab, setTab] = useState<'revenue' | 'clients'>('revenue')

  useEffect(() => {
    // Em segundo plano: apaga meses com mais de 12 meses para não acumular dados no banco
    purgeStatsBefore(months[0])
      .then((n) => n > 0 && console.info(`Limpeza: ${n} mês(es) antigo(s) de faturamento removido(s).`))
      .catch((err) => console.warn('Limpeza do faturamento antigo falhou:', err))

    fetchStatsFrom(months[0])
      .then((s) => {
        setStats(s)
        setError('')
      })
      .catch((err) => {
        console.error(err)
        setError('Não foi possível carregar o faturamento. Verifique se as regras do Firestore foram publicadas.')
      })
      .finally(() => setLoading(false))
  }, [months, reloadKey])

  useEffect(
    () =>
      subscribeDebts(
        (d) => setDebtTotal(d.reduce((s, x) => s + x.total, 0)),
        (err) => console.warn(err),
      ),
    [],
  )

  const report = useMemo(() => buildReport(stats, months), [stats, months])
  const clientReport = useMemo(() => buildClientReport(stats, months), [stats, months])
  const breakdown = useMemo(
    () => (period === 'all' ? { services: report.services, products: report.products } : rank(stats.filter((s) => s.month === period))),
    [period, report, stats],
  )

  const cur = report.rows[report.rows.length - 1]
  const prev = report.rows[report.rows.length - 2]
  const best = report.rows.reduce((b, r) => (r.total > b.total ? r : b), report.rows[0])

  async function exportPdf() {
    setExporting(true)
    try {
      const { downloadReportPdf } = await import('../../lib/reportPdf')
      downloadReportPdf(report, debtTotal, clientReport)
    } catch (err) {
      console.error(err)
      alert('Não foi possível gerar o PDF.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="min-h-svh bg-ink">
      <AdminHeader />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <span className="text-eyebrow text-gold">Painel</span>
            <h1 className="font-wide text-3xl font-black uppercase">Resultados</h1>
            <p className="text-cream-muted">
              Últimos 12 meses · {monthLong(months[0])} a {monthLong(current)}
            </p>
          </div>
          <button
            type="button"
            onClick={exportPdf}
            disabled={loading || !!error || exporting}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/60 px-5 py-2.5 text-sm font-bold text-gold transition-colors hover:bg-gold hover:text-ink disabled:opacity-50"
          >
            {exporting ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} Baixar relatório (PDF)
          </button>
        </div>

        {import.meta.env.DEV && <DemoDataPanel onChange={() => setReloadKey((k) => k + 1)} />}

        {loading ? (
          <p className="flex items-center gap-2 py-16 text-stone">
            <Loader2 size={18} className="animate-spin" /> Carregando resultados…
          </p>
        ) : error ? (
          <p className="mt-8 rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>
        ) : (
          <>
            <div role="tablist" aria-label="Tipo de relatório" className="mt-8 grid w-full grid-cols-2 gap-1 rounded-full bg-ink-soft p-1 sm:w-80">
              {(
                [
                  ['revenue', 'Faturamento'],
                  ['clients', 'Clientes'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`rounded-full py-2 text-sm font-semibold transition-colors ${
                    tab === id ? 'bg-gold text-ink' : 'text-cream-muted hover:text-gold'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'clients' ? (
              <ClientsReport report={clientReport} />
            ) : (
          <>
            {/* Destaques */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
                <span className="flex items-center gap-2 text-sm text-stone">
                  <Wallet size={16} className="text-gold" /> Faturamento do mês
                </span>
                <p className="mt-2 font-wide text-xl font-black text-gold">{formatPrice(cur.total)}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-stone">
                  {cur.growth === null ? (
                    `${monthShort(prev.month)}: ${formatPrice(prev.total)}`
                  ) : (
                    <>
                      {cur.growth >= 0 ? (
                        <TrendingUp size={14} style={{ color: C_UP }} />
                      ) : (
                        <TrendingDown size={14} style={{ color: C_DOWN }} />
                      )}
                      <span style={{ color: cur.growth >= 0 ? C_UP : C_DOWN }}>{formatPercent(cur.growth)}</span> vs{' '}
                      {monthShort(prev.month)}
                    </>
                  )}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
                <span className="flex items-center gap-2 text-sm text-stone">
                  <BarChart3 size={16} className="text-gold" /> Total em 12 meses
                </span>
                <p className="mt-2 font-wide text-xl font-black">{formatPrice(report.totals.total)}</p>
                <p className="mt-1 text-xs text-stone">
                  Melhor mês: {best.total > 0 ? `${monthShort(best.month)} (${formatPrice(best.total)})` : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
                <span className="flex items-center gap-2 text-sm text-stone">
                  <Scissors size={16} className="text-gold" /> Serviços × Produtos
                </span>
                <p className="mt-2 font-wide text-xl font-black">
                  {report.totals.services.n}
                  <span className="text-stone"> · </span>
                  {report.totals.products.n}
                </p>
                <p className="mt-1 text-xs text-stone">
                  {formatPrice(report.totals.services.v)} · {formatPrice(report.totals.products.v)}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
                <span className="flex items-center gap-2 text-sm text-stone">
                  <HandCoins size={16} className="text-gold" /> A receber
                </span>
                <p className="mt-2 font-wide text-xl font-black text-amber-200">{formatPrice(debtTotal)}</p>
                <p className="mt-1 text-xs text-stone">Clientes devendo (fora do faturamento)</p>
              </div>
            </div>

            {/* Faturamento por mês */}
            <section className="mt-8 rounded-2xl border border-ink-line bg-ink-soft p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Faturamento por mês</h2>
                <Legend />
              </div>
              <RevenueChart report={report} />
            </section>

            {/* Crescimento */}
            <section className="mt-6 rounded-2xl border border-ink-line bg-ink-soft p-5 sm:p-6">
              <h2 className="font-semibold">Crescimento mês a mês</h2>
              <p className="text-sm text-stone">Variação do faturamento total em relação ao mês anterior.</p>
              <GrowthChart report={report} />
            </section>

            {/* Detalhamento */}
            <section className="mt-10">
              <div className="flex flex-col gap-3 border-b border-ink-line pb-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="font-semibold">O que mais faturou</h2>
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-fit rounded-full border border-ink-line bg-ink-soft px-4 py-2 text-sm [color-scheme:dark] outline-none focus:border-gold"
                >
                  <option value="all">Últimos 12 meses</option>
                  {[...months].reverse().map((m) => (
                    <option key={m} value={m}>
                      {monthLong(m)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <RankList
                  title="Serviços"
                  icon={<Scissors size={16} style={{ color: C_SERVICES }} />}
                  items={breakdown.services}
                  color={C_SERVICES}
                />
                <RankList
                  title="Produtos"
                  icon={<Package size={16} style={{ color: C_PRODUCTS }} />}
                  items={breakdown.products}
                  color={C_PRODUCTS}
                />
              </div>
            </section>

            {/* Tabela */}
            <section className="mt-10">
              <h2 className="border-b border-ink-line pb-3 font-semibold">Resumo mensal</h2>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-stone">
                      <th className="py-2 font-semibold">Mês</th>
                      <th className="py-2 text-right font-semibold">Serviços</th>
                      <th className="py-2 text-right font-semibold">Produtos</th>
                      <th className="py-2 text-right font-semibold">Total</th>
                      <th className="py-2 text-right font-semibold">Crescimento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...report.rows].reverse().map((r) => (
                      <tr key={r.month} className="border-t border-ink-line/60">
                        <td className="py-2.5 capitalize">{monthLong(r.month)}</td>
                        <td className="py-2.5 text-right text-cream-muted">
                          <span className="text-stone">{r.services.n}× </span>
                          {formatPrice(r.services.v)}
                        </td>
                        <td className="py-2.5 text-right text-cream-muted">
                          <span className="text-stone">{r.products.n}× </span>
                          {formatPrice(r.products.v)}
                        </td>
                        <td className="py-2.5 text-right font-semibold">{formatPrice(r.total)}</td>
                        <td
                          className="py-2.5 text-right"
                          style={{ color: r.growth === null ? undefined : r.growth >= 0 ? C_UP : C_DOWN }}
                        >
                          {r.growth === null ? <span className="text-stone">—</span> : formatPercent(r.growth)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
