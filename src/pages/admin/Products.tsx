import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Minus, Package, Pencil, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import AdminHeader from '../../components/AdminHeader'
import { formatPrice } from '../../data/business'
import { nowInSaoPaulo } from '../../lib/schedule'
import {
  createProduct,
  deleteProduct,
  OutOfStockError,
  sellProduct,
  subscribeProducts,
  updateProduct,
  type Product,
} from '../../services/products'

const inputClass =
  'w-full rounded-lg border border-ink-line bg-ink py-3 px-4 [color-scheme:dark] outline-none focus:border-gold'

const emptyForm = { name: '', description: '', price: '', stock: '' }

/** Painel de venda que abre dentro do card do produto. */
function SellPanel({ p, onClose, onSold }: { p: Product; onClose: () => void; onSold: (msg: string) => void }) {
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function sell() {
    setBusy(true)
    setError('')
    try {
      await sellProduct(p.id, qty, nowInSaoPaulo().date)
      onSold(`Venda registrada: ${qty}× ${p.name} (${formatPrice(p.price * qty)}).`)
      onClose()
    } catch (err) {
      console.error(err)
      setError(
        err instanceof OutOfStockError
          ? `Só tem ${err.available} em estoque.`
          : 'Não foi possível registrar a venda. Verifique se as regras do Firestore foram publicadas.',
      )
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-ink-line p-4 sm:flex-row sm:items-center">
      <span className="text-sm text-stone">Quantidade vendida</span>
      <div className="flex items-center gap-1 rounded-full border border-ink-line bg-ink p-1">
        <button
          type="button"
          onClick={() => setQty((q) => Math.max(1, q - 1))}
          aria-label="Diminuir"
          className="rounded-full p-1.5 text-cream-muted hover:text-gold"
        >
          <Minus size={14} />
        </button>
        <span className="w-8 text-center font-semibold">{qty}</span>
        <button
          type="button"
          onClick={() => setQty((q) => Math.min(p.stock, q + 1))}
          aria-label="Aumentar"
          className="rounded-full p-1.5 text-cream-muted hover:text-gold"
        >
          <Plus size={14} />
        </button>
      </div>
      <span className="text-sm">
        Total <strong className="text-gold">{formatPrice(p.price * qty)}</strong>
      </span>
      <div className="flex gap-2 sm:ml-auto">
        <button
          type="button"
          onClick={sell}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink hover:bg-gold-light disabled:opacity-50"
        >
          {busy && <Loader2 size={14} className="animate-spin" />} Confirmar venda
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-ink-line px-4 py-2 text-sm font-semibold hover:border-gold hover:text-gold"
        >
          Cancelar
        </button>
      </div>
      {error && <p className="text-sm text-red-300 sm:basis-full">{error}</p>}
    </div>
  )
}

export default function Products() {
  const [list, setList] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [selling, setSelling] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(
    () =>
      subscribeProducts(
        (items) => {
          setList(items)
          setError('')
          setLoading(false)
        },
        (err) => {
          console.error(err)
          setError('Não foi possível carregar os produtos. Verifique se as regras do Firestore foram publicadas.')
          setLoading(false)
        },
      ),
    [],
  )

  function showNotice(msg: string) {
    setNotice(msg)
    setTimeout(() => setNotice((n) => (n === msg ? '' : n)), 4000)
  }

  function startEdit(p: Product) {
    setEditing(p.id)
    setFormError('')
    setForm({ name: p.name, description: p.description, price: String(p.price).replace('.', ','), stock: String(p.stock) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditing(null)
    setForm(emptyForm)
    setFormError('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    // Aceita "35,90", "1.234,50" e "35.90"
    const price = Number(form.price.includes(',') ? form.price.replace(/\./g, '').replace(',', '.') : form.price)
    const stock = Number(form.stock)
    if (!form.name.trim()) return setFormError('Informe o nome do produto.')
    if (!Number.isFinite(price) || price < 0) return setFormError('Preço inválido.')
    if (!Number.isInteger(stock) || stock < 0) return setFormError('Estoque precisa ser um número inteiro.')

    setSaving(true)
    try {
      const data = { name: form.name, description: form.description, price, stock }
      if (editing) await updateProduct(editing, data)
      else await createProduct(data)
      showNotice(editing ? 'Produto atualizado.' : 'Produto cadastrado.')
      cancelEdit()
    } catch (err) {
      console.error(err)
      setFormError('Não foi possível salvar. Verifique se as regras do Firestore foram publicadas.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(p: Product) {
    if (!window.confirm(`Excluir "${p.name}"? As vendas já registradas continuam no faturamento.`)) return
    setDeleting(p.id)
    try {
      await deleteProduct(p.id)
      if (editing === p.id) cancelEdit()
    } catch (err) {
      console.error(err)
      alert('Não foi possível excluir o produto.')
    } finally {
      setDeleting(null)
    }
  }

  const stockValue = list.reduce((s, p) => s + p.price * p.stock, 0)

  return (
    <div className="min-h-svh bg-ink">
      <AdminHeader />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <span className="text-eyebrow text-gold">Painel</span>
          <h1 className="font-wide text-3xl font-black uppercase">Produtos</h1>
          <p className="text-cream-muted">Cadastre o que você vende na barbearia e registre as vendas.</p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* Formulário */}
          <section className="h-fit rounded-2xl border border-ink-line bg-ink-soft p-6">
            <h2 className="flex items-center gap-2 font-semibold">
              {editing ? <Pencil size={18} className="text-gold" /> : <Plus size={18} className="text-gold" />}
              {editing ? 'Editar produto' : 'Novo produto'}
            </h2>
            <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
              <label className="flex flex-col gap-2">
                <span className="text-sm text-cream-muted">Nome</span>
                <input
                  type="text"
                  maxLength={60}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: Pomada modeladora"
                  className={inputClass}
                  required
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-sm text-cream-muted">
                  Descrição <span className="text-stone">(opcional)</span>
                </span>
                <textarea
                  maxLength={200}
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Ex: Efeito seco, fixação forte, 80g"
                  className={`${inputClass} resize-none`}
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="flex flex-col gap-2">
                  <span className="text-sm text-cream-muted">Preço (R$)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value.replace(/[^\d,.]/g, '') })}
                    placeholder="35,00"
                    className={inputClass}
                    required
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="text-sm text-cream-muted">Estoque</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    placeholder="10"
                    className={inputClass}
                    required
                  />
                </label>
              </div>

              {formError && (
                <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">
                  {formError}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-gold py-3.5 font-bold text-ink hover:bg-gold-light disabled:opacity-50"
                >
                  {saving && <Loader2 size={18} className="animate-spin" />}
                  {editing ? 'Salvar alterações' : 'Cadastrar produto'}
                </button>
                {editing && (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    aria-label="Cancelar edição"
                    className="rounded-full border border-ink-line px-4 hover:border-gold hover:text-gold"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Lista */}
          <section>
            <h2 className="flex items-center justify-between border-b border-ink-line pb-3 font-semibold">
              Produtos cadastrados
              <span className="text-sm font-normal text-stone">
                {list.length} · estoque vale {formatPrice(stockValue)}
              </span>
            </h2>

            {notice && (
              <p role="status" className="mt-4 rounded-xl bg-gold/10 p-3 text-sm text-gold-light">
                {notice}
              </p>
            )}

            {loading ? (
              <p className="flex items-center gap-2 py-8 text-stone">
                <Loader2 size={18} className="animate-spin" /> Carregando…
              </p>
            ) : error ? (
              <p className="mt-4 rounded-xl bg-red-500/10 p-4 text-sm text-red-300">{error}</p>
            ) : list.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-ink-line py-14 text-center">
                <Package className="mx-auto text-stone" />
                <p className="mt-3 text-cream-muted">Nenhum produto cadastrado.</p>
              </div>
            ) : (
              <ul className="mt-4 flex flex-col gap-2">
                {list.map((p) => {
                  const low = p.stock <= 2
                  return (
                    <li
                      key={p.id}
                      className={`rounded-xl border bg-ink-soft ${editing === p.id ? 'border-gold/60' : 'border-ink-line'}`}
                    >
                      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{p.name}</p>
                          {p.description && <p className="truncate text-sm text-stone">{p.description}</p>}
                          <p className="mt-1 text-sm">
                            <span className="text-gold">{formatPrice(p.price)}</span>
                            <span className="text-stone"> · </span>
                            <span className={p.stock === 0 ? 'text-red-300' : low ? 'text-amber-200' : 'text-cream-muted'}>
                              {p.stock === 0 ? 'Sem estoque' : `${p.stock} em estoque`}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelling(selling === p.id ? null : p.id)}
                            disabled={p.stock === 0}
                            className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink hover:bg-gold-light disabled:opacity-40"
                          >
                            <ShoppingBag size={14} /> Vender
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            aria-label={`Editar ${p.name}`}
                            className="rounded-full p-2 text-stone transition-colors hover:text-gold"
                          >
                            <Pencil size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            disabled={deleting === p.id}
                            aria-label={`Excluir ${p.name}`}
                            className="rounded-full p-2 text-stone transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-40"
                          >
                            {deleting === p.id ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
                          </button>
                        </div>
                      </div>
                      {selling === p.id && <SellPanel p={p} onClose={() => setSelling(null)} onSold={showNotice} />}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
