// Illustrations wger.de (https://wger.de), licences Creative Commons, rangées dans public/exercices.
// Un seul type d'illustration dans Sunrise : le dessin au trait (review 6). Charte : docs/charte-illustrations.md.
// Préparation : niveaux de gris, cadre 480 × 360, sujet recadré et centré, début et fin du mouvement côte à côte.
export interface ExerciseImage { file: string; author: string; license: string; wger: number; title: string }

export const EXERCISE_IMAGES: Record<string, ExerciseImage> = {
  'ex-squat-avant': { file: 'squat-avant.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 257, title: "Front Squats" },
  'ex-bench': { file: 'bench.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 73, title: "Bench Press" },
  'ex-incline': { file: 'incline.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 537, title: "Incline Bench Press - Dumbbell" },
  'ex-press': { file: 'press.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 566, title: "Shoulder Press, Barbell" },
  'ex-row': { file: 'row.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 83, title: "Bent Over Rowing" },
  'ex-curl': { file: 'curl.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 91, title: "Biceps Curls With Barbell" },
  'ex-pullup': { file: 'pullup.webp', author: "Imobard", license: 'CC BY-SA 4.0', wger: 475, title: "Pull-ups" },
  'ex-dips': { file: 'dips.webp', author: "cshep442", license: 'CC BY-SA 4.0', wger: 194, title: "Dips" },
  'ex-swing': { file: 'swing.webp', author: "contributeur wger", license: 'CC BY-SA 4.0', wger: 960, title: "Kettlebell Swing" },
  'ex-lunge': { file: 'lunge.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 206, title: "Dumbbell Lunges Walking" },
  'ex-deadlift': { file: 'deadlift.webp', author: "Everkinetic", license: 'CC BY-SA 3.0', wger: 484, title: "Rack Deadlift" },
}
