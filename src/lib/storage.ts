import type { BookingRecord, BusinessProfile, DaySchedule } from '../types';

const PROFILES_KEY = 'mapspec_profiles_v1';
const BOOKINGS_KEY = 'mapspec_bookings_v1';

export function loadProfiles(): BusinessProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: BusinessProfile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Ignore storage quota failures
  }
}

export function loadBookings(): BookingRecord[] {
  try {
    const raw = localStorage.getItem(BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBookings(bookings: BookingRecord[]): void {
  try {
    localStorage.setItem(BOOKINGS_KEY, JSON.stringify(bookings));
  } catch {
    // Ignore storage quota failures
  }
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function getScheduleForDate(hours: DaySchedule[], dateStr: string): DaySchedule | null {
  if (!dateStr) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return null;
  const dateObj = new Date(year, month - 1, day);
  const weekday = WEEKDAY_NAMES[dateObj.getDay()];
  return hours.find((h) => h.day.toLowerCase() === weekday.toLowerCase()) ?? null;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  const twelveHour = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (twelveHour) {
    let h = Number(twelveHour[1]);
    const m = Number(twelveHour[2]);
    const mer = twelveHour[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const twentyFour = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (twentyFour) {
    return Number(twentyFour[1]) * 60 + Number(twentyFour[2]);
  }
  return null;
}

export function formatMinutesToLabel(totalMinutes: number): string {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  const mer = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${mer}`;
}

export function generateTimeSlotsForDate(
  hours: DaySchedule[],
  dateStr: string,
  intervalMinutes: number,
  durationMinutes: number
): string[] {
  const schedule = getScheduleForDate(hours, dateStr);
  if (!schedule || schedule.closed) return [];
  const openMin = parseTimeToMinutes(schedule.open);
  const closeMin = parseTimeToMinutes(schedule.close);
  if (openMin === null || closeMin === null || closeMin <= openMin) return [];

  const step = Math.max(15, Math.min(intervalMinutes || 30, 120));
  const lastStart = closeMin - Math.min(durationMinutes || step, closeMin - openMin);
  const slots: string[] = [];
  for (let t = openMin; t <= lastStart; t += step) {
    slots.push(formatMinutesToLabel(t));
  }
  return slots;
}

export function getNextOpenDates(hours: DaySchedule[], count = 14): { date: string; label: string; dayShort: string; dayNum: string; closed: boolean }[] {
  const results = [];
  const today = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    const schedule = getScheduleForDate(hours, iso);
    results.push({
      date: iso,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: String(d.getDate()),
      closed: schedule ? schedule.closed : false,
    });
  }
  return results;
}

export function generateBookingReference(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `MS-${num}`;
}

export function exportBookingsToCsv(bookings: BookingRecord[], businessName: string): void {
  const headers = [
    'Reference',
    'Status',
    'Date',
    'Time Slot',
    'Service',
    'Duration (min)',
    'Price',
    'Customer Name',
    'Customer Phone',
    'Customer Email',
    'Notes',
  ];
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = bookings.map((b) =>
    [
      b.reference,
      b.status,
      b.date,
      b.timeSlot,
      b.serviceName,
      b.durationMinutes,
      `${b.currencySymbol}${b.servicePrice}`,
      b.customerName,
      b.customerPhone,
      b.customerEmail,
      b.notes,
    ]
      .map(escape)
      .join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-bookings.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
