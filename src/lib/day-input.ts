// Typing and showing a calendar day: DD/MM/YYYY where there is no date picker (web),
// YYYY-MM-DD everywhere in data.

/** Reads DD/MM/YYYY (or YYYY-MM-DD) into YYYY-MM-DD; null if empty, 'invalid' if not a real future date. */
export function parseDate(text: string): string | null | 'invalid' {
  const t = text.trim();
  if (!t) return null;
  let y: number, m: number, d: number;
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = t.match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
  else return 'invalid';
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return 'invalid';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (date < today || y > today.getFullYear() + 3) return 'invalid';
  return isoDay(date);
}

export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const showDate = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');
export const fromIso = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`) : null);
