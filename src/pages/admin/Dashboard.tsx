import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban,
  CalendarDays,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  HandCoins,
  Loader2,
  Phone,
  Scissors,
  UserX,
  Wallet,
  X,
} from 'lucide-react'
import AdminHeader from '../../components/AdminHeader'
import { formatPrice } from '../../data/business'
import { formatPhone, priceOf, whatsappChat } from '../../lib/format'
import { addDays, formatLongDate, nowInSaoPaulo, timeToMinutes, weekdayOf } from '../../lib/schedule'
import {
  closeAppointment,
  PENDING_DAYS,
  purgePastAppointments,
  subscribeAppointmentsFrom,
  type Appointment,
  type Outcome,
} from '../../services/adminAppointments'

type Filter = 'today' | 'week' | 'all'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'week', label: 'Esta semana' },
  { id: 'all', label: 'Todos' },
]

const whatsappTo = (phone: string, a: Appointment) =>
  whatsappChat(
    phone,
    `Olá, ${a.name.split(' ')[0]}! Aqui é da Dos Reis Barbearia, sobre seu horário de ${a.service} em ${formatLongDate(a.date)} às ${a.time}.`,
  )

const OUTCOME_MSG: Record<Outcome, string> = {
  paid: 'pago, entrou no faturamento.',
  owing: 'anotado na lista de devedores.',
  noshow: 'marcado como não compareceu.',
  cancel: 'agendamento cancelado, horário liberado.',
}

const CONFIRM: Partial<Record<Outcome, (a: Appointment) => string>> = {
  noshow: (a) => `Marcar que ${a.name} não compareceu? O agendamento será apagado.`,
  cancel: (a) =>
    `Cancelar o agendamento de ${a.name} (${a.service}, ${formatLongDate(a.date)} às ${a.time})?\n\nO horário fica livre para outro cliente. Se quiser, avise o cliente pelo WhatsApp.`,
}

/** Botões "Concluído" (abre: pagou, ficou devendo ou faltou) e "Cancelar". Valem para qualquer data. */
function CloseActions({ a, onDone }: { a: Appointment; onDone: (msg: string) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<Outcome | null>(null)

  async function close(outcome: Outcome) {
    const ask = CONFIRM[outcome]
    if (ask && !window.confirm(ask(a))) return
    setBusy(outcome)
    try {
      await closeAppointment(a, outcome, priceOf(a.service))
      onDone(`${a.name}: ${OUTCOME_MSG[outcome]}`)
    } catch (err) {
      console.error(err)
      alert('Não foi possível salvar. Verifique se as regras do Firestore foram publicadas.')
      setBusy(null)
    }
  }

  if (!open)
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink hover:bg-gold-light"
        >
          <CheckCircle2 size={16} /> Concluído
        </button>
        <button
          type="button"
          onClick={() => close('cancel')}
          disabled={!!busy}
          className="inline-flex items-center gap-2 rounded-full border border-ink-line px-3 py-2 text-sm font-semibold text-stone transition-colors hover:border-red-400/60 hover:text-red-300 disabled:opacity-50"
        >
          {busy === 'cancel' ? <Loader2 size={14} className="animate-spin" /> : <Ban size={14} />} Cancelar
        </button>
      </>
    )

  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-50'
  return (
    <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-gold/30 bg-ink p-2 sm:w-auto">
      <span className="px-1 text-xs text-stone">O cliente pagou?</span>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => close('paid')}
        className={`${base} bg-gold text-ink hover:bg-gold-light`}
      >
        {busy === 'paid' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Pagou
      </button>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => close('owing')}
        className={`${base} border border-amber-500/50 text-amber-200 hover:bg-amber-500/10`}
      >
        {busy === 'owing' ? <Loader2 size={14} className="animate-spin" /> : <HandCoins size={14} />} Ficou devendo
      </button>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => close('noshow')}
        className={`${base} text-stone hover:text-red-300`}
        title="Não compareceu"
      >
        {busy === 'noshow' ? <Loader2 size={14} className="animate-spin" /> : <UserX size={14} />} Faltou
      </button>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => setOpen(false)}
        aria-label="Fechar opções"
        title="Fechar"
        className="rounded-full p-2 text-stone hover:text-cream"
      >
        <X size={14} />
      </button>
    </div>
  )
}

function AppointmentCard({ a, onDone }: { a: Appointment; onDone: (msg: string) => void }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-ink-line bg-ink-soft p-4 sm:flex-row sm:flex-wrap sm:items-center">
      <span className="w-fit rounded-lg bg-gold px-3 py-1.5 font-wide text-sm font-black text-ink">{a.time}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{a.name}</p>
        <p className="text-sm text-cream-muted">
          {a.service} · <span className="text-gold">{formatPrice(priceOf(a.service))}</span>
        </p>
        {a.email && <p className="truncate text-xs text-stone">{a.email}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`tel:+55${a.phone}`}
          className="inline-flex items-center gap-2 rounded-full border border-ink-line px-3 py-2 text-sm text-cream-muted hover:border-gold hover:text-gold"
        >
          <Phone size={14} /> {formatPhone(a.phone)}
        </a>
        <a
          href={whatsappTo(a.phone, a)}
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-[#25D366]/15 px-3 py-2 text-sm font-semibold text-[#5ee08f] hover:bg-[#25D366]/25"
        >
          WhatsApp
        </a>
        <CloseActions a={a} onDone={onDone} />
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [filter, setFilter] = useState<Filter>('today')
  const [items, setItems] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // Atualiza o "agora" a cada minuto para mover horários que já passaram
  const [now, setNow] = useState(nowInSaoPaulo)

  useEffect(() => {
    const id = setInterval(() => setNow(nowInSaoPaulo()), 60_000)
    return () => clearInterval(id)
  }, [])

  const today = now.date

  // Limpeza automática: ao abrir o painel (e quando o dia vira), apaga do banco
  // horários de dias passados e agendamentos não confirmados há mais de PENDING_DAYS dias.
  useEffect(() => {
    purgePastAppointments(today)
      .then((count) => {
        if (count > 0) console.info(`Limpeza: ${count} agendamento(s) antigo(s) removido(s).`)
      })
      .catch((err) => console.warn('Limpeza de agendamentos antigos falhou:', err))
  }, [today])

  useEffect(() => {
    setLoading(true)
    // Busca também os últimos dias para mostrar os que ainda esperam confirmação
    return subscribeAppointmentsFrom(
      addDays(today, -PENDING_DAYS),
      (data) => {
        setItems(data)
        setError('')
        setLoading(false)
      },
      (err) => {
        console.error(err)
        const code = (err as { code?: string }).code ?? 'desconhecido'
        const hint =
          code === 'permission-denied'
            ? 'As regras do Firestore estão bloqueando a leitura. Confira se a versão nova do firestore.rules foi publicada.'
            : code === 'failed-precondition'
              ? 'O Firestore pediu um índice. Abra o console do navegador (F12) e clique no link do erro para criá-lo.'
              : 'Tente recarregar a página.'
        setError(`Não foi possível carregar os agendamentos (${code}). ${hint}`)
        setLoading(false)
      },
    )
  }, [today])

  // Fim da semana atual (domingo)
  const weekEnd = addDays(today, (7 - weekdayOf(today)) % 7)

  const { awaiting, upcoming } = useMemo(() => {
    const past = (a: Appointment) => a.date < today || (a.date === today && timeToMinutes(a.time) <= now.minutes)
    return {
      // Já passaram do horário e o barbeiro ainda não disse como terminou (mais recentes primeiro)
      awaiting: items.filter(past).reverse(),
      // Ainda não venceram
      upcoming: items.filter((a) => !past(a)),
    }
  }, [items, today, now.minutes])

  function showNotice(msg: string) {
    setNotice(msg)
    setTimeout(() => setNotice((n) => (n === msg ? '' : n)), 4000)
  }

  const counts = {
    today: upcoming.filter((a) => a.date === today).length,
    week: upcoming.filter((a) => a.date <= weekEnd).length,
    all: upcoming.length,
  }

  const visible = upcoming.filter((a) =>
    filter === 'today' ? a.date === today : filter === 'week' ? a.date <= weekEnd : true,
  )

  const total = visible.reduce((sum, a) => sum + priceOf(a.service), 0)

  // Agrupa por dia
  const groups = visible.reduce<Record<string, Appointment[]>>((acc, a) => {
    ;(acc[a.date] ??= []).push(a)
    return acc
  }, {})

  const next = upcoming[0]

  return (
    <div className="min-h-svh bg-ink">
      <AdminHeader />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <span className="text-eyebrow text-gold">Painel</span>
            <h1 className="font-wide text-3xl font-black uppercase">Agendamentos</h1>
            <p className="text-cream-muted first-letter:uppercase">{formatLongDate(today)}</p>
          </div>
          <Link
            to="/admin/folgas"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-gold/60 px-5 py-2.5 text-sm font-bold text-gold transition-colors hover:bg-gold hover:text-ink"
          >
            <CalendarOff size={18} /> Adicionar folga
          </Link>
        </div>

        {/* Destaques */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
            <span className="flex items-center gap-2 text-sm text-stone">
              <Clock size={16} className="text-gold" /> Próximo cliente
            </span>
            {next ? (
              <>
                <p className="mt-2 font-wide text-xl font-black">{next.time}</p>
                <p className="truncate text-sm text-cream-muted">
                  {next.name} · {next.date === today ? 'hoje' : formatLongDate(next.date)}
                </p>
              </>
            ) : (
              <p className="mt-2 text-cream-muted">Nenhum agendado</p>
            )}
          </div>
          <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
            <span className="flex items-center gap-2 text-sm text-stone">
              <CalendarDays size={16} className="text-gold" /> Agendamentos (
              {FILTERS.find((f) => f.id === filter)?.label.toLowerCase()})
            </span>
            <p className="mt-2 font-wide text-xl font-black">{visible.length}</p>
          </div>
          <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
            <span className="flex items-center gap-2 text-sm text-stone">
              <Wallet size={16} className="text-gold" /> Previsto (
              {FILTERS.find((f) => f.id === filter)?.label.toLowerCase()})
            </span>
            <p className="mt-2 font-wide text-xl font-black text-gold">{formatPrice(total)}</p>
          </div>
        </div>

        {notice && (
          <p role="status" className="mt-6 flex items-center gap-2 rounded-xl bg-gold/10 p-3 text-sm text-gold-light">
            <CheckCircle2 size={16} className="shrink-0" /> {notice}
          </p>
        )}

        {/* Aguardando confirmação */}
        {!loading && !error && awaiting.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-1 flex items-center justify-between gap-4 border-b border-gold/40 pb-2">
              <span className="flex items-center gap-2 font-semibold text-gold">
                <CheckCircle2 size={18} /> Aguardando confirmação
              </span>
              <span className="text-sm text-stone">{awaiting.length}</span>
            </h2>
            <p className="mb-3 text-xs text-stone">
              Horários que já passaram. Marque como terminou cada atendimento. Os não confirmados são apagados
              depois de {PENDING_DAYS} dias.
            </p>
            <ul className="flex flex-col gap-2">
              {awaiting.map((a, i) => (
                <li key={a.id} className="flex flex-col gap-1">
                  {a.date !== today && awaiting[i - 1]?.date !== a.date && (
                    <p className="mt-2 text-xs font-semibold text-stone first-letter:uppercase">
                      {formatLongDate(a.date)}
                    </p>
                  )}
                  <AppointmentCard a={a} onDone={showNotice} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Filtros */}
        <div role="tablist" aria-label="Filtrar agendamentos" className="mt-10 flex gap-2 overflow-x-auto">
          {FILTERS.map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors ${
                  active ? 'border-gold bg-gold text-ink' : 'border-ink-line bg-ink-soft text-cream hover:border-gold/50'
                }`}
              >
                {f.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${active ? 'bg-ink/15 text-ink' : 'bg-ink text-stone'}`}
                >
                  {counts[f.id]}
                </span>
              </button>
            )
          })}
        </div>

        {/* Lista */}
        <section className="mt-6">
          {loading ? (
            <p className="flex items-center gap-2 py-10 text-stone">
              <Loader2 size={18} className="animate-spin" /> Carregando agendamentos…
            </p>
          ) : error ? (
            <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>
          ) : visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink-line py-16 text-center">
              <Scissors className="mx-auto text-stone" />
              <p className="mt-3 text-cream-muted">
                {filter === 'today'
                  ? 'Nenhum agendamento pendente para hoje.'
                  : filter === 'week'
                    ? 'Nenhum agendamento pendente nesta semana.'
                    : 'Nenhum agendamento pendente.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              {Object.entries(groups).map(([date, list]) => (
                <div key={date}>
                  <h2 className="mb-3 flex items-center justify-between gap-4 border-b border-ink-line pb-2">
                    <span className="font-semibold first-letter:uppercase">
                      {date === today ? 'Hoje · ' : ''}
                      {formatLongDate(date)}
                    </span>
                    <span className="text-sm text-stone">
                      {list.length} {list.length === 1 ? 'cliente' : 'clientes'}
                    </span>
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {list.map((a) => (
                      <li key={a.id}>
                        <AppointmentCard a={a} onDone={showNotice} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
