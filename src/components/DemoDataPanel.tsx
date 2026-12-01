import { useState } from 'react'
import { FlaskConical, Loader2, Trash2 } from 'lucide-react'
import { nowInSaoPaulo } from '../lib/schedule'

/**
 * Painel de dados de exemplo. Só é exibido em desenvolvimento (`npm run dev`);
 * no site publicado (build) ele não aparece.
 */
export default function DemoDataPanel({ onChange }: { onChange: () => void }) {
  const [busy, setBusy] = useState<'seed' | 'clear' | null>(null)
  const [msg, setMsg] = useState('')

  async function run(kind: 'seed' | 'clear') {
    const question =
      kind === 'seed'
        ? 'Gerar dados de exemplo?\n\nCria 6 produtos, 3 devedores e 12 meses de faturamento fictício. Os valores são SOMADOS ao faturamento que já existe.'
        : 'Apagar dados de exemplo?\n\nRemove os produtos e devedores de exemplo e APAGA TODO o faturamento guardado (inclusive o real). Não dá para desfazer.'
    if (!window.confirm(question)) return
    setBusy(kind)
    setMsg('')
    try {
      const { seedDemoData, clearDemoData } = await import('../lib/demoSeed')
      if (kind === 'seed') await seedDemoData(nowInSaoPaulo().date)
      else await clearDemoData()
      setMsg(kind === 'seed' ? 'Dados de exemplo criados.' : 'Dados de exemplo apagados.')
      onChange()
    } catch (err) {
      console.error(err)
      setMsg('Falhou. Confira se as regras do Firestore foram publicadas.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-dashed border-gold/40 p-4 sm:flex-row sm:items-center">
      <p className="flex flex-1 items-center gap-2 text-sm text-cream-muted">
        <FlaskConical size={16} className="shrink-0 text-gold" />
        Modo desenvolvimento: dados fictícios para testar os gráficos.
        {msg && <span className="text-gold-light">{msg}</span>}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => run('seed')}
          disabled={!!busy}
          className="inline-flex items-center gap-2 rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink hover:bg-gold-light disabled:opacity-50"
        >
          {busy === 'seed' ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />} Gerar dados
        </button>
        <button
          type="button"
          onClick={() => run('clear')}
          disabled={!!busy}
          className="inline-flex items-center gap-2 rounded-full border border-ink-line px-4 py-2 text-sm font-semibold text-stone hover:border-red-400/60 hover:text-red-300 disabled:opacity-50"
        >
          {busy === 'clear' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Apagar
        </button>
      </div>
    </div>
  )
}
