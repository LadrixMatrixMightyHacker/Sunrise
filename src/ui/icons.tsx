import {
  Activity, Anchor, ArrowUpFromLine, BicepsFlexed, Bike, Dumbbell, Flame, Footprints, Gauge, Goal, Hand, HandFist, HeartPulse,
  Kayak, Medal, Mountain, Move, PersonStanding, Rabbit, Repeat, Route, Shield, StretchHorizontal, Swords, Target, Timer, Trophy,
  Volleyball, Waves, Weight, Wind, Zap, type LucideIcon,
} from 'lucide-react'
import type { Exercise } from '../domain/types'

/** Icônes proposées aux exercices et catégories. La clé est stockée en base. */
export const ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell, biceps: BicepsFlexed, weight: Weight, 'arrow-up': ArrowUpFromLine, footprints: Footprints, route: Route,
  gauge: Gauge, rabbit: Rabbit, mountain: Mountain, timer: Timer, 'heart-pulse': HeartPulse, activity: Activity, bike: Bike,
  waves: Waves, kayak: Kayak, wind: Wind, repeat: Repeat, fist: HandFist, hand: Hand, swords: Swords, shield: Shield, target: Target,
  flame: Flame, zap: Zap, person: PersonStanding, stretch: StretchHorizontal, move: Move, anchor: Anchor, goal: Goal,
  ball: Volleyball, medal: Medal, trophy: Trophy,
}
/** Noms lus par les lecteurs d'écran. */
export const COLOR_NAMES: Record<string, string> = { blue: 'bleu', green: 'vert', teal: 'turquoise', red: 'rouge', orange: 'orange', violet: 'violet', pink: 'rose', gray: 'gris' }
export const COLORS = ['blue', 'green', 'teal', 'red', 'orange', 'violet', 'pink', 'gray']

export function Glyph({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? Dumbbell
  return <Icon size={size} strokeWidth={2} aria-hidden />
}

export function ExerciseIcon({ exercise, color, large }: { exercise: Pick<Exercise, 'icon' | 'image'>; color?: string; large?: boolean }) {
  return (
    <span className={`tile ${large ? 'tile-lg' : ''}`} data-color={color ?? 'gray'}>
      {exercise.image ? <img src={exercise.image} alt="" /> : <Glyph name={exercise.icon} size={large ? 30 : 20} />}
    </span>
  )
}