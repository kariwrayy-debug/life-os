// Kari's Custom 4-Week "Strong Comeback" Program
// Goal: Balanced strength, sculpting & weight loss (45-55 min, 3-4 days/wk)
// Equipment: Dumbbells, cables & machines (no squat rack required yet)
// Guardrails: Shoulder-friendly (NO dips, NO burpees, NO HIIT, assisted pull-up machine!)

export const STRONG_COMEBACK_PROGRAM = [
  // --- WEEK 1: Reset & Form (3 sets, 2-3 reps left in the tank) ---
  {
    week: 1,
    order: 1,
    name: "Lower Body · Glutes & Quads",
    focus: "Wk 1: Reset & Form • ~45-50 min",
    exercises: [
      { name: "Leg Press Machine", sets: 3, reps: "12", restSec: 75, cue: "Feet shoulder-width, smooth control down, don't lock knees." },
      { name: "Dumbbell Romanian Deadlift", sets: 3, reps: "10", restSec: 75, cue: "Push hips back, keep DBs close to thighs, feel hamstrings stretch." },
      { name: "Seated Leg Curl Machine", sets: 3, reps: "12", restSec: 60, cue: "Pause 1 sec at the squeeze, slow return." },
      { name: "DB Static Lunge (or Split Squat)", sets: 3, reps: "10 each", restSec: 60, cue: "Hold a rack/bench with one hand for balance if helpful." },
      { name: "Hip Abduction Machine", sets: 3, reps: "15", restSec: 45, cue: "Slight forward lean hits glutes more." },
      { name: "Incline Treadmill Walk", sets: 1, reps: "10 min", restSec: 0, cue: "3.0-3.2 mph, 4-6% incline — steady & sustainable, no running." }
    ]
  },
  {
    week: 1,
    order: 2,
    name: "Upper Body · Shoulder-Safe",
    focus: "Wk 1: Reset & Form • ~45-50 min",
    exercises: [
      { name: "Lat Pulldown Machine", sets: 3, reps: "12", restSec: 60, cue: "Pull elbows down to ribs — classic swimmer lats!" },
      { name: "Seated DB Chest Press", sets: 3, reps: "10", restSec: 60, cue: "Neutral or 45° elbow angle — gentle on shoulders." },
      { name: "Seated Cable Row", sets: 3, reps: "12", restSec: 60, cue: "Close neutral grip, squeeze shoulder blades together." },
      { name: "Assisted Pull-Up Machine", sets: 3, reps: "8", restSec: 75, cue: "Use plenty of counterweight — smooth full range." },
      { name: "Cable Rope Face Pulls", sets: 3, reps: "15", restSec: 45, cue: "Pull to forehead, rotate thumbs back — swimmer shoulder armor!" },
      { name: "DB Hammer Curls", sets: 2, reps: "12", restSec: 45, cue: "Elbows tucked, no swinging." },
      { name: "Cable Tricep Rope Pushdown", sets: 2, reps: "12", restSec: 45, cue: "Replaces dips — zero shoulder pinch!" },
      { name: "Easy Bike or Elliptical", sets: 1, reps: "8-10 min", restSec: 0, cue: "Conversational pace cool-down flush." }
    ]
  },
  {
    week: 1,
    order: 3,
    name: "Total Body · Sculpt & Strength",
    focus: "Wk 1: Reset & Form • ~45-50 min",
    exercises: [
      { name: "DB Goblet Squat (to Bench)", sets: 3, reps: "10", restSec: 75, cue: "Light tap on bench, drive up through whole foot." },
      { name: "Incline DB Chest Press", sets: 3, reps: "10", restSec: 60, cue: "30° bench, slightly angled DBs for shoulder comfort." },
      { name: "Single-Arm DB Row", sets: 3, reps: "10 each", restSec: 60, cue: "Hand & knee on bench, pull DB toward hip." },
      { name: "DB Glute Bridge", sets: 3, reps: "12", restSec: 60, cue: "2-second pause at the top, keep ribs down." },
      { name: "Leg Extension Machine", sets: 2, reps: "12", restSec: 45, cue: "Controlled tempo, squeeze quads at top." },
      { name: "Dead Bugs (Core)", sets: 3, reps: "8 each", restSec: 45, cue: "Press lower back flat into mat — great deep core work!" },
      { name: "Steady Incline Walk", sets: 1, reps: "8-10 min", restSec: 0, cue: "Easy finish to boost daily burn." }
    ]
  },
  {
    week: 1,
    order: 4,
    name: "Core, Glutes & Cardio Flow",
    focus: "Wk 1: Low-Impact & Flow • ~45 min",
    exercises: [
      { name: "DB Sumo Squat", sets: 3, reps: "12", restSec: 60, cue: "Wide stance, toes slightly out, upright chest." },
      { name: "Seated Cable Row (Tempo)", sets: 3, reps: "12", restSec: 60, cue: "2-second squeeze at chest for posture." },
      { name: "DB Lateral Raises (Light)", sets: 3, reps: "12", restSec: 45, cue: "Lift slightly forward (scapular plane) — shoulder-safe!" },
      { name: "Forearm Plank Hold", sets: 3, reps: "30s", restSec: 45, cue: "Squeeze glutes, breathe steadily." },
      { name: "Bird Dogs", sets: 2, reps: "10 each", restSec: 30, cue: "Slow & steady — hips stay level." },
      { name: "Steady Cardio (Walk / Bike / Swim)", sets: 1, reps: "15-20 min", restSec: 0, cue: "No HIIT, no burpees! Zone 2 steady pace." }
    ]
  },

  // --- WEEK 2: Build Rhythm (+1-2 reps or small weight bump!) ---
  {
    week: 2,
    order: 1,
    name: "Lower Body · Glutes & Quads",
    focus: "Wk 2: Add +1-2 reps or small weight bump",
    exercises: [
      { name: "Leg Press Machine", sets: 3, reps: "12-14", restSec: 75, cue: "Try +5-10 lbs from Week 1 OR hit 14 clean reps." },
      { name: "Dumbbell Romanian Deadlift", sets: 3, reps: "12", restSec: 75, cue: "Hinge slow (3 sec down), strong stand up." },
      { name: "Seated Leg Curl Machine", sets: 3, reps: "12-14", restSec: 60, cue: "Full squeeze, controlled release." },
      { name: "DB Static Lunge (or Split Squat)", sets: 3, reps: "10-12 each", restSec: 60, cue: "Keep front knee tracking over toes." },
      { name: "Hip Abduction Machine", sets: 3, reps: "15-18", restSec: 45, cue: "Pause 1 sec at widest point." },
      { name: "Incline Treadmill Walk", sets: 1, reps: "12 min", restSec: 0, cue: "3.1-3.3 mph, 5-6% incline." }
    ]
  },
  {
    week: 2,
    order: 2,
    name: "Upper Body · Shoulder-Safe",
    focus: "Wk 2: Add +1-2 reps or small weight bump",
    exercises: [
      { name: "Lat Pulldown Machine", sets: 3, reps: "12-14", restSec: 60, cue: "Chest tall, shoulders down away from ears." },
      { name: "Seated DB Chest Press", sets: 3, reps: "10-12", restSec: 60, cue: "Neutral or 45° elbow angle." },
      { name: "Seated Cable Row", sets: 3, reps: "12-14", restSec: 60, cue: "Drive elbows behind torso, pause 1 sec." },
      { name: "Assisted Pull-Up Machine", sets: 3, reps: "8-10", restSec: 75, cue: "Same counterweight for more reps, or notch it down 1 pin!" },
      { name: "Cable Rope Face Pulls", sets: 3, reps: "15", restSec: 45, cue: "Smooth control — great upper back posture." },
      { name: "DB Hammer Curls", sets: 3, reps: "12", restSec: 45, cue: "Up to 3 sets this week!" },
      { name: "Cable Tricep Rope Pushdown", sets: 3, reps: "12", restSec: 45, cue: "Split the rope at the bottom!" },
      { name: "Easy Bike or Elliptical", sets: 1, reps: "10 min", restSec: 0, cue: "Easy steady pace." }
    ]
  },
  {
    week: 2,
    order: 3,
    name: "Total Body · Sculpt & Strength",
    focus: "Wk 2: Add +1-2 reps or small weight bump",
    exercises: [
      { name: "DB Goblet Squat (to Bench)", sets: 3, reps: "12", restSec: 75, cue: "Try bumping DB up 5 lbs if Week 1 felt easy." },
      { name: "Incline DB Chest Press", sets: 3, reps: "10-12", restSec: 60, cue: "Gentle 30° bench angle." },
      { name: "Single-Arm DB Row", sets: 3, reps: "12 each", restSec: 60, cue: "Full stretch at bottom, pull to hip." },
      { name: "DB Glute Bridge", sets: 3, reps: "12-15", restSec: 60, cue: "2-second hold at top." },
      { name: "Leg Extension Machine", sets: 3, reps: "12", restSec: 45, cue: "Up to 3 sets!" },
      { name: "Dead Bugs (Core)", sets: 3, reps: "10 each", restSec: 45, cue: "Slow exhale as leg extends." },
      { name: "Steady Incline Walk", sets: 1, reps: "10 min", restSec: 0, cue: "Easy steady finish." }
    ]
  },
  {
    week: 2,
    order: 4,
    name: "Core, Glutes & Cardio Flow",
    focus: "Wk 2: Build endurance • ~45-50 min",
    exercises: [
      { name: "DB Sumo Squat", sets: 3, reps: "12-14", restSec: 60, cue: "Squeeze inner thighs & glutes on the way up." },
      { name: "Seated Cable Row (Tempo)", sets: 3, reps: "12-14", restSec: 60, cue: "Slow 3-second return." },
      { name: "DB Lateral Raises (Light)", sets: 3, reps: "12-15", restSec: 45, cue: "Slightly forward angle, stop at shoulder height." },
      { name: "Forearm Plank Hold", sets: 3, reps: "40s", restSec: 45, cue: "Up +10 sec from Week 1!" },
      { name: "Bird Dogs", sets: 3, reps: "10 each", restSec: 30, cue: "Hold 2 sec at full extension." },
      { name: "Steady Cardio (Walk / Bike / Swim)", sets: 1, reps: "18-20 min", restSec: 0, cue: "Steady Zone 2 — feels good, not wrecked." }
    ]
  },

  // --- WEEK 3: Volume Step (4th set on primary lifts!) ---
  {
    week: 3,
    order: 1,
    name: "Lower Body · Glutes & Quads",
    focus: "Wk 3: 4 sets on main lifts! • ~50-55 min",
    exercises: [
      { name: "Leg Press Machine", sets: 4, reps: "10-12", restSec: 90, cue: "4 working sets! Use your strongest clean weight." },
      { name: "Dumbbell Romanian Deadlift", sets: 4, reps: "10", restSec: 75, cue: "Flat back, hinge until hamstring stretch." },
      { name: "Seated Leg Curl Machine", sets: 3, reps: "12", restSec: 60, cue: "Smooth control both ways." },
      { name: "DB Static Lunge (or Split Squat)", sets: 3, reps: "12 each", restSec: 60, cue: "Strong front-heel push." },
      { name: "Hip Abduction Machine", sets: 3, reps: "15", restSec: 45, cue: "Bump up 1 pin if 15 felt easy." },
      { name: "Incline Treadmill Walk", sets: 1, reps: "12 min", restSec: 0, cue: "5-7% incline, steady pace." }
    ]
  },
  {
    week: 3,
    order: 2,
    name: "Upper Body · Shoulder-Safe",
    focus: "Wk 3: 4 sets on main lifts! • ~50-55 min",
    exercises: [
      { name: "Lat Pulldown Machine", sets: 4, reps: "10-12", restSec: 75, cue: "4 sets — pull strong & controlled." },
      { name: "Seated DB Chest Press", sets: 4, reps: "10", restSec: 75, cue: "Neutral grip stays happy on shoulders." },
      { name: "Seated Cable Row", sets: 3, reps: "12", restSec: 60, cue: "Heavy but clean — no leaning back." },
      { name: "Assisted Pull-Up Machine", sets: 3, reps: "8-10", restSec: 75, cue: "Try 1 notch less counterweight than Week 1!" },
      { name: "Cable Rope Face Pulls", sets: 3, reps: "15", restSec: 45, cue: "Great balance after pressing." },
      { name: "DB Hammer Curls", sets: 3, reps: "12", restSec: 45, cue: "Full range down and up." },
      { name: "Cable Tricep Rope Pushdown", sets: 3, reps: "12", restSec: 45, cue: "Keep elbows pinned to ribs." },
      { name: "Easy Bike or Elliptical", sets: 1, reps: "10 min", restSec: 0, cue: "Steady flush." }
    ]
  },
  {
    week: 3,
    order: 3,
    name: "Total Body · Sculpt & Strength",
    focus: "Wk 3: 4 sets on main lifts! • ~50-55 min",
    exercises: [
      { name: "DB Goblet Squat (to Bench)", sets: 4, reps: "10", restSec: 75, cue: "4 strong sets — chest proud!" },
      { name: "Incline DB Chest Press", sets: 3, reps: "10-12", restSec: 60, cue: "Smooth press, soft lockout." },
      { name: "Single-Arm DB Row", sets: 4, reps: "10 each", restSec: 60, cue: "4 sets per side." },
      { name: "DB Glute Bridge", sets: 3, reps: "15", restSec: 60, cue: "Slow 2s squeeze at top." },
      { name: "Leg Extension Machine", sets: 3, reps: "12-15", restSec: 45, cue: "Burnout finish on quads." },
      { name: "Dead Bugs (Core)", sets: 3, reps: "10 each", restSec: 45, cue: "Lower back glued down." },
      { name: "Steady Incline Walk", sets: 1, reps: "10 min", restSec: 0, cue: "Easy Zone 2 finish." }
    ]
  },
  {
    week: 3,
    order: 4,
    name: "Core, Glutes & Cardio Flow",
    focus: "Wk 3: Sculpt & Cardio • ~50 min",
    exercises: [
      { name: "DB Sumo Squat", sets: 4, reps: "12", restSec: 60, cue: "4 sets — control the bottom." },
      { name: "Seated Cable Row (Tempo)", sets: 3, reps: "12", restSec: 60, cue: "2s squeeze, 3s return." },
      { name: "DB Lateral Raises (Light)", sets: 3, reps: "15", restSec: 45, cue: "Keep shoulders relaxed, no shrugging." },
      { name: "Forearm Plank Hold", sets: 3, reps: "45s", restSec: 45, cue: "Strong breathing!" },
      { name: "Bird Dogs", sets: 3, reps: "12 each", restSec: 30, cue: "Pause 2s on every rep." },
      { name: "Steady Cardio (Walk / Bike / Swim)", sets: 1, reps: "20 min", restSec: 0, cue: "Celebrate how much easier this feels!" }
    ]
  },

  // --- WEEK 4: Strength Peak (8-10 reps on main lifts, bump weight slightly!) ---
  {
    week: 4,
    order: 1,
    name: "Lower Body · Glutes & Quads",
    focus: "Wk 4: Strength Peak (8-10 reps heavier!) • ~55 min",
    exercises: [
      { name: "Leg Press Machine", sets: 4, reps: "8-10", restSec: 90, cue: "Peak week! Slight bump in weight for 8-10 strong reps." },
      { name: "Dumbbell Romanian Deadlift", sets: 4, reps: "8-10", restSec: 90, cue: "Your strongest clean DB weight yet." },
      { name: "Seated Leg Curl Machine", sets: 3, reps: "10-12", restSec: 60, cue: "Heavy & controlled." },
      { name: "DB Static Lunge (or Split Squat)", sets: 3, reps: "10 each", restSec: 60, cue: "Step up DBs if Week 3 felt solid!" },
      { name: "Hip Abduction Machine", sets: 3, reps: "15", restSec: 45, cue: "Squeeze & hold every rep." },
      { name: "Incline Treadmill Walk", sets: 1, reps: "12-15 min", restSec: 0, cue: "5-7% incline steady walk." }
    ]
  },
  {
    week: 4,
    order: 2,
    name: "Upper Body · Shoulder-Safe",
    focus: "Wk 4: Strength Peak (8-10 reps heavier!) • ~55 min",
    exercises: [
      { name: "Lat Pulldown Machine", sets: 4, reps: "8-10", restSec: 75, cue: "Try 1 pin heavier than Week 1!" },
      { name: "Seated DB Chest Press", sets: 4, reps: "8-10", restSec: 75, cue: "Keep elbows tucked/neutral — strong press." },
      { name: "Seated Cable Row", sets: 4, reps: "10", restSec: 60, cue: "Solid posture, big squeeze." },
      { name: "Assisted Pull-Up Machine", sets: 3, reps: "8-10", restSec: 75, cue: "Compare your counterweight to Week 1!" },
      { name: "Cable Rope Face Pulls", sets: 3, reps: "15", restSec: 45, cue: "Strong rear delts & healthy shoulders." },
      { name: "DB Hammer Curls", sets: 3, reps: "10-12", restSec: 45, cue: "Steady, strict reps." },
      { name: "Cable Tricep Rope Pushdown", sets: 3, reps: "10-12", restSec: 45, cue: "Strong lockout." },
      { name: "Easy Bike or Elliptical", sets: 1, reps: "10 min", restSec: 0, cue: "Cool down & celebrate!" }
    ]
  },
  {
    week: 4,
    order: 3,
    name: "Total Body · Sculpt & Strength",
    focus: "Wk 4: Strength Peak • ~55 min",
    exercises: [
      { name: "DB Goblet Squat (to Bench)", sets: 4, reps: "8-10", restSec: 90, cue: "Test a slightly heavier DB — squat rack ready soon!" },
      { name: "Incline DB Chest Press", sets: 4, reps: "8-10", restSec: 75, cue: "Smooth & strong." },
      { name: "Single-Arm DB Row", sets: 4, reps: "10 each", restSec: 60, cue: "Compare weight to Week 1!" },
      { name: "DB Glute Bridge", sets: 3, reps: "12-15", restSec: 60, cue: "Pause 2s at top." },
      { name: "Leg Extension Machine", sets: 3, reps: "12", restSec: 45, cue: "Strong finish." },
      { name: "Dead Bugs (Core)", sets: 3, reps: "12 each", restSec: 45, cue: "Slow & controlled." },
      { name: "Steady Incline Walk", sets: 1, reps: "10-12 min", restSec: 0, cue: "Easy Zone 2 finish." }
    ]
  },
  {
    week: 4,
    order: 4,
    name: "Core, Glutes & Cardio Flow",
    focus: "Wk 4: Cycle Finale • ~50 min",
    exercises: [
      { name: "DB Sumo Squat", sets: 4, reps: "10-12", restSec: 60, cue: "Heaviest clean DB of the month!" },
      { name: "Seated Cable Row (Tempo)", sets: 3, reps: "12", restSec: 60, cue: "Crisp posture, slow return." },
      { name: "DB Lateral Raises (Light)", sets: 3, reps: "15", restSec: 45, cue: "Smooth burn, no neck tension." },
      { name: "Forearm Plank Hold", sets: 3, reps: "60s", restSec: 45, cue: "Full minute goal — you got this!" },
      { name: "Bird Dogs", sets: 3, reps: "12 each", restSec: 30, cue: "Steady hips & breath." },
      { name: "Steady Cardio (Walk / Bike / Swim)", sets: 1, reps: "20-25 min", restSec: 0, cue: "Cycle 1 complete — ready for Cycle 2!" }
    ]
  }
];
