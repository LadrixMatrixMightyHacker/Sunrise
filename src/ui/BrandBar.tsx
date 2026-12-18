import { Settings as Gear } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { isoDate } from '../domain/dates'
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

/**
 * Partie droite de l'en-tête des onglets (review du 18/12) : le logo SUNRISE et les réglages, sur une
 * seule ligne avec le nom de l'onglet. Plus d'état de synchronisation ni de date : l'état reste dans
 * Réglages > Synchronisation.
 */
export function BrandBar() {
  return (
    <div className="brand-bar">
      <span className="brand"><SunriseLogo /></span>
      <Link to="/reglages" className="icon-btn" aria-label="Réglages"><Gear size={22} /></Link>
    </div>
  )
}
