// src/app/core/constants/church-sizes.ts
// ONE place for the "how many members" choices used at sign-up, in Admin > Users and in Admin > All churches.
// They follow the price ladder (Free 50, Starter 300, Growth 1,000, Large 3,000, Network 10,000, Enterprise above that).
// If you change a plan's member limit, change the matching line here.
export interface ChurchSizeOption { value: string; label: string; plan: string; }

export const CHURCH_SIZE_OPTIONS: ChurchSizeOption[] = [
  { value: '1-50',       label: '1 - 50 members',            plan: 'Free' },
  { value: '51-300',     label: '51 - 300 members',          plan: 'Starter' },
  { value: '301-1000',   label: '301 - 1,000 members',       plan: 'Growth' },
  { value: '1001-3000',  label: '1,001 - 3,000 members',     plan: 'Large' },
  { value: '3001-10000', label: '3,001 - 10,000 members',    plan: 'Network' },
  { value: '10000+',     label: 'More than 10,000 members',  plan: 'Enterprise' },
];

/** Values saved by the OLD sign-up form. Churches that signed up before the change keep showing correctly. */
const LEGACY: Record<string, string> = {
  '51-200': '51 - 200 members', '201-500': '201 - 500 members', '501-1000': '501 - 1,000 members', '1000+': '1,000+ members',
};

/** Readable text for any size value stored on a church (new or old). */
export function churchSizeLabel(value: string | null | undefined): string {
  if (!value) return '';
  const v = String(value).trim();
  return CHURCH_SIZE_OPTIONS.find((o) => o.value === v)?.label || LEGACY[v] || (/members/i.test(v) ? v : v + ' members');
}

/** The plan that fits the size (for the hint under the sign-up dropdown). Old values give no hint. */
export function planForSize(value: string | null | undefined): string {
  return CHURCH_SIZE_OPTIONS.find((o) => o.value === String(value || '').trim())?.plan || '';
}
