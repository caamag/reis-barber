import { useEffect, useState } from 'react'
import { Check, ChevronDown, HandCoins, Loader2, MessageCircle, Phone, Users } from 'lucide-react'
import AdminHeader from '../../components/AdminHeader'
import { formatPrice } from '../../data/business'
import { firstName, formatPhone, shortDate, whatsappChat } from '../../lib/format'
import { nowInSaoPaulo } from '../../lib/schedule'
import { payDebt, subscribeDebts, type Debt, type DebtItem } from '../../services/debts'

const chargeMessage = (d: Debt) => {
  const lines = d.items.map((i) => `• ${shortDate(i.date)} – ${i.service}: ${formatPrice(i.value)}`).join('\n')
  return `Olá, ${firstName(d.name)}! Tudo bem? Aqui é da Dos Reis Barbearia. Passando para lembrar do valor em aberto:\n${lines}\nTotal: ${formatPrice(d.total)}\nQualquer dúvida, é só chamar!`
}

function DebtorCard({ d, onPaid }: { d: Debt; onPaid: (msg: string) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  async function pay(item?: DebtItem) {
    const label = item ? `${item.service} de ${shortDate(item.date)} (${formatPrice(item.value)})` : `tudo (${formatPrice(d.total)})`
    if (!window.confirm(`Confirmar que ${d.name} pagou ${label}? O valor entra no faturamento deste mês.`)) return
    setBusy(item ? item.date + item.time : 'all')
    try {
      await payDebt(d.phone, nowInSaoPaulo().date, item)
      onPaid(`${d.name}: pagamento registrado.`)
    } catch (err) {
      console.error(err)
      alert('Não foi possível registrar o pagamento. Verifique se as regras do Firestore foram publicadas.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <li className="rounded-xl border border-ink-line bg-ink-soft">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{d.name}</p>
          <p className="text-sm text-stone">
            {formatPhone(d.phone)} · {d.items.length} {d.items.length === 1 ? 'serviço' : 'serviços'}
          </p>
        </div>
        <p className="font-wide text-lg font-black text-amber-200 sm:mr-2">{formatPrice(d.total)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={whatsappChat(d.phone, chargeMessage(d))}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#25D366]/15 px-3 py-2 text-sm font-semibold text-[#5ee08f] hover:bg-[#25D366]/25"
          >
            <MessageCircle size={14} /> Cobrar
          </a>
          <a
            href={`tel:+55${d.phone}`}
            aria-label={`Ligar para ${d.name}`}
            className="rounded-full border border-ink-line p-2 text-cream-muted hover:border-gold hover:text-gold"
          >
            <Phone size={16} />
          </a>
          <button
            type="button"
            onClick={() => pay()}
            disabled={!!busy}
            className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink hover:bg-gold-light disabled:opacity-50"
          >
            {busy === 'all' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Pagou tudo
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label="Ver detalhes"
            className="rounded-full p-2 text-stone hover:text-gold"
          >
            <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {open && (
        <ul className="flex flex-col border-t border-ink-line">
          {d.items.map((i) => {
            const key = i.date + i.time
            return (
              <li key={key + i.service} className="flex items-center gap-3 border-b border-ink-line/60 px-4 py-3 last:border-0">
                <span className="w-12 text-sm text-stone">{shortDate(i.date)}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{i.service}</span>
                <span className="text-sm text-cream-muted">{formatPrice(i.value)}</span>
                <button
                  type="button"
                  onClick={() => pay(i)}
                  disabled={!!busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold hover:text-ink disabled:opacity-50"
                >
                  {busy === key ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Pago
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

export default function Debtors() {
  const [list, setList] = useState<Debt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(
    () =>
      subscribeDebts(
        (d) => {
          setList(d)
          setError('')
          setLoading(false)
        },
        (err) => {
          console.error(err)
          setError('Não foi possível carregar os devedores. Verifique se as regras do Firestore foram publicadas.')
          setLoading(false)
        },
      ),
    [],
  )

  function showNotice(msg: string) {
    setNotice(msg)
    setTimeout(() => setNotice((n) => (n === msg ? '' : n)), 4000)
  }

  const total = list.reduce((s, d) => s + d.total, 0)

  return (
    <div className="min-h-svh bg-ink">
      <AdminHeader />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <span className="text-eyebrow text-gold">Painel</span>
          <h1 className="font-wide text-3xl font-black uppercase">Devedores</h1>
          <p className="text-cream-muted">
            Clientes que fizeram o serviço e saíram devendo. Ao marcar como pago, o valor entra no faturamento.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
            <span className="flex items-center gap-2 text-sm text-stone">
              <HandCoins size={16} className="text-gold" /> Total a receber
            </span>
            <p className="mt-2 font-wide text-xl font-black text-amber-200">{formatPrice(total)}</p>
          </div>
          <div className="rounded-2xl border border-ink-line bg-ink-soft p-5">
            <span className="flex items-center gap-2 text-sm text-stone">
              <Users size={16} className="text-gold" /> Clientes devendo
            </span>
            <p className="mt-2 font-wide text-xl font-black">{list.length}</p>
          </div>
        </div>

        {notice && (
          <p role="status" className="mt-6 flex items-center gap-2 rounded-xl bg-gold/10 p-3 text-sm text-gold-light">
            <Check size={16} /> {notice}
          </p>
        )}

        <section className="mt-8">
          {loading ? (
            <p className="flex items-center gap-2 py-10 text-stone">
              <Loader2 size={18} className="animate-spin" /> Carregando…
            </p>
          ) : error ? (
            <p className="rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>
          ) : list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ink-line py-16 text-center">
              <HandCoins className="mx-auto text-stone" />
              <p className="mt-3 text-cream-muted">Ninguém devendo. Tudo em dia!</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {list.map((d) => (
                <DebtorCard key={d.phone} d={d} onPaid={showNotice} />
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
