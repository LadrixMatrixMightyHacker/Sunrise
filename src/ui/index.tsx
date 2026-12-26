import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { formatLength, fromInput, maskTime, METRICS, toInput } from '../domain/metrics'
import type { DistanceUnit, MetricKey } from '../domain/types'
import { BrandBar } from './BrandBar'

export function Page({ title, back, action, brand, className, children }: { title?: ReactNode; back?: string; action?: ReactNode; brand?: boolean; className?: string; children: ReactNode }) {
  return (
    <main className={className ? `page ${className}` : 'page'}>
      {brand ? (
        // Onglets principaux : nom de l'onglet à gauche, logo, date et réglages à droite.
        <>
          <header className="page-head brand-head"><h1>{title}</h1><BrandBar /></header>
          {action && <div className="page-actions">{action}</div>}
        </>
      ) : <header className="page-head">
        {back && (
          <Link to={back} className="icon-btn" aria-label="Retour">
            <ChevronLeft size={24} />
          </Link>
        )}
        <h1>{title}</h1>
        {action}
      </header>}
      {children}
    </main>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children}
    </div>
  )
}

/** Panneau qui monte du bas de l'écran, à portée de pouce. */
export function Sheet({ title, onClose, children, tall }: { title: string; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={tall ? 'sheet sheet-tall' : 'sheet'}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <X size={22} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

/* ---------- Confirmation ---------- */

interface Ask {
  title: string
  text: string
  confirm: string
  danger?: boolean
  resolve: (ok: boolean) => void
}
let openConfirm: ((ask: Ask) => void) | null = null
export const confirmAsk = (ask: Omit<Ask, 'resolve'>): Promise<boolean> =>
  new Promise((resolve) => (openConfirm ? openConfirm({ ...ask, resolve }) : resolve(false)))

export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null)
  useEffect(() => {
    openConfirm = setAsk
    return () => void (openConfirm = null)
  }, [])
  if (!ask) return null
  const answer = (ok: boolean) => {
    setAsk(null)
    ask.resolve(ok)
  }
  return (
    <Sheet title={ask.title} onClose={() => answer(false)}>
      <p className="muted">{ask.text}</p>
      <div className="stack">
        <button type="button" className={ask.danger ? 'btn btn-danger' : 'btn btn-primary'} onClick={() => answer(true)}>
          {ask.confirm}
        </button>
        <button type="button" className="btn" onClick={() => answer(false)}>
          Annuler
        </button>
      </div>
    </Sheet>
  )
}

/* ---------- Choix ---------- */

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}

/* ---------- Saisie de chiffres ---------- */

/**
 * Champ numérique unique de l'application. Il garde son propre texte pendant la frappe,
 * sinon « 102, » serait réécrit en « 102 » avant qu'on ait tapé la décimale.
 */
export function MetricInput({ metric, unit, value, placeholder, hint, onChange, className, label, onEnter }: {
  metric: MetricKey
  unit: DistanceUnit
  value: number | undefined
  placeholder?: number | undefined
  /** Texte d'un champ vide, à la place de « 0 » : un chiffre gris se lit comme une valeur déjà saisie. */
  hint?: string
  onChange: (v: number | undefined) => void
  className?: string
  label: string
  onEnter?: () => void
}) {
  const [text, setText] = useState<string | null>(null)
  const time = METRICS[metric].kind === 'time'
  return (
    <input
      className={className ?? 'input num'}
      type="text"
      inputMode={METRICS[metric].kind === 'decimal' ? 'decimal' : 'numeric'}
      autoComplete="off"
      enterKeyHint="done"
      aria-label={label}
      value={text ?? toInput(metric, value, unit)}
      placeholder={hint ?? (placeholder === undefined ? (time ? '0:00' : '0') : toInput(metric, placeholder, unit))}
      onFocus={(e) => {
        setText(toInput(metric, value, unit))
        const el = e.currentTarget
        requestAnimationFrame(() => el.select())
      }}
      onChange={(e) => {
        const next = time ? maskTime(e.target.value) : e.target.value.replace(/[^\d.,]/g, '')
        setText(next)
        onChange(fromInput(metric, next, unit))
      }}
      onBlur={() => setText(null)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        e.currentTarget.blur()
        onEnter?.()
      }}
    />
  )
}

/** Entier simple avec − et +. */
export function Stepper({ value, min = 1, max = 99, onChange, label }: { value: number; min?: number; max?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Retirer">−</button>
      <output>{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Ajouter">+</button>
    </div>
  )
}
/** Symbole Sunrise (design/sunrise/logos) : demi-soleil, horizon, ligne graphite. Couleurs par tokens. */
export function SunriseMark() {
  return (
    <svg viewBox="8 17 84 47" aria-hidden="true">
      <path className="mark-sun" d="M22 46A28 28 0 0 1 78 46Z" />
      <rect className="mark-line" x="8" y="43.5" width="84" height="5" rx="2.5" />
      <rect className="mark-base" x="30" y="56" width="40" height="5" rx="2.5" />
    </svg>
  )
}

/** Mot SUNRISE vectorisé du logo horizontal (design/sunrise/logos), couleur du texte. */
const WORD = 'M13.49609375 0.390625C20.703125 0.390625 25.0 -2.91015625 25.0 -8.4375C25.0 -13.0859375 21.73828125 -15.8984375 16.11328125 -17.12890625L13.59375 -17.71484375C10.99609375 -18.30078125 9.296875 -19.16015625 9.296875 -20.95703125C9.296875 -22.578125 10.72265625 -23.76953125 13.4765625 -23.76953125C16.25 -23.76953125 17.79296875 -22.5390625 17.98828125 -20.4296875H24.609375C24.53125 -25.8203125 20.234375 -29.4921875 13.49609375 -29.4921875C6.89453125 -29.4921875 2.16796875 -25.87890625 2.16796875 -20.48828125C2.16796875 -16.11328125 5.21484375 -13.59375 10.234375 -12.44140625L13.3203125 -11.71875C16.50390625 -10.99609375 18.02734375 -10.1171875 18.02734375 -8.45703125C18.02734375 -6.6015625 16.26953125 -5.33203125 13.41796875 -5.33203125C10.2734375 -5.33203125 8.18359375 -6.77734375 8.02734375 -9.609375H1.40625C1.5234375 -2.890625 6.2109375 0.390625 13.49609375 0.390625Z M44.1375 0.37109375C51.46171875 0.37109375 56.42265625 -3.828125 56.42265625 -10.33203125V-29.1015625H49.528125V-10.8984375C49.528125 -7.83203125 47.36015625 -5.64453125 44.1375 -5.64453125C40.95390625 -5.64453125 38.76640625 -7.83203125 38.76640625 -10.8984375V-29.1015625H31.871875V-10.33203125C31.871875 -3.828125 36.77421875 0.37109375 44.1375 0.37109375Z M64.15390625 0.0H71.22421875V-12.05078125C71.22421875 -13.88671875 71.02890625 -17.05078125 70.79453125 -20.5078125C72.415625 -17.03125 73.48984375 -14.84375 75.20859375 -12.05078125L82.65 0.0H90.24765625V-29.1015625H83.17734375V-16.71875C83.17734375 -14.6875 83.3921875 -11.34765625 83.5875 -8.4375C82.35703125 -11.6015625 81.14609375 -13.80859375 79.85703125 -15.95703125L71.73203125 -29.1015625H64.15390625Z M97.97890625000001 0.0H104.87343750000001V-10.01953125H108.62343750000001L113.95546875000001 0.0H121.51406250000001L115.43984375000001 -11.11328125C118.66250000000001 -12.55859375 120.49843750000001 -15.41015625 120.49843750000001 -19.43359375C120.49843750000001 -25.37109375 116.45546875000001 -29.1015625 109.89296875000001 -29.1015625H97.97890625000001ZM104.87343750000001 -15.46875V-23.515625H108.42812500000001C111.67031250000001 -23.515625 113.35000000000001 -22.1484375 113.35000000000001 -19.43359375C113.35000000000001 -16.71875 111.67031250000001 -15.46875 108.44765625000001 -15.46875Z M134.5578125 -29.1015625H127.66328125000001V0.0H134.5578125Z M153.51953125 0.390625C160.7265625 0.390625 165.0234375 -2.91015625 165.0234375 -8.4375C165.0234375 -13.0859375 161.76171875 -15.8984375 156.13671875 -17.12890625L153.6171875 -17.71484375C151.01953125 -18.30078125 149.3203125 -19.16015625 149.3203125 -20.95703125C149.3203125 -22.578125 150.74609375 -23.76953125 153.5 -23.76953125C156.2734375 -23.76953125 157.81640625 -22.5390625 158.01171875 -20.4296875H164.6328125C164.5546875 -25.8203125 160.2578125 -29.4921875 153.51953125 -29.4921875C146.91796875 -29.4921875 142.19140625 -25.87890625 142.19140625 -20.48828125C142.19140625 -16.11328125 145.23828125 -13.59375 150.2578125 -12.44140625L153.34375 -11.71875C156.52734375 -10.99609375 158.05078125 -10.1171875 158.05078125 -8.45703125C158.05078125 -6.6015625 156.29296875 -5.33203125 153.44140625 -5.33203125C150.296875 -5.33203125 148.20703125 -6.77734375 148.05078125 -9.609375H141.4296875C141.546875 -2.890625 146.234375 0.390625 153.51953125 0.390625Z M171.8953125 0.0H192.07109375V-5.625H178.78984375V-11.953125H191.0359375V-17.4609375H178.78984375V-23.4765625H192.090625V-29.1015625H171.8953125Z'

/** Logo horizontal Sunrise : symbole + mot, couleurs par tokens (clair et nuit). */
export function SunriseLogo() {
  return (
    <svg className="logo" viewBox="8 17 294.02421875 47" role="img" aria-label="Sunrise">
      <path className="mark-sun" d="M22 46A28 28 0 0 1 78 46Z" />
      <rect className="mark-line" x="8" y="43.5" width="84" height="5" rx="2.5" />
      <rect className="mark-base" x="30" y="56" width="40" height="5" rx="2.5" />
      <path className="mark-line" transform="translate(104 46)" d={WORD} />
    </svg>
  )
}

/** Loader Sunrise : remplace les écrans vides pendant le chargement. */
export function Loader() {
  return (
    <div className="loader" role="status" aria-label="Chargement">
      <svg viewBox="8 17 84 47">
        <defs><clipPath id="sr-clip"><rect x="0" y="0" width="100" height="46" /></clipPath></defs>
        <g clipPath="url(#sr-clip)"><circle className="s mark-sun" cx="50" cy="46" r="28" /></g>
        <rect className="mark-line" x="8" y="43.5" width="84" height="5" rx="2.5" />
        <rect className="l mark-base" x="30" y="56" width="40" height="5" rx="2.5" />
      </svg>
    </div>
  )
}

/** Titre de séance suivi de sa durée totale, en petit italique. Pendant la séance, le temps avance. */
export function TimedTitle({ name, startedAt, finishedAt }: { name: string; startedAt: number; finishedAt: number | null }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (finishedAt) return
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [finishedAt])
  return <>{name} <small className="title-time num">{formatLength((finishedAt ?? now) - startedAt)}</small></>
}

/** Sous-onglets d'une page (ex. Planning / Exercices), sous forme de liens pour garder l'adresse. */
export function SubNav({ label, links }: { label: string; links: { to: string; label: string }[] }) {
  return (
    <nav className="segmented" aria-label={label}>
      {links.map((l) => <NavLink key={l.to} to={l.to} end replace className="seg-link">{l.label}</NavLink>)}
    </nav>
  )
}

/** Rangée de puces qui défile à l'horizontale, avec des flèches quand des éléments sont cachés d'un côté. */
export function ScrollRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => { el.removeEventListener('scroll', update); observer.disconnect() }
  }, [children])
  const move = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: 'smooth' })
  return (
    <div className="scroll-row">
      <div ref={ref} className="scroll-x">{children}</div>
      {edges.left && <button type="button" className="scroll-arrow left" aria-label="Voir les éléments précédents" onClick={() => move(-1)}><ChevronLeft size={20} /></button>}
      {edges.right && <button type="button" className="scroll-arrow right" aria-label="Voir les éléments suivants" onClick={() => move(1)}><ChevronRight size={20} /></button>}
    </div>
  )
}
