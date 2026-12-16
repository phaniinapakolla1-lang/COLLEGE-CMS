import { localISODate } from './dates';

export type CalendarSourceKind = 'event' | 'timetable' | 'assignment';

export interface CalendarEventItem {
  id: string;
  date: string; // YYYY-MM-DD (local)
  endDate: string; // YYYY-MM-DD (local)
  title: string;
  description?: string;
  type: 'holiday' | 'college_event' | 'department_event' | 'class_note';
  sourceKind: CalendarSourceKind;
  createdBy: string;
  ownerLabel: string;
  time?: string;
  startTimeInput?: string; // HH:MM
  endTimeInput?: string; // HH:MM
}

export function extractErrorMessage(error: unknown, fallback: string): string {
  if (!error) return fallback;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null) {
    const obj = error as { message?: unknown; details?: unknown };
    if (typeof obj.message === 'string' && obj.message.trim()) {
      const details = typeof obj.details === 'string' && obj.details.trim() ? ` (${obj.details.trim()})` : '';
      return `${obj.message.trim()}${details}`;
    }
  }
  if (typeof error === 'string' && error.trim()) return error.trim();
  return fallback;
}

export function spansCalendarDate(ev: Pick<CalendarEventItem, 'date' | 'endDate'>, iso: string): boolean {
  return iso >= ev.date && iso <= (ev.endDate || ev.date);
}

export function filterCalendarItems(
  items: CalendarEventItem[],
  opts: { sourceFilter: 'all' | CalendarSourceKind; searchQuery: string },
): CalendarEventItem[] {
  const q = opts.searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (opts.sourceFilter !== 'all' && item.sourceKind !== opts.sourceFilter) return false;
    if (q) {
      const hay = `${item.title} ${item.description || ''} ${item.ownerLabel} ${item.type}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function getLocalWeekDates(anchorIso: string): string[] {
  const base = new Date(`${anchorIso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return [];
  const sunday = new Date(base);
  sunday.setDate(base.getDate() - base.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + i);
    return localISODate(d);
  });
}

export interface IsolatedSourcesResult<TEv, TAsg, TSlot, TEnr> {
  events: TEv[];
  eventsError: string | null;
  assignments: TAsg[];
  assignmentsError: string | null;
  slots: TSlot[];
  slotsError: string | null;
  enrollments: TEnr[];
  enrollmentsError: string | null;
}

/**
 * Loads calendar events, assignments, timetable slots, and student enrollments independently.
 * A failure in one query never hides valid records returned by the others.
 */
export async function loadCalendarSourcesIsolated<TEv, TAsg, TSlot, TEnr>(loaders: {
  loadEvents: () => Promise<{ data: TEv[] | null; error: unknown }>;
  loadAssignments: () => Promise<{ data: TAsg[] | null; error: unknown }>;
  loadSlots: () => Promise<{ data: TSlot[] | null; error: unknown }>;
  loadEnrollments: () => Promise<{ data: TEnr[] | null; error: unknown }>;
}): Promise<IsolatedSourcesResult<TEv, TAsg, TSlot, TEnr>> {
  const [evOut, asgOut, slotOut, enrOut] = await Promise.allSettled([
    loaders.loadEvents(),
    loaders.loadAssignments(),
    loaders.loadSlots(),
    loaders.loadEnrollments(),
  ]);

  const unpack = <T,>(
    outcome: PromiseSettledResult<{ data: T[] | null; error: unknown }>,
    fallback: string,
  ): { data: T[]; error: string | null } => {
    if (outcome.status === 'rejected') {
      return { data: [], error: extractErrorMessage(outcome.reason, fallback) };
    }
    if (outcome.value.error) {
      return { data: [], error: extractErrorMessage(outcome.value.error, fallback) };
    }
    return { data: outcome.value.data || [], error: null };
  };

  const ev = unpack(evOut, 'Unable to load calendar events.');
  const asg = unpack(asgOut, 'Unable to load assignment deadlines.');
  const slot = unpack(slotOut, 'Unable to load weekly timetable.');
  const enr = unpack(enrOut, 'Unable to load class enrollments.');

  return {
    events: ev.data,
    eventsError: ev.error,
    assignments: asg.data,
    assignmentsError: asg.error,
    slots: slot.data,
    slotsError: slot.error,
    enrollments: enr.data,
    enrollmentsError: enr.error,
  };
}
