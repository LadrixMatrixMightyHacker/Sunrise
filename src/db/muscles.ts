/**
 * Muscles sollicités par les exercices de la bibliothèque Sunrise, dans le vocabulaire de
 * free-exercise-db (https://github.com/yuhonas/free-exercise-db, domaine public) : `source` donne
 * l'exercice d'origine. Sans `source` (kick-boxing, rotation thoracique), absent de cette base :
 * renseigné par Sunrise. Seuls les muscles sont repris, pas les photos.
 */
export type Muscle = 'abdominals' | 'abductors' | 'adductors' | 'biceps' | 'calves' | 'chest' | 'forearms' | 'glutes' | 'hamstrings' | 'lats' | 'lower back' | 'middle back' | 'neck' | 'quadriceps' | 'shoulders' | 'traps' | 'triceps'

export interface MuscleInfo { primary: Muscle[]; secondary: Muscle[]; source?: string }

export const MUSCLES: Record<string, MuscleInfo> = {
  'ex-squat': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings", "lower back"], source: "Barbell Squat" },
  'ex-squat-avant': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Front Barbell Squat" },
  'ex-bench': { primary: ["chest"], secondary: ["shoulders", "triceps"], source: "Barbell Bench Press - Medium Grip" },
  'ex-incline': { primary: ["chest"], secondary: ["shoulders", "triceps"], source: "Incline Dumbbell Press" },
  'ex-deadlift': { primary: ["lower back"], secondary: ["calves", "forearms", "glutes", "hamstrings", "lats", "middle back", "quadriceps", "traps"], source: "Barbell Deadlift" },
  'ex-rdl': { primary: ["hamstrings"], secondary: ["calves", "glutes", "lower back"], source: "Romanian Deadlift" },
  'ex-press': { primary: ["shoulders"], secondary: ["triceps"], source: "Standing Military Press" },
  'ex-row': { primary: ["middle back"], secondary: ["biceps", "lats", "shoulders"], source: "Bent Over Barbell Row" },
  'ex-pullup': { primary: ["lats"], secondary: ["biceps", "middle back"], source: "Pullups" },
  'ex-dips': { primary: ["triceps"], secondary: ["chest", "shoulders"], source: "Dips - Triceps Version" },
  'ex-hip-thrust': { primary: ["glutes"], secondary: ["calves", "hamstrings"], source: "Barbell Hip Thrust" },
  'ex-lunge': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Dumbbell Lunges" },
  'ex-curl': { primary: ["biceps"], secondary: ["forearms"], source: "Barbell Curl" },
  'ex-clean': { primary: ["hamstrings"], secondary: ["calves", "forearms", "glutes", "lower back", "middle back", "quadriceps", "shoulders", "traps", "triceps"], source: "Power Clean" },
  'ex-endurance': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Running, Treadmill" },
  'ex-sortie-longue': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Running, Treadmill" },
  'ex-tempo': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Running, Treadmill" },
  'ex-fractionne': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Running, Treadmill" },
  'ex-vma': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Running, Treadmill" },
  'ex-cotes': { primary: ["abdominals"], secondary: [], source: "Wind Sprints" },
  'ex-trail': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Trail Running/Walking" },
  'ex-recup': { primary: ["quadriceps"], secondary: ["glutes", "hamstrings"], source: "Jogging, Treadmill" },
  'ex-rameur': { primary: ["quadriceps"], secondary: ["biceps", "calves", "glutes", "hamstrings", "lower back", "middle back"], source: "Rowing, Stationary" },
  'ex-velo': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Bicycling" },
  'ex-vtt': { primary: ["quadriceps"], secondary: ["calves", "glutes", "hamstrings"], source: "Bicycling" },
  'ex-corde': { primary: ["quadriceps"], secondary: ["calves", "hamstrings"], source: "Rope Jumping" },
  'ex-shadow': { primary: ["shoulders"], secondary: ["triceps", "abdominals", "calves"], source: "Shadow Boxing" },
  'ex-burpees': { primary: ["quadriceps"], secondary: ["chest", "shoulders", "abdominals", "hamstrings", "calves"], source: "Burpees" },
  'ex-swing': { primary: ["hamstrings"], secondary: ["calves", "glutes", "lower back", "shoulders"], source: "One-Arm Kettlebell Swings" },
  'ex-farmer': { primary: ["forearms"], secondary: ["abdominals", "glutes", "hamstrings", "lower back", "quadriceps", "traps"], source: "Farmer's Walk" },
  'ex-gainage': { primary: ["abdominals"], secondary: [], source: "Plank" },
  'ex-box-jump': { primary: ["hamstrings"], secondary: ["abductors", "adductors", "calves", "glutes", "quadriceps"], source: "Front Box Jump" },
  'ex-medball': { primary: ["abdominals"], secondary: ["lats", "shoulders"], source: "One-Arm Medicine Ball Slam" },
  'ex-hanches': { primary: ["abductors"], secondary: ["adductors"], source: "Standing Hip Circles" },
  'ex-epaules': { primary: ["shoulders"], secondary: ["biceps", "chest"], source: "Round The World Shoulder Stretch" },
  'ex-chevilles': { primary: ["calves"], secondary: [], source: "Ankle Circles" },
  'ex-ischios': { primary: ["hamstrings"], secondary: [], source: "Hamstring Stretch" },
  'ex-psoas': { primary: ["quadriceps"], secondary: ["quadriceps"], source: "Kneeling Hip Flexor" },
  'ex-adducteurs': { primary: ["adductors"], secondary: [], source: "Adductor" },
  'ex-pectoraux': { primary: ["chest"], secondary: ["shoulders"], source: "Chest And Front Of Shoulder Stretch" },
  'ex-sac': { primary: ["shoulders", "abdominals"], secondary: ["chest", "triceps", "calves", "quadriceps"] },
  'ex-paos': { primary: ["shoulders", "abdominals"], secondary: ["chest", "triceps", "calves", "quadriceps"] },
  'ex-technique': { primary: ["shoulders", "abdominals"], secondary: ["quadriceps", "calves", "glutes"] },
  'ex-sparring': { primary: ["shoulders", "abdominals"], secondary: ["chest", "triceps", "quadriceps", "calves", "glutes"] },
  'ex-thoracique': { primary: ["middle back"], secondary: ["abdominals", "lats"] },
}

export const MUSCLE_NAMES: Record<Muscle, string> = {
  abdominals: 'Abdominaux', abductors: 'Abducteurs', adductors: 'Adducteurs', biceps: 'Biceps', calves: 'Mollets', chest: 'Pectoraux',
  forearms: 'Avant-bras', glutes: 'Fessiers', hamstrings: 'Ischio-jambiers', lats: 'Grands dorsaux', 'lower back': 'Lombaires',
  'middle back': 'Milieu du dos', neck: 'Cou', quadriceps: 'Quadriceps', shoulders: 'Épaules', traps: 'Trapèzes', triceps: 'Triceps',
}
