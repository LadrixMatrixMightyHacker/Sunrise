import { Download, Upload } from 'lucide-react'
import { useState } from 'react'
import { exportBackup, importBackup, patch } from '../../db/repo'
import { SETTINGS_ID } from '../../db/seed'
import { isoDate } from '../../domain/dates'
import { FORMULAS, MAX_REPS_FOR_1RM } from '../../domain/oneRm'
import { changePassphrase, enterPassphrase, replaceLocalData, signIn, signOut, signUp, syncNow, useSyncStatus, type PassphraseMode } from '../../sync/manager'
import { confirmAsk, Page, Segmented } from '../../ui'
import { useSettings } from '../../ui/data'
import { setTheme, useTheme } from '../../ui/theme'
import { EXERCISE_IMAGES } from '../../db/exerciseImages'
import { useLiveQuery } from 'dexie-react-hooks'
import { clearAnimations, countAnimations, importAnimations } from '../../db/animations'
import { useWakeReport } from '../seance/rest'

export function SettingsPage() {
  const settings = useSettings()
  const formula = FORMULAS.find((f) => f.id === settings.formula) ?? FORMULAS[0]!
  return (
    <Page title="Réglages" back="/">
      <ThemeCard />
      {import.meta.env.VITE_DEMO && <DemoCard />}
      <section className="card">
        <h2>1RM estimé</h2>
        <label className="field">
          <span>Formule</span>
          <select className="input" value={formula.id} onChange={(e) => patch('settings', SETTINGS_ID, { formula: e.target.value })}>
            {FORMULAS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <p className="muted small">{formula.expression}. Calculé sur les séries réalisées de 1 à {MAX_REPS_FOR_1RM} répétitions ; au-delà, l’estimation n’est plus fiable. Changer de formule recalcule tout l’historique.</p>
      </section>
      <section className="card">
        <h2>Chrono de repos</h2>
        <Segmented label="Son de fin de repos" value={settings.restSound ? 'on' : 'off'} options={[{ value: 'on', label: 'Avec son' }, { value: 'off', label: 'Sans son' }]}
          onChange={(v) => patch('settings', SETTINGS_ID, { restSound: v === 'on' })} />
      </section>
      <ScreenCard keepAwake={settings.keepAwake !== false} />
      <section className="card">
        <h2>Bips du timer écran verrouillé</h2>
        <Segmented label="Bips du timer écran verrouillé" value={settings.lockSound ? 'on' : 'off'} options={[{ value: 'off', label: 'Non' }, { value: 'on', label: 'Oui' }]}
          onChange={(v) => patch('settings', SETTINGS_ID, { lockSound: v === 'on' })} />
        <p className="muted small">Écran verrouillé, une appli web ne peut plus déclencher de son. Avec « Oui », le timer joue une bande-son préparée d’avance (silences et bips) qui continue écran verrouillé. Contrepartie : l’iPhone met ta musique en pause pendant le timer. Avec « Non », l’écran reste allumé et les bips passent par-dessus la musique.</p>
      </section>
      <SyncCard />
      <AnimationsCard />
      <BackupCard />
      <CreditsCard />
    </Page>
  )
}

function DemoCard() {
  const [done, setDone] = useState(false)
  return (
    <section className="card">
      <h2>Version de démonstration</h2>
      <p className="muted">Cette version contient environ 6 mois de fausses séances et un cycle en cours, datés à partir d’aujourd’hui.</p>
      <button type="button" className="btn" onClick={async () => {
        if (!(await confirmAsk({ title: 'Recharger la démo ?', text: 'Tout ce qui a été saisi ici sera remplacé par les fausses données.', confirm: 'Recharger la démo' }))) return
        await (await import('../../db/loadDemo')).reloadDemo()
        setDone(true)
      }}>Recharger les fausses données</button>
      {done && <p className="muted small">Fausses données rechargées.</p>}
    </section>
  )
}

function ThemeCard() {
  const theme = useTheme()
  return (
    <section className="card">
      <h2>Affichage</h2>
      <Segmented label="Thème" value={theme} onChange={setTheme}
        options={[{ value: 'auto', label: 'Auto' }, { value: 'clair', label: 'Clair' }, { value: 'nuit', label: 'Nuit' }]} />
      <p className="muted small">Le mode nuit garde la charte Sunrise sur fond noir, pour la salle sombre ou le soir. Auto suit le réglage du téléphone.</p>
    </section>
  )
}

/**
 * Champ de phrase secrète : un champ texte masqué plutôt qu'un champ mot de passe, pour que le
 * navigateur ne propose jamais d'en générer un à la place de l'utilisateur (incident Crescent).
 */
function SecretField({ label, value, onChange, shown }: { label: string; value: string; onChange: (v: string) => void; shown: boolean }) {
  return (
    <label className="field"><span>{label}</span>
      <input className={shown ? 'input' : 'input secret'} type="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        data-1p-ignore data-lpignore="true" required minLength={8} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

const PHRASE_TEXT: Record<PassphraseMode, string> = {
  create: 'Choisis une phrase secrète. Tes données sont chiffrées avec elle avant de quitter le téléphone : sans elle, personne ne peut les lire, pas même Supabase. Note-la bien, elle ne peut pas être récupérée.',
  unlock: 'Saisis ta phrase secrète pour synchroniser cet appareil.',
  changed: 'La phrase secrète a été changée sur un autre appareil. Saisis la nouvelle pour reprendre la synchronisation.',
}

/** Choisir, saisir ou changer la phrase secrète. */
function PassphraseForm({ mode, onDone }: { mode: PassphraseMode | 'change'; onDone?: () => void }) {
  const [phrase, setPhrase] = useState('')
  const [again, setAgain] = useState('')
  const [shown, setShown] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const choosing = mode === 'create' || mode === 'change'
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setMessage('')
    try {
      await action()
      onDone?.()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Une erreur est survenue.')
    }
    setBusy(false)
  }
  const replace = async () => {
    if (await confirmAsk({
      title: 'Nouvelle phrase secrète ?',
      text: 'Les données de cet appareil seront renvoyées, chiffrées avec la nouvelle phrase. Ce qui n’est que sur le serveur, et pas sur ce téléphone, ne sera plus lisible. Les autres appareils demanderont la nouvelle phrase.',
      confirm: 'Changer la phrase',
      danger: true,
    })) await run(() => changePassphrase(phrase))
  }
  return (
    <form className="stack" onSubmit={(e) => {
      e.preventDefault()
      if (choosing && phrase !== again) return setMessage('Les deux phrases ne sont pas identiques.')
      if (mode === 'change') void replace()
      else void run(() => enterPassphrase(phrase))
    }}>
      {mode !== 'change' && <p className="muted">{PHRASE_TEXT[mode]}</p>}
      <SecretField label={mode === 'change' ? 'Nouvelle phrase secrète (8 caractères minimum)' : 'Phrase secrète (8 caractères minimum)'} value={phrase} onChange={setPhrase} shown={shown} />
      {choosing && <SecretField label="La même, une seconde fois" value={again} onChange={setAgain} shown={shown} />}
      <label className="show-secret"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Afficher ce que je tape</label>
      <button type="submit" className="btn btn-primary" disabled={busy || phrase.length < 8}>
        {busy ? 'Un instant…' : mode === 'create' ? 'Chiffrer et synchroniser' : mode === 'change' ? 'Changer la phrase' : 'Déverrouiller'}
      </button>
      {mode !== 'create' && mode !== 'change' && (
        <button type="button" className="btn btn-quiet" disabled={busy || phrase.length < 8} onClick={() => void replace()}>
          Phrase oubliée : utiliser celle-ci comme nouvelle phrase
        </button>
      )}
      {message && <p className="error" role="status">{message}</p>}
    </form>
  )
}

function SyncCard() {
  const { state, email, lastAt, error, passphrase } = useSyncStatus()
  const [changing, setChanging] = useState(false)
  const [form, setForm] = useState({ email: '', password: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setMessage('')
    try {
      await action()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Une erreur est survenue.')
    }
    setBusy(false)
  }

  if (state === 'unconfigured')
    return (
      <section className="card">
        <h2>Synchronisation</h2>
        <p className="muted">{import.meta.env.VITE_DEMO
          ? 'Désactivée dans la version de démonstration, pour que les fausses données n’arrivent jamais sur ton compte. Elle revient avec la vraie version.'
          : 'Tes données sont enregistrées sur cet appareil uniquement. Pour les retrouver sur plusieurs appareils, configure Supabase en suivant le fichier README du projet.'}</p>
      </section>
    )

  const signedIn = email !== null
  return (
    <section className="card">
      <h2>Synchronisation</h2>
      {state === 'other-account' ? (
        <>
          <p>Cet appareil contient les données d’un autre compte que {email}. Rien n’a été envoyé.</p>
          <button type="button" className="btn btn-danger" onClick={async () => {
            if (await confirmAsk({ title: 'Remplacer les données ?', text: `Les données de cet appareil seront effacées, puis remplacées par celles de ${email}. Ce qui n’a pas été synchronisé sera perdu.`, confirm: 'Effacer et remplacer', danger: true })) await run(replaceLocalData)
          }}>Utiliser le compte {email}</button>
        </>
      ) : state === 'needs-passphrase' && passphrase ? (
        <PassphraseForm mode={passphrase} />
      ) : state === 'offline' ? (
        <p className="muted">Hors ligne. Les saisies sont gardées ici et partiront au retour du réseau.</p>
      ) : signedIn ? (
        <p className="muted">{state === 'error' ? 'La dernière synchronisation a échoué.' : state === 'syncing' ? 'Synchronisation en cours…' : 'À jour.'} {lastAt && `Dernière réussite à ${new Date(lastAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`} Compte : {email}</p>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => signIn(form.email, form.password)) }}>
          <p className="muted">Connecte-toi avec le même compte sur chaque appareil.</p>
          <label className="field"><span>Adresse e-mail</span><input className="input" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="field"><span>Mot de passe (8 caractères minimum)</span><input className="input" type="password" autoComplete="current-password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <button type="submit" className="btn btn-primary" disabled={busy}>Se connecter</button>
          <button type="button" className="btn" disabled={busy || !form.email || form.password.length < 8} onClick={() => run(async () => {
            if (await signUp(form.email, form.password)) setMessage('Compte créé. Ouvre le lien reçu par e-mail, puis connecte-toi ici.')
          })}>Créer un compte</button>
        </form>
      )}
      {state === 'error' && error && <p className="error">{error}</p>}
      {message && <p role="status">{message}</p>}
      {signedIn && state !== 'other-account' && state !== 'needs-passphrase' && <button type="button" className="btn" disabled={state === 'syncing'} onClick={() => void syncNow()}>Synchroniser maintenant</button>}
      {signedIn && state === 'synced' && (changing
        ? <PassphraseForm mode="change" onDone={() => setChanging(false)} />
        : <button type="button" className="btn btn-quiet" onClick={() => setChanging(true)}>Changer la phrase secrète</button>)}
      {signedIn && state !== 'needs-passphrase' && state !== 'other-account' && <p className="muted small">Données chiffrées sur l’appareil avant l’envoi (AES-GCM), avec ta phrase secrète.</p>}
      {signedIn && <button type="button" className="btn btn-quiet" onClick={() => run(signOut)}>Se déconnecter</button>}
    </section>
  )
}

function BackupCard() {
  const [message, setMessage] = useState('')
  const save = async () => {
    const name = `meso-${isoDate()}.json`
    const file = new File([await exportBackup()], name, { type: 'application/json' })
    // Sur téléphone, le partage système permet de ranger le fichier où l'on veut.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file] })
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  return (
    <section className="card">
      <h2>Sauvegarde</h2>
      <p className="muted small">Un fichier avec toute ta programmation et tout ton historique. À l’import, la version la plus récente de chaque élément est gardée.</p>
      <button type="button" className="btn" onClick={save}><Download size={20} /> Exporter mes données</button>
      <label className="btn">
        <Upload size={20} /> Importer une sauvegarde
        <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          try {
            const n = await importBackup(await file.text())
            setMessage(n ? `${n} éléments importés.` : 'Rien de nouveau dans ce fichier.')
          } catch {
            setMessage('Ce fichier n’est pas une sauvegarde Sunrise valide. Rien n’a été modifié.')
          }
        }} />
      </label>
      {message && <p role="status">{message}</p>}
    </section>
  )
}

/** Animations des exercices : fichier personnel, gardé sur l'appareil et jamais publié avec l'application. */
function AnimationsCard() {
  const count = useLiveQuery(countAnimations)
  const [message, setMessage] = useState('')
  return (
    <section className="card">
      <h2>Animations des exercices</h2>
      <p className="muted small">Ton fichier d’animations reste sur cet appareil : il n’est ni publié, ni synchronisé, ni inclus dans la sauvegarde. Les animations remplacent les illustrations dans les fiches.</p>
      <label className="btn">
        <Upload size={20} /> {count ? 'Remplacer mes animations' : 'Importer mes animations'}
        <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setMessage('Import en cours…')
          try {
            setMessage(`${await importAnimations(await file.text())} animations importées.`)
          } catch {
            setMessage('Ce fichier n’est pas un fichier d’animations Sunrise. Rien n’a été modifié.')
          }
        }} />
      </label>
      {!!count && <button type="button" className="btn btn-quiet" onClick={async () => {
        await clearAnimations()
        setMessage('Animations retirées de cet appareil.')
      }}>Retirer les {count} animations</button>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}

/** Sources et licences, regroupées ici plutôt que sous chaque fiche. */
function CreditsCard() {
  const authors = [...new Set(Object.values(EXERCISE_IMAGES).map((i) => i.author).filter((a) => a !== 'contributeur wger'))].sort()
  const licenses = [...new Set(Object.values(EXERCISE_IMAGES).map((i) => i.license))].sort()
  return (
    <section className="card">
      <h2>Sources et crédits</h2>
      <dl className="credits">
        <dt>Illustrations des exercices</dt>
        <dd>wger.de, licences {licenses.join(' et ')}. Auteurs : {authors.join(', ')} et contributeurs wger. Chaque fiche indique son auteur.</dd>
        <dt>Police</dt>
        <dd>Inter (licence SIL Open Font).</dd>
      </dl>
      <p className="muted small">Version {__APP_VERSION__}</p>
    </section>
  )
}

/** Écran toujours allumé, et ce que voit l'appli quand l'écran se verrouille quand même. */
function ScreenCard({ keepAwake }: { keepAwake: boolean }) {
  const report = useWakeReport()
  const [copied, setCopied] = useState(false)
  return (
    <section className="card">
      <h2>Écran toujours allumé</h2>
      <Segmented label="Écran toujours allumé" value={keepAwake ? 'on' : 'off'} options={[{ value: 'off', label: 'Non' }, { value: 'on', label: 'Oui' }]}
        onChange={(v) => patch('settings', SETTINGS_ID, { keepAwake: v === 'on' })} />
      <p className="muted small">Avec « Oui », l’écran ne se met pas en veille tant que Sunrise est ouverte. Sinon, seulement pendant une séance, un chrono ou une course.</p>
      <details>
        <summary>Diagnostic</summary>
        <pre className="diag">{report.join('\n')}</pre>
        <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(report.join('\n')).then(() => setCopied(true)) }}>{copied ? 'Copié' : 'Copier le diagnostic'}</button>
      </details>
    </section>
  )
}
