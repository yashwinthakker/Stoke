// Stoke's exercise list: the 57 already in the database (their ids never change, so logged sets
// stay attached) and the ones added with the 3D demonstrations. Muscles, steps, cues and mistakes
// live in exercise-guide.ts; how each one moves lives in rig-moves.ts.

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'kettlebell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'ez_bar'
  | 'trap_bar'
  | 'smith'
  | 'landmine'
  | 'sandbag'
  | 'medicine_ball'
  | 'sled'
  | 'rower'
  | 'skierg'
  | 'bike'
  | 'treadmill'
  | 'rope'
  | 'box'
  | 'band';

export type ListedExercise = { id: string; name: string; equipment: Equipment; bodyweight?: true; isNew?: true };

export const EXERCISE_LIST: ListedExercise[] = [
  // Chest
  { id: 'bench_press', name: 'Bench press', equipment: 'barbell' },
  { id: 'incline_bench_press', name: 'Incline bench press', equipment: 'barbell' },
  { id: 'decline_bench_press', name: 'Decline bench press', equipment: 'barbell', isNew: true },
  { id: 'close_grip_bench', name: 'Close-grip bench press', equipment: 'barbell' },
  { id: 'db_bench_press', name: 'Dumbbell bench press', equipment: 'dumbbell', isNew: true },
  { id: 'incline_db_press', name: 'Incline dumbbell press', equipment: 'dumbbell' },
  { id: 'machine_chest_press', name: 'Machine chest press', equipment: 'machine', isNew: true },
  { id: 'db_fly', name: 'Dumbbell fly', equipment: 'dumbbell', isNew: true },
  { id: 'incline_db_fly', name: 'Incline dumbbell fly', equipment: 'dumbbell', isNew: true },
  { id: 'cable_fly', name: 'Cable fly', equipment: 'cable' },
  { id: 'high_to_low_fly', name: 'High-to-low cable fly', equipment: 'cable', isNew: true },
  { id: 'low_to_high_fly', name: 'Low-to-high cable fly', equipment: 'cable' },
  { id: 'pec_deck', name: 'Pec deck', equipment: 'machine', isNew: true },
  { id: 'push_up', name: 'Push-up', equipment: 'bodyweight', bodyweight: true },
  { id: 'incline_push_up', name: 'Incline push-up', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'decline_push_up', name: 'Decline push-up', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'diamond_push_up', name: 'Diamond push-up', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'dip', name: 'Dip', equipment: 'bodyweight', bodyweight: true },

  // Back
  { id: 'deadlift', name: 'Deadlift', equipment: 'barbell' },
  { id: 'rack_pull', name: 'Rack pull', equipment: 'barbell', isNew: true },
  { id: 'barbell_row', name: 'Barbell row', equipment: 'barbell' },
  { id: 'pendlay_row', name: 'Pendlay row', equipment: 'barbell', isNew: true },
  { id: 't_bar_row', name: 'T-bar row', equipment: 'landmine', isNew: true },
  { id: 'one_arm_db_row', name: 'One-arm dumbbell row', equipment: 'dumbbell', isNew: true },
  { id: 'chest_supported_row', name: 'Chest-supported row', equipment: 'dumbbell', isNew: true },
  { id: 'seated_cable_row', name: 'Seated cable row', equipment: 'cable' },
  { id: 'single_arm_cable_row', name: 'Single-arm cable row', equipment: 'cable', isNew: true },
  { id: 'machine_row', name: 'Machine row', equipment: 'machine', isNew: true },
  { id: 'inverted_row', name: 'Inverted row', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'lat_pulldown', name: 'Lat pulldown', equipment: 'cable' },
  { id: 'close_grip_pulldown', name: 'Close-grip pulldown', equipment: 'cable', isNew: true },
  { id: 'single_arm_pulldown', name: 'Single-arm pulldown', equipment: 'cable', isNew: true },
  { id: 'straight_arm_pulldown', name: 'Straight-arm pulldown', equipment: 'cable', isNew: true },
  { id: 'pull_up', name: 'Pull-up', equipment: 'bodyweight', bodyweight: true },
  { id: 'chin_up', name: 'Chin-up', equipment: 'bodyweight', bodyweight: true },
  { id: 'assisted_pull_up', name: 'Assisted pull-up', equipment: 'machine', isNew: true },
  { id: 'db_pullover', name: 'Dumbbell pullover', equipment: 'dumbbell', isNew: true },
  { id: 'face_pull', name: 'Face pull', equipment: 'cable' },
  { id: 'shrug', name: 'Shrug', equipment: 'dumbbell' },
  { id: 'good_morning', name: 'Good morning', equipment: 'barbell', isNew: true },
  { id: 'back_extension', name: 'Back extension', equipment: 'bodyweight', bodyweight: true },
  { id: 'superman', name: 'Superman', equipment: 'bodyweight', bodyweight: true, isNew: true },

  // Shoulders
  { id: 'overhead_press', name: 'Overhead press', equipment: 'barbell' },
  { id: 'push_press', name: 'Push press', equipment: 'barbell', isNew: true },
  { id: 'db_shoulder_press', name: 'Dumbbell shoulder press', equipment: 'dumbbell', isNew: true },
  { id: 'arnold_press', name: 'Arnold press', equipment: 'dumbbell', isNew: true },
  { id: 'machine_shoulder_press', name: 'Machine shoulder press', equipment: 'machine', isNew: true },
  { id: 'landmine_press', name: 'Landmine press', equipment: 'landmine', isNew: true },
  { id: 'lateral_raise', name: 'Lateral raise', equipment: 'dumbbell' },
  { id: 'cable_lateral_raise', name: 'Cable lateral raise', equipment: 'cable', isNew: true },
  { id: 'front_raise', name: 'Front raise', equipment: 'dumbbell', isNew: true },
  { id: 'upright_row', name: 'Upright row', equipment: 'barbell', isNew: true },
  { id: 'reverse_fly', name: 'Reverse fly', equipment: 'dumbbell' },
  { id: 'cable_rear_delt_fly', name: 'Cable rear delt fly', equipment: 'cable', isNew: true },
  { id: 'y_raise', name: 'Y raise', equipment: 'dumbbell', isNew: true },

  // Arms
  { id: 'biceps_curl', name: 'Biceps curl', equipment: 'dumbbell' },
  { id: 'barbell_curl', name: 'Barbell curl', equipment: 'barbell', isNew: true },
  { id: 'ez_bar_curl', name: 'EZ-bar curl', equipment: 'ez_bar', isNew: true },
  { id: 'hammer_curl', name: 'Hammer curl', equipment: 'dumbbell' },
  { id: 'incline_db_curl', name: 'Incline dumbbell curl', equipment: 'dumbbell' },
  { id: 'preacher_curl', name: 'Preacher curl', equipment: 'ez_bar' },
  { id: 'concentration_curl', name: 'Concentration curl', equipment: 'dumbbell', isNew: true },
  { id: 'spider_curl', name: 'Spider curl', equipment: 'dumbbell', isNew: true },
  { id: 'cable_curl', name: 'Cable curl', equipment: 'cable', isNew: true },
  { id: 'zottman_curl', name: 'Zottman curl', equipment: 'dumbbell', isNew: true },
  { id: 'reverse_curl', name: 'Reverse curl', equipment: 'ez_bar' },
  { id: 'triceps_pushdown', name: 'Triceps pushdown', equipment: 'cable' },
  { id: 'rope_pushdown', name: 'Rope pushdown', equipment: 'cable', isNew: true },
  { id: 'overhead_triceps_extension', name: 'Overhead triceps extension', equipment: 'dumbbell' },
  { id: 'cable_overhead_extension', name: 'Cable overhead extension', equipment: 'cable', isNew: true },
  { id: 'skull_crusher', name: 'Skull crusher', equipment: 'ez_bar', isNew: true },
  { id: 'triceps_kickback', name: 'Triceps kickback', equipment: 'dumbbell', isNew: true },
  { id: 'bench_dip', name: 'Bench dip', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'wrist_curl', name: 'Wrist curl', equipment: 'dumbbell' },
  { id: 'reverse_wrist_curl', name: 'Reverse wrist curl', equipment: 'dumbbell', isNew: true },

  // Legs
  { id: 'back_squat', name: 'Back squat', equipment: 'barbell' },
  { id: 'front_squat', name: 'Front squat', equipment: 'barbell' },
  { id: 'goblet_squat', name: 'Goblet squat', equipment: 'dumbbell', isNew: true },
  { id: 'sumo_squat', name: 'Sumo squat', equipment: 'dumbbell', isNew: true },
  { id: 'hack_squat', name: 'Hack squat', equipment: 'machine', isNew: true },
  { id: 'leg_press', name: 'Leg press', equipment: 'machine' },
  { id: 'jump_squat', name: 'Jump squat', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'wall_sit', name: 'Wall sit', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'lunge', name: 'Walking lunge', equipment: 'dumbbell' },
  { id: 'reverse_lunge', name: 'Reverse lunge', equipment: 'dumbbell', isNew: true },
  { id: 'lateral_lunge', name: 'Lateral lunge', equipment: 'dumbbell', isNew: true },
  { id: 'split_squat', name: 'Split squat', equipment: 'dumbbell', isNew: true },
  { id: 'bulgarian_split_squat', name: 'Bulgarian split squat', equipment: 'dumbbell' },
  { id: 'step_up', name: 'Step-up', equipment: 'dumbbell', isNew: true },
  { id: 'romanian_deadlift', name: 'Romanian deadlift', equipment: 'barbell' },
  { id: 'db_rdl', name: 'Dumbbell Romanian deadlift', equipment: 'dumbbell', isNew: true },
  { id: 'single_leg_rdl', name: 'Single-leg Romanian deadlift', equipment: 'dumbbell', isNew: true },
  { id: 'sumo_deadlift', name: 'Sumo deadlift', equipment: 'barbell', isNew: true },
  { id: 'trap_bar_deadlift', name: 'Trap-bar deadlift', equipment: 'trap_bar', isNew: true },
  { id: 'hip_thrust', name: 'Hip thrust', equipment: 'barbell' },
  { id: 'glute_bridge', name: 'Glute bridge', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'kettlebell_swing', name: 'Kettlebell swing', equipment: 'kettlebell', isNew: true },
  { id: 'cable_kickback', name: 'Cable glute kickback', equipment: 'cable', isNew: true },
  { id: 'leg_extension', name: 'Leg extension', equipment: 'machine' },
  { id: 'leg_curl', name: 'Leg curl', equipment: 'machine' },
  { id: 'lying_leg_curl', name: 'Lying leg curl', equipment: 'machine', isNew: true },
  { id: 'nordic_curl', name: 'Nordic curl', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'hip_abduction', name: 'Hip abduction', equipment: 'machine' },
  { id: 'hip_adduction', name: 'Hip adduction', equipment: 'machine' },
  { id: 'calf_raise', name: 'Calf raise', equipment: 'machine' },
  { id: 'seated_calf_raise', name: 'Seated calf raise', equipment: 'machine' },
  { id: 'tibialis_raise', name: 'Tibialis raise', equipment: 'bodyweight', bodyweight: true },
  { id: 'box_jump', name: 'Box jump', equipment: 'box', bodyweight: true, isNew: true },

  // Core
  { id: 'plank', name: 'Plank', equipment: 'bodyweight', bodyweight: true },
  { id: 'side_plank', name: 'Side plank', equipment: 'bodyweight', bodyweight: true },
  { id: 'crunch', name: 'Crunch', equipment: 'bodyweight', bodyweight: true },
  { id: 'sit_up', name: 'Sit-up', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'bicycle_crunch', name: 'Bicycle crunch', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'reverse_crunch', name: 'Reverse crunch', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'lying_leg_raise', name: 'Lying leg raise', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'v_up', name: 'V-up', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'hollow_hold', name: 'Hollow hold', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'dead_bug', name: 'Dead bug', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'bird_dog', name: 'Bird dog', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'mountain_climber', name: 'Mountain climber', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'ab_wheel', name: 'Ab wheel rollout', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'russian_twist', name: 'Russian twist', equipment: 'bodyweight', bodyweight: true },
  { id: 'hanging_leg_raise', name: 'Hanging leg raise', equipment: 'bodyweight', bodyweight: true },
  { id: 'toes_to_bar', name: 'Toes to bar', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'cable_crunch', name: 'Cable crunch', equipment: 'cable' },
  { id: 'woodchopper', name: 'Cable woodchopper', equipment: 'cable' },
  { id: 'pallof_press', name: 'Pallof press', equipment: 'cable', isNew: true },
  { id: 'cable_side_bend', name: 'Cable side bend', equipment: 'cable', isNew: true },

  // HYROX and conditioning
  { id: 'sled_push', name: 'Sled push', equipment: 'sled' },
  { id: 'sled_pull', name: 'Sled pull', equipment: 'sled' },
  { id: 'ski_erg', name: 'SkiErg', equipment: 'skierg' },
  { id: 'rowing_erg', name: 'Rowing (erg)', equipment: 'rower' },
  { id: 'burpee_broad_jump', name: 'Burpee broad jump', equipment: 'bodyweight', bodyweight: true },
  { id: 'burpee', name: 'Burpee', equipment: 'bodyweight', bodyweight: true, isNew: true },
  { id: 'farmers_carry', name: 'Farmers carry', equipment: 'kettlebell' },
  { id: 'sandbag_lunge', name: 'Sandbag lunge', equipment: 'sandbag' },
  { id: 'sandbag_carry', name: 'Sandbag front carry', equipment: 'sandbag', isNew: true },
  { id: 'wall_ball', name: 'Wall ball', equipment: 'medicine_ball' },
  { id: 'med_ball_slam', name: 'Medicine ball slam', equipment: 'medicine_ball', isNew: true },
  { id: 'thruster', name: 'Thruster', equipment: 'barbell', isNew: true },
  { id: 'battle_ropes', name: 'Battle ropes', equipment: 'rope', isNew: true },
  { id: 'box_step_over', name: 'Box step-over', equipment: 'box', bodyweight: true, isNew: true },
  { id: 'jump_rope', name: 'Jump rope', equipment: 'rope', isNew: true },
  { id: 'assault_bike', name: 'Air bike', equipment: 'bike', isNew: true },
  { id: 'treadmill_run', name: 'Treadmill run', equipment: 'treadmill', isNew: true },
];
