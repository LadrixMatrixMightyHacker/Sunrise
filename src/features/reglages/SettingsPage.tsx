import { Download, Upload } from 'lucide-react'
import { useState } from 'react'
import { exportBackup, importBackup, patch } from '../../db/repo'
import { SETTINGS_ID } from '../../db/seed'
import { isoDate } from '../../domain/dates'
import { FORMULAS, MAX_REPS_FOR_1RM } from '../../domain/oneRm'
import { replaceLocalData, signIn, signOut, signUp, syncNow, useSyncStatus } from '../../sync/manager'
import { confirmAsk, Page, Segmented } from '../../ui'
import { useSettings } from '../../ui/data'
import { setTheme, useTheme } from '../../ui/theme'
import { EXERCISE_IMAGES } from '../../db/exerciseImages'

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
      <SyncCard />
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

function SyncCard() {
  const { state, email, lastAt, error } = useSyncStatus()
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
        <p className="muted">Tes données sont enregistrées sur cet appareil uniquement. Pour les retrouver sur plusieurs appareils, configure Supabase en suivant le fichier README du projet.</p>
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
      {signedIn && state !== 'other-account' && <button type="button" className="btn" disabled={state === 'syncing'} onClick={() => void syncNow()}>Synchroniser maintenant</button>}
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
        <dt>Muscles sollicités</dt>
        <dd>free-exercise-db (domaine public).</dd>
        <dt>Schéma du corps</dt>
        <dd>react-body-highlighter (licence MIT).</dd>
        <dt>Police</dt>
        <dd>Inter (licence SIL Open Font).</dd>
      </dl>
    </section>
  )
}
