// Where this person's body data comes from: Apple Health or WHOOP, chosen on the first
// screen and saved on the profile. WHOOP users see WHOOP's own Recovery and Strain;
// Apple Health users see Stoke's Readiness and training calories.
import { useProfile } from '@/lib/profile';
import type { DataSource } from '@/lib/session';

export function useDataSource(): DataSource {
  const { profile } = useProfile();
  return profile?.health_source === 'whoop' ? 'whoop' : 'apple';
}
