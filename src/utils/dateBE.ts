export const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
] as const;

export const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
] as const;

export function toBEYear(ceYear: number): number {
  return ceYear + 543;
}

export function toCEYear(beYear: number): number {
  return beYear - 543;
}

/**
 * Formats ISO YYYY-MM-DD as DD/MM/BBBB (Buddhist Era) e.g. 08/12/2569
 */
export function formatDateBE(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate || '-';
  const dd = String(parts.day).padStart(2, '0');
  const mm = String(parts.month).padStart(2, '0');
  const bbbb = String(toBEYear(parts.year));
  return `${dd}/${mm}/${bbbb}`;
}

/**
 * Formats ISO YYYY-MM-DD as short Thai BE date e.g. 8 ธ.ค. 2569
 */
export function formatDateThaiShort(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate || '-';
  const monthLabel = THAI_MONTHS_SHORT[parts.month - 1] ?? String(parts.month);
  return `${parts.day} ${monthLabel} ${toBEYear(parts.year)}`;
}

/**
 * Formats ISO YYYY-MM-DD as full Thai BE date e.g. 8 ธันวาคม พ.ศ. 2569
 */
export function formatDateThaiFull(isoDate: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate || '-';
  const monthLabel = THAI_MONTHS[parts.month - 1] ?? String(parts.month);
  return `${parts.day} ${monthLabel} พ.ศ. ${toBEYear(parts.year)}`;
}

/**
 * Formats month (1-12 or 'all') and CE year to Thai tax period label in BE
 */
export function formatTaxPeriodThai(month: number | 'all', yearCE: number): string {
  const yearBE = toBEYear(yearCE);
  if (month === 'all') {
    return `ตลอดปีภาษี พ.ศ. ${yearBE}`;
  }
  const monthName = THAI_MONTHS[month - 1] ?? '';
  return `เดือน ${monthName} พ.ศ. ${yearBE}`;
}

export function parseIsoDateParts(
  isoDate: string
): { year: number; month: number; day: number } | null {
  if (typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Parses flexible date inputs (YYYY-MM-DD in CE or BE, DD/MM/YYYY in CE or BE, or Date ISO strings)
 * and normalizes to ISO CE YYYY-MM-DD.
 */
export function parseFlexibleDateToISO(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD (or BE year >= 2400)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    let year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year >= 2400) year = toCEYear(year);
    if (isValidCalendarDate(year, month, day)) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (CE or BE)
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year >= 2400) year = toCEYear(year);
    if (isValidCalendarDate(year, month, day)) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
