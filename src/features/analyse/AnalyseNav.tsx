import { SubNav } from '../../ui'

/** Sous-onglets d'Analyse, chacun à sa propre adresse. */
export const AnalyseNav = () => (
  <SubNav label="Vue de l’analyse" links={[
    { to: '/analyse', label: 'Général' }, { to: '/analyse/suivi', label: 'Suivi' },
    { to: '/analyse/exercices', label: 'Exercices' }, { to: '/analyse/poids', label: 'Poids' },
  ]} />
)
