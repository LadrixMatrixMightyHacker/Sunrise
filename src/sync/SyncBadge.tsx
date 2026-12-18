import { Cloud, CloudAlert, CloudOff, KeyRound, RefreshCw } from 'lucide-react'
import { Link } from 'react-router'
import { useSyncStatus, type SyncState } from './manager'

const VIEW: Partial<Record<SyncState, [typeof Cloud, string]>> = {
  offline: [CloudOff, 'Hors ligne, saisies gardées sur le téléphone'],
  syncing: [RefreshCw, 'Synchronisation en cours'],
  synced: [Cloud, 'Synchronisé'],
  'signed-out': [CloudOff, 'Non connecté, données sur ce téléphone seulement'],
  'other-account': [CloudAlert, 'Synchronisation bloquée, voir les réglages'],
  'needs-passphrase': [KeyRound, 'Phrase secrète à saisir, voir les réglages'],
  error: [CloudAlert, 'Échec de la synchronisation, voir les réglages'],
}

export function SyncBadge() {
  const { state } = useSyncStatus()
  const view = VIEW[state]
  if (!view) return null
  const [Icon, label] = view
  return <Link to="/reglages" className="icon-btn muted" aria-label={label} title={label}><Icon size={20} /></Link>
}