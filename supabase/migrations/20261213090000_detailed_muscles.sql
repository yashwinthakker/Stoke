-- 13 Dec 2026: track the muscles gym-goers train separately (heads of biceps, triceps,
-- quads, hamstrings, calves; abs vs obliques; upper vs lower chest...) and add exercises
-- such as hammer curls that target them. Ids match src/lib/muscles.ts.

update public.exercises set primary_muscles = '{lower_chest}', secondary_muscles = '{upper_chest,front_delts,triceps_lateral,triceps_long}' where id = 'bench_press';
update public.exercises set primary_muscles = '{upper_chest,front_delts}', secondary_muscles = '{lower_chest,triceps_lateral}' where id = 'incline_db_press';
update public.exercises set primary_muscles = '{lower_chest}', secondary_muscles = '{upper_chest,front_delts,triceps_lateral,abs,serratus}' where id = 'push_up';
update public.exercises set primary_muscles = '{front_delts}', secondary_muscles = '{side_delts,triceps_lateral,triceps_long,traps,abs,serratus}' where id = 'overhead_press';
update public.exercises set primary_muscles = '{side_delts}', secondary_muscles = '{traps}' where id = 'lateral_raise';
update public.exercises set primary_muscles = '{lower_chest,triceps_lateral,triceps_long}', secondary_muscles = '{front_delts}' where id = 'dip';
update public.exercises set primary_muscles = '{triceps_lateral}', secondary_muscles = '{triceps_long}' where id = 'triceps_pushdown';
update public.exercises set primary_muscles = '{lats}', secondary_muscles = '{biceps_long,biceps_short,brachialis,mid_back,rear_delts,forearm_flexors}' where id = 'pull_up';
update public.exercises set primary_muscles = '{lats}', secondary_muscles = '{biceps_short,biceps_long,mid_back,brachialis}' where id = 'lat_pulldown';
update public.exercises set primary_muscles = '{mid_back,lats}', secondary_muscles = '{biceps_long,rear_delts,lower_back,brachialis,forearm_flexors}' where id = 'barbell_row';
update public.exercises set primary_muscles = '{mid_back,lats}', secondary_muscles = '{biceps_long,rear_delts,brachialis}' where id = 'seated_cable_row';
update public.exercises set primary_muscles = '{rear_delts}', secondary_muscles = '{mid_back,traps}' where id = 'face_pull';
update public.exercises set primary_muscles = '{biceps_long,biceps_short}', secondary_muscles = '{brachialis,forearm_flexors}' where id = 'biceps_curl';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,glutes_max}', secondary_muscles = '{adductors,hamstrings_inner,lower_back,abs}' where id = 'back_squat';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner}', secondary_muscles = '{glutes_max,abs,mid_back,adductors}' where id = 'front_squat';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,glutes_max}', secondary_muscles = '{adductors,hamstrings_inner}' where id = 'leg_press';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,glutes_max}', secondary_muscles = '{glutes_med,adductors,hamstrings_outer,abs}' where id = 'lunge';
update public.exercises set primary_muscles = '{hamstrings_outer,hamstrings_inner,glutes_max,lower_back}', secondary_muscles = '{traps,mid_back,forearm_flexors,quads_outer,adductors}' where id = 'deadlift';
update public.exercises set primary_muscles = '{hamstrings_outer,hamstrings_inner,glutes_max}', secondary_muscles = '{lower_back,forearm_flexors,adductors}' where id = 'romanian_deadlift';
update public.exercises set primary_muscles = '{glutes_max}', secondary_muscles = '{glutes_med,hamstrings_outer,hamstrings_inner}' where id = 'hip_thrust';
update public.exercises set primary_muscles = '{hamstrings_outer,hamstrings_inner}', secondary_muscles = '{calves}' where id = 'leg_curl';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner}', secondary_muscles = '{}' where id = 'leg_extension';
update public.exercises set primary_muscles = '{calves}', secondary_muscles = '{soleus}' where id = 'calf_raise';
update public.exercises set primary_muscles = '{abs}', secondary_muscles = '{obliques,front_delts,serratus}' where id = 'plank';
update public.exercises set primary_muscles = '{abs}', secondary_muscles = '{obliques,forearm_flexors,lats}' where id = 'hanging_leg_raise';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,glutes_max}', secondary_muscles = '{calves,lower_chest,triceps_lateral,abs}' where id = 'sled_push';
update public.exercises set primary_muscles = '{hamstrings_outer,hamstrings_inner,mid_back}', secondary_muscles = '{biceps_long,glutes_max,forearm_flexors,lats}' where id = 'sled_pull';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,front_delts}', secondary_muscles = '{glutes_max,triceps_lateral,abs}' where id = 'wall_ball';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,glutes_max,lower_chest}', secondary_muscles = '{triceps_lateral,abs,calves}' where id = 'burpee_broad_jump';
update public.exercises set primary_muscles = '{forearm_flexors,traps}', secondary_muscles = '{abs,obliques,glutes_med}' where id = 'farmers_carry';
update public.exercises set primary_muscles = '{quads_outer,quads_middle,quads_inner,glutes_max}', secondary_muscles = '{abs,mid_back,glutes_med}' where id = 'sandbag_lunge';
update public.exercises set primary_muscles = '{lats,quads_middle,quads_outer}', secondary_muscles = '{mid_back,biceps_long,hamstrings_outer,hamstrings_inner,abs}' where id = 'rowing_erg';
update public.exercises set primary_muscles = '{lats,triceps_long}', secondary_muscles = '{abs,front_delts}' where id = 'ski_erg';

insert into public.exercises (id, name, primary_muscles, secondary_muscles, equipment, is_bodyweight) values
  ('hammer_curl', 'Hammer curl', '{brachialis,brachioradialis}', '{biceps_long,forearm_flexors}', 'dumbbell', false),
  ('preacher_curl', 'Preacher curl', '{biceps_short}', '{brachialis}', 'ez_bar', false),
  ('incline_db_curl', 'Incline dumbbell curl', '{biceps_long}', '{biceps_short,brachialis}', 'dumbbell', false),
  ('reverse_curl', 'Reverse curl', '{brachioradialis,forearm_extensors}', '{brachialis}', 'ez_bar', false),
  ('wrist_curl', 'Wrist curl', '{forearm_flexors}', '{}', 'dumbbell', false),
  ('overhead_triceps_extension', 'Overhead triceps extension', '{triceps_long}', '{triceps_lateral}', 'dumbbell', false),
  ('close_grip_bench', 'Close-grip bench press', '{triceps_lateral,triceps_long}', '{lower_chest,front_delts}', 'barbell', false),
  ('incline_bench_press', 'Incline bench press', '{upper_chest}', '{front_delts,triceps_lateral,lower_chest}', 'barbell', false),
  ('cable_fly', 'Cable fly', '{lower_chest}', '{upper_chest,front_delts}', 'cable', false),
  ('low_to_high_fly', 'Low-to-high cable fly', '{upper_chest}', '{front_delts}', 'cable', false),
  ('shrug', 'Shrug', '{traps}', '{forearm_flexors}', 'dumbbell', false),
  ('reverse_fly', 'Reverse fly', '{rear_delts}', '{mid_back}', 'dumbbell', false),
  ('crunch', 'Crunch', '{abs}', '{}', 'bodyweight', true),
  ('cable_crunch', 'Cable crunch', '{abs}', '{obliques}', 'cable', false),
  ('russian_twist', 'Russian twist', '{obliques}', '{abs}', 'bodyweight', true),
  ('side_plank', 'Side plank', '{obliques}', '{glutes_med,abs}', 'bodyweight', true),
  ('woodchopper', 'Cable woodchopper', '{obliques}', '{abs,serratus}', 'cable', false),
  ('back_extension', 'Back extension', '{lower_back}', '{glutes_max,hamstrings_outer,hamstrings_inner}', 'bodyweight', true),
  ('hip_abduction', 'Hip abduction', '{glutes_med}', '{}', 'machine', false),
  ('hip_adduction', 'Hip adduction', '{adductors}', '{}', 'machine', false),
  ('bulgarian_split_squat', 'Bulgarian split squat', '{quads_outer,quads_middle,quads_inner,glutes_max}', '{glutes_med,adductors}', 'dumbbell', false),
  ('seated_calf_raise', 'Seated calf raise', '{soleus}', '{calves}', 'machine', false),
  ('tibialis_raise', 'Tibialis raise', '{tibialis}', '{}', 'bodyweight', true),
  ('chin_up', 'Chin-up', '{lats,biceps_short}', '{biceps_long,brachialis,mid_back}', 'bodyweight', true)
on conflict (id) do update set name = excluded.name, primary_muscles = excluded.primary_muscles,
  secondary_muscles = excluded.secondary_muscles, equipment = excluded.equipment, is_bodyweight = excluded.is_bodyweight;
