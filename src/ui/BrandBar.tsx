import { Settings as Gear } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { capitalize, fmtDay, isoDate } from '../domain/dates'
import { SyncBadge } from '../sync/SyncBadge'
import { SunriseLogo } from './index'

/** Date du jour, remise à jour quand l'application revient au premier plan. */
export function useToday() {
  const [today, setToday] = useState(isoDate())
  useEffect(() => {
    const update = () => setToday(isoDate())
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return today
}

/** Partie droite de l'en-tête des onglets : synchronisation, logo SUNRISE avec la date dessous, réglages. */
export function BrandBar() {
  const today = useToday()
  return (
    <div className="brand-bar">
      <SyncBadge />
      <span className="brand"><SunriseLogo /><small className="brand-date">{capitalize(fmtDay(today))}</small></span>
      <Link to="/reglages" className="icon-btn" aria-label="Réglages"><Gear size={22} /></Link>
    </div>
  )
}
