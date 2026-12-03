import { useMemo, useState } from 'react'
import { MessageCircle, Repeat, Search, UserRoundX, Users } from 'lucide-react'
import {
  AWAY_MONTHS,
  FAITHFUL_MONTHS,
  SEGMENT_LABEL,
  type ClientReport,
  type ClientRow,
  type Segment,
} from '../../lib/clientReport'
import { firstName, formatPhone, monthLong, monthShort, whatsappChat } from '../../lib/format'
import { niceMax } from '../../lib/report'
import HBarChart from '../../components/HBarChart'

// Mesmas cores validadas dos gráficos de faturamento
const C_RETURNING = '#a8853a'
const C_NEW = '#4d8be0'

type Filter = 'all' | Segment | 'away'

const FILTERS: { id: Filter; label: string; hint: string }[] = [
  { id: 'all', label: 'Todos', hint: '' },
  { id: 'fiel', label: 'Fiéis', hint: `Vieram em ${FAITHFUL_MONTHS} ou mais meses diferentes` },
  { id: 'recorrente', label: 'Recorrentes', hint: 'Vieram em 2 a 5 meses diferentes' },
  { id: 'unica', label: 'Só 1 mês', hint: 'Vieram em um único mês' },
  { id: 'away', label: 'Sumidos', hint: `Costumavam voltar, mas não vêm há ${AWAY_MONTHS} meses` },
]

const PAGE = 30

const comeBackMessage = (c: ClientRow) =>
  `Olá, ${firstName(c.name)}! Aqui é da Dos Reis Barbearia. Sentimos sua falta por aqui! Que tal agendar um horário? É só responder esta mensagem.`

/** Barras empilhadas: clientes novos x que voltaram, por mês. */
function ClientsChart({ report }: { report: ClientReport }) {
  const max = niceMax(Math.max(...report.perMonth.map((m) => m.unique), 0) || 4)
  const ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4)
  return (
    <>
    {/* Celular: barras horizontais, mês mais recente primeiro */}
    <div className="sm:hidden">
      <HBarChart
        max={max}
        rows={[...report.perMonth].reverse().map((m) => ({
          key: m.month,
          label: monthShort(m.month),
          total: `${m.unique} ${m.unique === 1 ? 'cliente' : 'clientes'}`,
          segments: [
            { label: 'Voltaram', value: m.returning, color: C_RETURNING, text: String(m.returning) },
            { label: 'Primeira vez', value: m.fresh, color: C_NEW, text: String(m.fresh) },
          ],
        }))}
      />
    </div>
    <div className="relative mt-6 hidden h-56 pl-8 sm:block">
      <div className="pointer-events-none absolute inset-y-0 right-0 bottom-6 left-8">
        {ticks.map((t) => (
          <div key={t} className="absolute right-0 left-0 border-t border-ink-line/70" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="absolute -top-2 -left-8 w-6 text-right text-[0.65rem] text-stone">{Math.round(t)}</span>
          </div>
        ))}
      </div>
      <div className="relative flex h-full">
        {report.perMonth.map((m, i) => {
          const hr = (m.returning / max) * 100
          const hn = (m.fresh / max) * 100
          const alignTip = i < 2 ? 'left-0' : i > report.perMonth.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'
          return (
            <div key={m.month} tabIndex={0} className="group relative flex h-full flex-1 flex-col outline-none">
              <div className="relative flex flex-1 flex-col items-center justify-end">
                <div className="absolute inset-0 rounded-md group-hover:bg-cream/5 group-focus:bg-cream/5" />
                <div className="relative flex w-3/5 max-w-7 flex-col gap-[2px]" style={{ height: `${hr + hn}%` }}>
                  {hn > 0 && <div className="w-full rounded-t-[4px]" style={{ flexGrow: hn, background: C_NEW }} />}
                  {hr > 0 && (
                    <div className={`w-full ${hn > 0 ? '' : 'rounded-t-[4px]'}`} style={{ flexGrow: hr, background: C_RETURNING }} />
                  )}
                </div>
                <div
                  className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden w-48 rounded-lg border border-ink-line bg-ink p-3 text-xs shadow-xl group-hover:block group-focus:block ${alignTip}`}
                >
                  <p className="font-semibold capitalize">{monthLong(m.month)}</p>
                  <p className="mt-1.5 flex items-center justify-between gap-2 text-cream-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: C_RETURNING }} /> Voltaram
                    </span>
                    {m.returning}
                  </p>
                  <p className="mt-1 flex items-center justify-between gap-2 text-cream-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: C_NEW }} /> Primeira vez
                    </span>
                    {m.fresh}
                  </p>
                  <p className="mt-1.5 flex justify-between border-t border-ink-line pt-1.5 font-semibold">
                    Clientes <span className="text-gold">{m.unique}</span>
                  </p>
                  <p className="mt-0.5 flex justify-between text-stone">
                    Atendimentos <span>{m.visits}</span>
                  </p>
                </div>
              </div>
              <span className="mt-1.5 h-4 text-center text-[0.65rem] text-stone">{monthShort(m.month).slice(0, 3)}</span>
            </div>
          )
        })}
      </div>
    </div>
    </>
  )
}

/** 12 quadradinhos: quanto mais forte, mais visitas naquele mês. */
function VisitStrip({ c, months }: { c: ClientRow; months: string[] }) {
  return (
    <div className="flex gap-[3px]" aria-label={`Visitas por mês de ${c.name}`}>
      {c.visits.map((v, i) => (
        <span
          key={months[i]}
          title={`${monthLong(months[i])}: ${v} ${v === 1 ? 'visita' : 'visitas'}`}
          className="flex h-5 w-5 items-center justify-center rounded-[4px] text-[0.6rem] font-bold"
          style={{
            background: v === 0 ? 'var(--color-ink)' : C_RETURNING,
            opacity: v === 0 ? 1 : v === 1 ? 0.55 : v === 2 ? 0.8 : 1,
            color: v === 0 ? 'transparent' : 'var(--color-ink)',
          }}
        >
          {v > 1 ? v : ''}
        </span>
      ))}
    </div>
  )
}

export default function ClientsReport({ report }: { report: ClientReport }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)

  const counts = useMemo(
    () => ({
      all: report.clients.length,
      fiel: report.clients.filter((c) => c.segment === 'fiel').length,
      recorrente: report.clients.filter((c) => c.segment === 'recorrente').length,
      unica: report.clients.filter((c) => c.segment === 'unica').length,
      away: report.clients.filter((c) => c.away).length,
    }),
    [report],
  )

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return report.clients.filter((c) => {
      if (filter === 'away' ? !c.away : filter !== 'all' && c.segment !== filter) return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (digits.length >= 3 && c.phones.some((p) => p.includes(digits)))
      )
    })
  }, [report, filter, search])

  const current = report.perMonth[report.perMonth.length - 1]
  const hint = FILTERS.find((f) => f.id === filter)?.hint

  if (report.clients.length === 0)
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-ink-line py-16 text-center">
        <Users className="mx-auto text-stone" />
        <p className="mt-3 text-cream-muted">Ainda não há atendimentos concluídos.</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-stone">
          Cada agendamento marcado como Concluído (pago ou devendo) conta uma visita do cliente aqui.
        </p>
      </div>
    )

  return (
    <>
      {/* Destaques */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
          <span className="flex items-center gap-2 text-sm text-stone">
            <Users size={16} className="text-gold" /> Clientes atendidos
          </span>
          <p className="mt-2 font-wide text-xl font-black text-gold">{report.totals.clients}</p>
          <p className="mt-1 text-xs text-stone">
            {report.totals.visits} atendimentos em 12 meses · {current.unique} este mês
          </p>
        </div>
        <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
          <span className="flex items-center gap-2 text-sm text-stone">
            <Repeat size={16} className="text-gold" /> Taxa de retorno
          </span>
          <p className="mt-2 font-wide text-xl font-black">
            {report.totals.returningRate.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%
          </p>
          <p className="mt-1 text-xs text-stone">Voltaram em mais de um mês</p>
        </div>
        <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
          <span className="flex items-center gap-2 text-sm text-stone">
            <Repeat size={16} className="text-gold" /> Visitas por cliente
          </span>
          <p className="mt-2 font-wide text-xl font-black">
            {report.totals.avgVisits.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
          </p>
          <p className="mt-1 text-xs text-stone">Média nos últimos 12 meses</p>
        </div>
        <button
          type="button"
          onClick={() => setFilter('away')}
          className="rounded-2xl border border-ink-line bg-ink-soft p-5 text-left transition-colors hover:border-gold/50"
        >
          <span className="flex items-center gap-2 text-sm text-stone">
            <UserRoundX size={16} className="text-gold" /> Sumidos
          </span>
          <p className="mt-2 font-wide text-xl font-black text-amber-200">{report.totals.away}</p>
          <p className="mt-1 text-xs text-stone">Sem vir há {AWAY_MONTHS} meses · chame de volta</p>
        </button>
      </div>

      {/* Novos x que voltaram */}
      <section className="mt-8 rounded-2xl border border-ink-line bg-ink-soft p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Clientes por mês</h2>
            <p className="text-sm text-stone">Quem veio pela primeira vez e quem voltou.</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-cream-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_RETURNING }} /> Voltaram
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: C_NEW }} /> Primeira vez
            </span>
          </div>
        </div>
        <ClientsChart report={report} />
        <p className="mt-3 text-xs text-stone">
          "Primeira vez" considera só os 12 meses guardados, por isso o primeiro mês do gráfico mostra todos como novos.
        </p>
      </section>

      {/* Lista */}
      <section className="mt-10">
        <div className="flex flex-col gap-3 border-b border-ink-line pb-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold">Frequência de cada cliente</h2>
          <label className="relative w-full sm:w-72">
            <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-stone" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setLimit(PAGE)
              }}
              placeholder="Buscar nome, telefone ou e-mail"
              className="w-full rounded-full border border-ink-line bg-ink-soft py-2 pr-4 pl-9 text-sm outline-none focus:border-gold"
            />
          </label>
        </div>

        <div role="tablist" aria-label="Filtrar clientes" className="mt-4 flex gap-2 overflow-x-auto">
          {FILTERS.map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFilter(f.id)
                  setLimit(PAGE)
                }}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  active ? 'border-gold bg-gold text-ink' : 'border-ink-line bg-ink-soft text-cream hover:border-gold/50'
                }`}
              >
                {f.label}
                <span className={`rounded-full px-2 py-0.5 text-xs ${active ? 'bg-ink/15 text-ink' : 'bg-ink text-stone'}`}>
                  {counts[f.id]}
                </span>
              </button>
            )
          })}
        </div>
        {hint && <p className="mt-2 text-xs text-stone">{hint}.</p>}

        {visible.length === 0 ? (
          <p className="mt-6 text-sm text-stone">Nenhum cliente encontrado.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-2">
            {visible.slice(0, limit).map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-3 rounded-xl border border-ink-line bg-ink-soft p-4 lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="truncate">{c.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold uppercase ${
                        c.segment === 'fiel' ? 'bg-gold/15 text-gold' : 'bg-ink text-stone'
                      }`}
                    >
                      {SEGMENT_LABEL[c.segment]}
                    </span>
                    {c.away && (
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[0.65rem] font-bold text-amber-200 uppercase">
                        Sumido
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm text-stone">
                    {c.phones.map(formatPhone).join(' / ')}
                    {c.email && ` · ${c.email}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <VisitStrip c={c} months={report.months} />
                    <p className="mt-1 text-[0.65rem] text-stone">
                      {monthShort(report.months[0])} → {monthShort(report.months[report.months.length - 1])}
                    </p>
                  </div>
                  <div className="w-24 text-right">
                    <p className="font-wide font-black">
                      {c.total} <span className="text-xs font-normal text-stone">{c.total === 1 ? 'visita' : 'visitas'}</span>
                    </p>
                    <p className="text-xs text-stone">
                      {c.monthsActive} {c.monthsActive === 1 ? 'mês' : 'meses'} · últ. {monthShort(report.months[c.lastIdx])}
                    </p>
                  </div>
                  <a
                    href={whatsappChat(c.id, comeBackMessage(c))}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Chamar ${c.name} no WhatsApp`}
                    className="inline-flex items-center gap-2 rounded-full bg-[#25D366]/15 px-3 py-2 text-sm font-semibold text-[#5ee08f] hover:bg-[#25D366]/25"
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
        {visible.length > limit && (
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE)}
            className="mx-auto mt-4 block rounded-full border border-ink-line px-5 py-2 text-sm font-semibold hover:border-gold hover:text-gold"
          >
            Ver mais ({visible.length - limit})
          </button>
        )}
      </section>
    </>
  )
}
