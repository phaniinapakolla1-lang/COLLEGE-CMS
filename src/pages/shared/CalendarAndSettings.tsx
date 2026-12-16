import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DrivePhotoImg } from '../../components/HallTicketSheet';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, Edit3, Lock, Plus, RefreshCw, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useSemester } from '../../contexts/SemesterContext';
import { isDemoProfile, isSupabaseConfigured, supabase } from '../../lib/supabase';
import { loadHoverGuideEnabled, saveHoverGuideEnabled } from '../../lib/beginnerMode';
import { DEFAULT_AVATAR_ICONS } from '../../lib/avatarIcons';
import { ACCENT_MIX_PRESETS, ACCENT_SOLID_PRESETS, CardSurfaceMode, compressImageFileToDataUrl, CustomTextColorPrefs, DEFAULT_LIQUID_GLASS_PREFS, DEFAULT_SIDEBAR_PREFS, DEFAULT_TEXT_COLOR_PREFS, FONT_OPTIONS, LiquidGlassPrefs, loadAccentPrefs, loadFontPref, loadGlassVisibility, loadLiquidGlassPrefs, loadLocalWallpaper, loadSidebarPrefs, loadTextColorPrefs, loadWallpaperBlur, loadWallpaperToneMode, saveAccentPrefs, saveFontPref, saveGlassVisibility, saveLiquidGlassPrefs, saveLocalWallpaper, saveSidebarPrefs, saveTextColorPrefs, saveWallpaperBlur, saveWallpaperToneMode, SIDEBAR_COLOR_PRESETS, SidebarPrefs, TEXT_COLOR_PRESETS, ThemeAccentPrefs, ThemeMode, WallpaperToneMode } from '../../lib/localPrefs';
import { localISODate, localToUtcIso } from '../../lib/dates';
import { CalendarEventItem, CalendarSourceKind, extractErrorMessage, filterCalendarItems, getLocalWeekDates, loadCalendarSourcesIsolated, spansCalendarDate } from '../../lib/calendarUtils';

const OWNER_LABEL: Record<string, string> = { holiday: 'Admin', college_event: 'Admin', department_event: 'HOD', class_note: 'Faculty' };
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const toTimeInput = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '09:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const mapRow = (d: any): CalendarEventItem => ({
  id: d.id,
  date: localISODate(new Date(d.start_at)),
  endDate: localISODate(new Date(d.end_at || d.start_at)),
  title: d.title,
  description: d.description || '',
  type: d.event_type,
  sourceKind: 'event',
  createdBy: d.created_by,
  ownerLabel: OWNER_LABEL[d.event_type] || 'Admin',
  time: `${fmtTime(d.start_at)} – ${fmtTime(d.end_at)}`,
  startTimeInput: toTimeInput(d.start_at),
  endTimeInput: toTimeInput(d.end_at || d.start_at),
});
const EVENT_COLUMNS = 'id, title, description, event_type, start_at, end_at, created_by';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarPage: React.FC = () => {
  const { profile } = useAuth();
  const { selectedClassSectionId } = useSemester();
  const isAdmin = profile?.role === 'admin';
  const isHod = profile?.role === 'hod';
  const isFaculty = profile?.role === 'faculty';
  const isExamController = profile?.role === 'exam_controller';
  const canCreate = isAdmin || isHod || isFaculty || isExamController;

  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'agenda' | 'history'>('month');
  const [sourceFilter, setSourceFilter] = useState<'all' | CalendarSourceKind>('all');
  const [eventTypeFilter, setEventTypeFilter] = useState<'all' | CalendarEventItem['type']>('all');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [calNotice, setCalNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [timetableError, setTimetableError] = useState<string | null>(null);
  const [assignmentsError, setAssignmentsError] = useState<string | null>(null);

  const demoMode = isDemoProfile(profile);
  const now = new Date();
  const [viewYear, setViewYear] = useState(demoMode ? 2026 : now.getFullYear());
  const [viewMonth, setViewMonth] = useState(demoMode ? 10 : now.getMonth());
  const [selectedDate, setSelectedDate] = useState(demoMode ? '2026-11-20' : localISODate(now));
  const [endDate, setEndDate] = useState(demoMode ? '2026-11-20' : localISODate(now));

  const [events, setEvents] = useState<CalendarEventItem[]>(
    demoMode
      ? [
          { id: 'e1', date: '2026-11-18', endDate: '2026-11-18', title: 'DBMS Assignment 01 Deadline', description: 'Submit Drive link before 11:59 PM', type: 'class_note', sourceKind: 'assignment', createdBy: 'demo-faculty', ownerLabel: 'Faculty' },
          { id: 'e2', date: '2026-11-22', endDate: '2026-11-22', title: 'OS Project Review', description: 'Lab 302 · Programme A · Sec A', type: 'class_note', sourceKind: 'event', createdBy: 'demo-faculty', ownerLabel: 'Faculty' },
          { id: 'e3', date: '2026-11-25', endDate: '2026-11-28', title: 'Annual Tech Symposium', description: 'College-wide auditorium event', type: 'college_event', sourceKind: 'event', createdBy: 'demo-admin', ownerLabel: 'Admin' },
        ]
      : []
  );

  const [mySections, setMySections] = useState<Array<{ id: string; label: string }>>([]);
  const [sectionId, setSectionId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [eventType, setEventType] = useState<'college_event' | 'holiday' | 'department_event' | 'class_note'>(isAdmin || isExamController ? 'college_event' : isHod ? 'department_event' : 'class_note');
  const [saving, setSaving] = useState(false);

  const loadAllSources = useCallback(async () => {
    if (!isSupabaseConfigured || !profile || profile.id.startsWith('demo-')) return;
    setLoading(true);
    setEventsError(null);
    setTimetableError(null);
    setAssignmentsError(null);
    try {
      const result = await loadCalendarSourcesIsolated<any, any, any, any>({
        loadEvents: async () => {
          const r = await supabase.from('calendar_events').select(EVENT_COLUMNS).order('start_at', { ascending: true });
          return { data: r.data, error: r.error };
        },
        loadAssignments: async () => {
          const r = await supabase.from('assignments').select('id, title, description, due_at, state, teaching_assignments(class_section_id)').eq('state', 'published').not('due_at', 'is', null);
          return { data: r.data, error: r.error };
        },
        loadSlots: async () => {
          const r = await supabase.from('weekly_schedule_slots').select('id, day_of_week, start_time, end_time, room, teaching_assignments(faculty_id, class_section_id, profiles:faculty_id(full_name), subjects(code, name), class_sections(name, section_code))');
          return { data: r.data, error: r.error };
        },
        loadEnrollments: async () => {
          if (profile.role !== 'student') return { data: [], error: null };
          if (selectedClassSectionId) return { data: [{ class_section_id: selectedClassSectionId }], error: null };
          const r = await supabase.from('enrollments').select('class_section_id').eq('student_id', profile.id).eq('is_active', true);
          return { data: r.data, error: r.error };
        },
      });

      setEventsError(result.eventsError);
      setAssignmentsError(result.assignmentsError);
      setTimetableError(result.slotsError);

      const manualEvents = result.events.map(mapRow);
      const studentSectionIds = new Set(result.enrollments.map((row: any) => row.class_section_id));

      const assignmentEvents: CalendarEventItem[] = result.assignments
        .filter((a: any) => a.due_at && (profile.role !== 'student' || studentSectionIds.has(a.teaching_assignments?.class_section_id)))
        .map((a: any) => {
          const due = new Date(a.due_at);
          const date = localISODate(due);
          return {
            id: `assignment-${a.id}`,
            date,
            endDate: date,
            title: `Assignment due: ${a.title}`,
            description: a.description || 'Published assignment deadline',
            type: 'class_note' as const,
            sourceKind: 'assignment' as const,
            createdBy: 'system',
            ownerLabel: 'Assignment',
            time: fmtTime(a.due_at),
          };
        });

      const timetableEvents: CalendarEventItem[] = [];
      if (!result.slotsError) {
        const from = new Date(); from.setDate(from.getDate() - 30); from.setHours(0, 0, 0, 0);
        const until = new Date(); until.setDate(until.getDate() + 180); until.setHours(23, 59, 59, 999);
        for (const slot of result.slots) {
          const assignment = slot.teaching_assignments;
          if (!assignment) continue;
          if (profile.role === 'faculty' && assignment.faculty_id !== profile.id) continue;
          if (profile.role === 'student' && !studentSectionIds.has(assignment.class_section_id)) continue;
          const cls = assignment.class_sections;
          const subject = assignment.subjects;
          const faculty = assignment.profiles;
          const weekday = Number(slot.day_of_week) % 7;
          for (const cursor = new Date(from); cursor <= until; cursor.setDate(cursor.getDate() + 1)) {
            if (cursor.getDay() !== weekday) continue;
            const date = localISODate(cursor);
            timetableEvents.push({
              id: `timetable-${slot.id}-${date}`,
              date, endDate: date,
              title: `${subject?.code || 'Class'} · ${subject?.name || 'Timetable'}`,
              description: `${cls?.name || 'Class'}${cls?.section_code ? ` · Section ${cls.section_code}` : ''} · ${faculty?.full_name || 'Faculty'}${slot.room ? ` · ${slot.room}` : ''}`,
              type: 'class_note',
              sourceKind: 'timetable',
              createdBy: 'system',
              ownerLabel: 'Timetable',
              time: `${String(slot.start_time).slice(0, 5)} – ${String(slot.end_time).slice(0, 5)}`,
            });
          }
        }
      }

      const allEvents = [...manualEvents, ...assignmentEvents, ...timetableEvents];
      const uniqueEvents = [...new Map(allEvents.map((event) => [event.id, event])).values()];
      setEvents(uniqueEvents.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')));
    } catch (err) {
      setCalNotice(extractErrorMessage(err, 'Unable to load calendar data.'));
    } finally {
      setLoading(false);
    }
  }, [profile?.id, profile?.role, selectedClassSectionId]);

  useEffect(() => {
    void loadAllSources();
    if (!isSupabaseConfigured || !profile || profile.id.startsWith('demo-')) return;
    if (profile.role === 'faculty') {
      supabase
        .from('teaching_assignments')
        .select('class_section_id, class_sections(name, section_code)')
        .eq('faculty_id', profile.id)
        .then(({ data }) => {
          const seen = new Map<string, string>();
          (data || []).forEach((d: any) => {
            if (d.class_sections) seen.set(d.class_section_id, `${d.class_sections.name} · Sec ${d.class_sections.section_code}`);
          });
          const list = [...seen.entries()].map(([id, label]) => ({ id, label }));
          setMySections(list);
          if (list.length > 0) setSectionId((cur) => cur || list[0].id);
        });
    }
  }, [loadAllSources, profile?.id, profile?.role]);

  const dateFilterInvalid = Boolean(dateFromFilter && dateToFilter && dateFromFilter > dateToFilter);
  const filteredEvents = useMemo(() => {
    if (dateFilterInvalid) return [];
    return filterCalendarItems(events, { sourceFilter, searchQuery }).filter((item) => {
      if (eventTypeFilter !== 'all' && item.type !== eventTypeFilter) return false;
      const itemEnd = item.endDate || item.date;
      if (dateFromFilter && itemEnd < dateFromFilter) return false;
      if (dateToFilter && item.date > dateToFilter) return false;
      return true;
    });
  }, [events, sourceFilter, searchQuery, eventTypeFilter, dateFromFilter, dateToFilter, dateFilterInvalid]);

  const calendarYears = useMemo(() => {
    const years = new Set<number>();
    const currentYear = new Date().getFullYear();
    for (let year = currentYear - 5; year <= currentYear + 5; year += 1) years.add(year);
    years.add(viewYear);
    for (const item of events) {
      const startYear = Number(item.date.slice(0, 4));
      const endYear = Number((item.endDate || item.date).slice(0, 4));
      if (Number.isInteger(startYear) && startYear > 1900) years.add(startYear);
      if (Number.isInteger(endYear) && endYear > 1900) years.add(endYear);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [events, viewYear]);

  const jumpToCalendarPeriod = (year: number, month: number) => {
    const next = new Date(year, month, 1);
    const iso = localISODate(next);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDate(iso);
    setEndDate(iso);
  };

  const resetCalendarFilters = () => {
    setSourceFilter('all');
    setEventTypeFilter('all');
    setDateFromFilter('');
    setDateToFilter('');
    setSearchQuery('');
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const weekDates = useMemo(() => getLocalWeekDates(selectedDate), [selectedDate]);

  const stepPeriod = (delta: -1 | 1) => {
    if (viewMode === 'month' || viewMode === 'agenda') {
      const next = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(next.getFullYear());
      setViewMonth(next.getMonth());
      const iso = localISODate(next);
      setSelectedDate(iso);
      setEndDate(iso);
      return;
    }
    const base = new Date(`${selectedDate}T00:00:00`);
    base.setDate(base.getDate() + (viewMode === 'week' ? delta * 7 : delta));
    const iso = localISODate(base);
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setSelectedDate(iso);
    setEndDate(iso);
  };

  const goToday = () => {
    const d = new Date();
    const iso = localISODate(d);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(iso);
    setEndDate(iso);
  };

  // Admin can manage & delete ANY calendar event (including historical & other faculty updates).
  // Faculty / HOD can manage & delete ONLY events they themselves created (createdBy === profile.id).
  // Students can NEVER edit or delete any event.
  const canManage = (ev: CalendarEventItem) =>
    ev.sourceKind === 'event' && (
      isAdmin ||
      ((isHod || isFaculty || isExamController) && Boolean(profile?.id) && ev.createdBy === profile?.id)
    );

  const startEditing = (ev: CalendarEventItem) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description || '');
    setSelectedDate(ev.date);
    setEndDate(ev.endDate || ev.date);
    if (ev.startTimeInput) setStartTime(ev.startTimeInput);
    if (ev.endTimeInput) setEndTime(ev.endTimeInput);
    if ((isAdmin || isExamController) && (ev.type === 'college_event' || ev.type === 'holiday' || ev.type === 'class_note')) {
      setEventType(ev.type);
    }
    setCalNotice('');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate || !title.trim() || !profile) return;
    const effectiveEnd = endDate && endDate >= selectedDate ? endDate : selectedDate;
    if (effectiveEnd === selectedDate && endTime < startTime) {
      setCalNotice('End time must be after or equal to start time.');
      return;
    }
    const finalType = isAdmin || isExamController ? eventType : isHod ? 'department_event' : 'class_note';
    const ownerLabel = isAdmin ? 'Admin' : isExamController ? 'Exam Controller' : isHod ? 'HOD' : 'Faculty';
    if (isFaculty && !demoMode && !editingId && !sectionId) {
      setCalNotice('Select one of your classes for this note.');
      return;
    }
    setSaving(true);
    try {
    if (!demoMode) {
      if (editingId) {
        const { error } = await supabase
          .from('calendar_events')
          .update({
            title: title.trim(),
            description: description.trim(),
            event_type: finalType,
            start_at: localToUtcIso(selectedDate, startTime),
            end_at: localToUtcIso(effectiveEnd, endTime),
          })
          .eq('id', editingId);
        if (error) {
          setCalNotice(`Error updating event: ${error.message}`);
          return;
        }
        setCalNotice('Event updated!');
        setEditingId(null);
        await loadAllSources();
      } else {
        const { error } = await supabase.from('calendar_events').insert({
          title: title.trim(),
          description: description.trim(),
          event_type: finalType,
          start_at: localToUtcIso(selectedDate, startTime),
          end_at: localToUtcIso(effectiveEnd, endTime),
          department_id: isHod ? profile.department_id : null,
          class_section_id: isFaculty ? sectionId : null,
          created_by: profile.id,
        });
        if (error) {
          setCalNotice(`Error saving event: ${error.message}`);
          return;
        }
        setCalNotice('Event saved!');
        await loadAllSources();
      }
    } else if (editingId) {
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === editingId
            ? { ...ev, date: selectedDate, endDate: effectiveEnd, title: title.trim(), description: description.trim(), type: finalType, time: `${startTime} – ${endTime}`, startTimeInput: startTime, endTimeInput: endTime }
            : ev,
        ),
      );
      setEditingId(null);
      setCalNotice('Event updated!');
    } else {
      setEvents((prev) => [...prev, { id: String(Date.now()), date: selectedDate, endDate: effectiveEnd, title: title.trim(), description: description.trim(), type: finalType, sourceKind: 'event', createdBy: profile.id, ownerLabel, time: `${startTime} – ${endTime}`, startTimeInput: startTime, endTimeInput: endTime }]);
    }
    setTitle('');
    setDescription('');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const target = events.find((x) => x.id === id);
    if (!target || !canManage(target)) {
      setCalNotice('Permission denied: only Admin or the creator faculty can delete this update.');
      return;
    }
    const before = events;
    setEvents((prev) => prev.filter((x) => x.id !== id));
    if (editingId === id) cancelEditing();
    if (isSupabaseConfigured && !profile?.id.startsWith('demo-')) {
      const { error } = await supabase.from('calendar_events').delete().eq('id', id);
      if (error) {
        setEvents(before);
        setCalNotice(`Error deleting event: ${error.message}`);
      } else {
        setCalNotice('Event deleted.');
      }
    }
  };

  const todayIso = localISODate(new Date());
  const historicalEvents = useMemo(
    () =>
      filteredEvents
        .filter((ev) => (ev.endDate || ev.date) < todayIso)
        .sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '')),
    [filteredEvents, todayIso],
  );
  const selectedEvents = filteredEvents.filter((ev) => spansCalendarDate(ev, selectedDate));
  const headingLabel =
    viewMode === 'history'
      ? `Historical Events (${historicalEvents.length})`
      :
    viewMode === 'week' && weekDates.length === 7
      ? `Week: ${weekDates[0]} – ${weekDates[6]}`
      : viewMode === 'day'
      ? selectedDate
      : `${MONTH_NAMES[viewMonth]} ${viewYear}`;

  return (
    <div className="erp-content academic-calendar-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Interactive Academic Calendar</h1>
          <p className="page-sub">
            {isAdmin
              ? 'Click any date to add, edit, or remove college events, holidays, or deadlines.'
              : isFaculty
              ? 'Click any date to manage your class deadlines and view your teaching schedule.'
              : 'Click any date to inspect scheduled classes, deadlines, and college holidays.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {(['month', 'week', 'day', 'agenda', 'history'] as const).map((vm) => (
            <button key={vm} type="button" className={`btn ${viewMode === vm ? 'btn-primary' : ''}`} onClick={() => setViewMode(vm)}>
              {vm.charAt(0).toUpperCase() + vm.slice(1)}
            </button>
          ))}
          <button type="button" className="btn" onClick={goToday}>Today</button>
          {!demoMode && (
            <button type="button" className="btn" onClick={() => void loadAllSources()} disabled={loading} title="Refresh calendar">
              <RefreshCw size={14} />
            </button>
          )}
          {!canCreate && <span className="badge"><Lock size={13} /> Read-Only View</span>}
        </div>
      </div>

      {calNotice && <div className="badge badge-primary" style={{ marginBottom: 12, padding: '6px 12px' }}>{calNotice}</div>}

      {(eventsError || timetableError || assignmentsError) && (
        <div style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
          {eventsError && (
            <div className="card" role="alert" style={{ borderLeft: '4px solid #dc2626', padding: '10px 14px' }}>
              <strong>College events could not be loaded:</strong> {eventsError}
            </div>
          )}
          {timetableError && (
            <div className="card" role="alert" style={{ borderLeft: '4px solid #d97706', padding: '10px 14px' }}>
              <strong>Timetable classes could not be loaded:</strong> {timetableError} (Other calendar items remain visible.)
            </div>
          )}
          {assignmentsError && (
            <div className="card" role="alert" style={{ borderLeft: '4px solid #d97706', padding: '10px 14px' }}>
              <strong>Assignment deadlines could not be loaded:</strong> {assignmentsError}
            </div>
          )}
        </div>
      )}

      {/* Filter bar */}
      <div className="card academic-calendar-filters" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {([
            ['all', 'All'],
            ['event', 'Events & Holidays'],
            ['timetable', 'Timetable'],
            ['assignment', 'Assignments'],
          ] as const).map(([key, label]) => (
            <button key={key} type="button" className={`btn ${sourceFilter === key ? 'btn-primary' : ''}`} onClick={() => setSourceFilter(key)}>
              {label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', width: '100%' }}>
          <div style={{ minWidth: 175, flex: '1 1 175px' }}>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, marginBottom: 3 }}>Event type</label>
            <select aria-label="Filter calendar by event type" value={eventTypeFilter} onChange={(e) => setEventTypeFilter(e.target.value as typeof eventTypeFilter)}>
              <option value="all">All event types</option>
              <option value="holiday">Holidays / Vacations</option>
              <option value="college_event">College Events / Exams</option>
              <option value="department_event">Department Events</option>
              <option value="class_note">Academic Deadlines / Notes</option>
            </select>
          </div>
          <div style={{ minWidth: 155, flex: '1 1 155px' }}>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, marginBottom: 3 }}>From date</label>
            <input aria-label="Calendar events from date" type="date" value={dateFromFilter} onChange={(e) => { const nextDate = e.target.value; setDateFromFilter(nextDate); if (nextDate && dateToFilter && dateToFilter < nextDate) setDateToFilter(nextDate); }} />
          </div>
          <div style={{ minWidth: 155, flex: '1 1 155px' }}>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, marginBottom: 3 }}>To date</label>
            <input aria-label="Calendar events to date" type="date" min={dateFromFilter || undefined} value={dateToFilter} onChange={(e) => setDateToFilter(e.target.value)} />
          </div>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flex: '1 1 210px' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--text-muted)' }} />
            <input aria-label="Search calendar" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search events, classes, or deadlines…" style={{ paddingLeft: 30, minWidth: 0, width: '100%' }} />
          </div>
          <button type="button" className="btn" onClick={resetCalendarFilters} disabled={sourceFilter === 'all' && eventTypeFilter === 'all' && !dateFromFilter && !dateToFilter && !searchQuery.trim()}>
            <X size={14} /> Clear filters
          </button>
        </div>
        {dateFilterInvalid && <div role="alert" style={{ color: 'var(--danger)', fontSize: 12, width: '100%' }}>From date must be on or before To date.</div>}
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', width: '100%' }}>{dateFilterInvalid ? '0 matching items' : `${filteredEvents.length} matching calendar items`}</div>
      </div>

      <div className="academic-calendar-layout" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.7fr) minmax(280px, 1fr)', gap: 20, alignItems: 'start' }}>
        {/* Left: Calendar View */}
        <div className="card academic-calendar-board" style={{ boxShadow: '0 10px 28px rgba(15, 23, 42, 0.09)', padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 18 }}>
              <CalIcon size={19} color="var(--primary)" />
              <span>{headingLabel}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <select aria-label="Go to calendar month" value={viewMonth} onChange={(e) => jumpToCalendarPeriod(viewYear, Number(e.target.value))} style={{ width: 125 }}>
                {MONTH_NAMES.map((month, index) => <option key={month} value={index}>{month}</option>)}
              </select>
              <select aria-label="Go to calendar year" value={viewYear} onChange={(e) => jumpToCalendarPeriod(Number(e.target.value), viewMonth)} style={{ width: 90 }}>
                {calendarYears.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
              <button type="button" className="btn" onClick={() => stepPeriod(-1)} aria-label="Previous"><ChevronLeft size={16} /></button>
              <button type="button" className="btn" onClick={() => stepPeriod(1)} aria-label="Next"><ChevronRight size={16} /></button>
            </div>
          </div>

          {viewMode === 'month' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, marginBottom: 6 }}>
              {WEEKDAYS.map((d) => (
                <div key={d} style={{ textAlign: 'center', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', padding: '4px 0', minWidth: 0 }}>{d}</div>
              ))}
            </div>
          )}

          {loading ? (
            <div style={{ color: 'var(--text-muted)', padding: 12 }}>Loading calendar…</div>
          ) : viewMode === 'history' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {historicalEvents.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>No past / historical events found.</div>
              ) : (
                historicalEvents.map((ev) => (
                  <div key={ev.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-alt)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <button type="button" onClick={() => { setSelectedDate(ev.date); setEndDate(ev.date); }} style={{ textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text)', flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, wordBreak: 'break-word' }}>{ev.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{ev.date} · {ev.ownerLabel} · {ev.type.replace('_', ' ')}</div>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span className="badge">{ev.date}</span>
                      {canManage(ev) && (
                        <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} onClick={() => void handleDelete(ev.id)} title="Delete historical event">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : viewMode === 'agenda' ? (
            (() => {
              const monthAgenda = filteredEvents.filter((ev) => ev.date.startsWith(monthPrefix) || (ev.endDate || ev.date).startsWith(monthPrefix));
              return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {monthAgenda.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No matching events scheduled in {MONTH_NAMES[viewMonth]} {viewYear}.</div> : monthAgenda.map((ev) => (
                <div key={ev.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-alt)', color: 'var(--text)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <button type="button" onClick={() => { setSelectedDate(ev.date); setEndDate(ev.date); }} style={{ textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text)', flex: 1, minWidth: 0 }}>
                    <strong>{ev.title}</strong> — <span style={{ color: 'var(--text-muted)' }}>{ev.description || ev.type}</span>
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <span className="badge badge-primary">{ev.date}</span>
                    {canManage(ev) && (
                      <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} onClick={() => void handleDelete(ev.id)} title="Delete event">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
              );
            })()
          ) : viewMode === 'day' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {selectedEvents.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>No matching events, classes, or deadlines on {selectedDate}.</div>
              ) : (
                selectedEvents.map((ev) => (
                  <div key={ev.id} style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-alt)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong>{ev.title}</strong>
                      {ev.time && <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{ev.time}</span>}
                    </div>
                    {ev.description && <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{ev.description}</div>}
                    <span className="badge" style={{ marginTop: 6 }}>{ev.ownerLabel} · {ev.type.replace('_', ' ')}</span>
                  </div>
                ))
              )}
            </div>
          ) : viewMode === 'week' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {weekDates.map((iso, i) => {
                const dayEvs = filteredEvents.filter((e) => spansCalendarDate(e, iso));
                return (
                  <div key={iso} onClick={() => { setSelectedDate(iso); setEndDate(iso); }} style={{ padding: 10, borderRadius: 8, border: iso === selectedDate ? '2px solid var(--primary)' : '1px solid var(--border)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{WEEKDAYS[i]} · {iso}</strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {dayEvs.length === 0 ? <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>No items</span> : dayEvs.map((ev) => <span key={ev.id} className="badge badge-primary">{ev.title}</span>)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="academic-calendar-month-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, width: '100%' }}>
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div key={`empty-${idx}`} style={{ height: 86, minHeight: 86, maxHeight: 86, minWidth: 0 }} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
              const dayEvents = filteredEvents.filter((e) => spansCalendarDate(e, iso));
              const isSelected = iso === selectedDate;
              const isTodayCell = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  className="academic-calendar-day"
                  title={dayEvents.map((e) => e.title).join(' | ') || iso}
                  onClick={() => { setSelectedDate(iso); setEndDate(iso); }}
                  style={{
                    height: 86,
                    minHeight: 86,
                    maxHeight: 86,
                    width: '100%',
                    minWidth: 0,
                    overflow: 'hidden',
                    padding: 7,
                    borderRadius: 9,
                    border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border)',
                    background: isSelected ? 'var(--primary-soft)' : 'var(--surface)',
                    boxShadow: isSelected ? '0 4px 12px rgba(29, 78, 216, 0.16)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                    color: 'var(--text)',
                  }}
                >
                  <span style={{ fontSize: 12.5, fontWeight: 700, flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span>{day}</span>
                    {isTodayCell && <span style={{ fontSize: 9.5, padding: '0 5px', borderRadius: 99, background: 'var(--primary)', color: '#fff', fontWeight: 700 }}>Today</span>}
                  </span>
                  {dayEvents.slice(0, 2).map((ev) => (
                    <span
                      key={ev.id}
                      title={ev.title}
                      style={{
                        display: 'block',
                        width: '100%',
                        maxWidth: '100%',
                        minWidth: 0,
                        fontSize: 10.5,
                        padding: '1px 5px',
                        borderRadius: 4,
                        background: ev.type === 'holiday' ? 'var(--danger-soft)' : ev.type === 'class_note' ? 'var(--warning-soft)' : 'var(--primary-soft)',
                        color: ev.type === 'holiday' ? 'var(--danger)' : ev.type === 'class_note' ? 'var(--warning)' : 'var(--primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        fontWeight: 600,
                      }}
                    >
                      {ev.title}
                    </span>
                  ))}
                  {dayEvents.length > 2 && <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>+{dayEvents.length - 2} more</span>}
                </button>
              );
            })}
          </div>
          )}
        </div>

        {/* Right: Selected Date Details & Add/Edit Event Form */}
        <div className="card academic-calendar-details" style={{ boxShadow: '0 10px 28px rgba(15, 23, 42, 0.09)', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span className="badge badge-primary">{editingId ? 'Editing Event' : 'Selected Date'}</span>
              <h2 style={{ fontSize: 18, margin: '6px 0 0' }}>{selectedDate}</h2>
            </div>
            {editingId && (
              <button type="button" className="btn" onClick={cancelEditing} title="Cancel editing">
                <X size={14} /> Cancel
              </button>
            )}
          </div>

          {canCreate && (
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isAdmin ? 'Event or holiday title...' : 'Assignment / project deadline or class note...'} required />
              <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details (e.g. Room, Class, Time)" />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div><label style={{ fontSize: 11.5, fontWeight: 600 }}>From Date</label><input type="date" value={selectedDate} onChange={(e) => { setSelectedDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); }} required /></div>
                <div><label style={{ fontSize: 11.5, fontWeight: 600 }}>To Date (Timeline)</label><input type="date" min={selectedDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} required /></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div><label style={{ fontSize: 11.5, fontWeight: 600 }}>Start Time</label><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required /></div>
                <div><label style={{ fontSize: 11.5, fontWeight: 600 }}>End Time</label><input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required /></div>
              </div>
              {isFaculty && !demoMode && !editingId && (
                <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} required>
                  {mySections.length === 0 ? <option value="">No assigned classes</option> : mySections.map((sec) => <option key={sec.id} value={sec.id}>{sec.label}</option>)}
                </select>
              )}
              {(isAdmin || isExamController) && (
                <select value={eventType} onChange={(e) => setEventType(e.target.value as 'college_event' | 'holiday' | 'class_note')}>
                  <option value="college_event">College Event / Exam Timeline</option>
                  <option value="holiday">Holiday / Long Vacation</option>
                  <option value="class_note">Academic Deadline / Note</option>
                </select>
              )}
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editingId ? <><Edit3 size={15} /> Save Changes</> : <><Plus size={15} /> Add on {selectedDate}</>}
              </button>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {selectedEvents.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No matching events scheduled on {selectedDate}.</div>
            ) : (
              selectedEvents.map((ev) => (
                <div key={ev.id} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{ev.title}</div>
                    {ev.endDate && ev.endDate > ev.date && <div className="badge badge-primary mono" style={{ fontSize: 11, marginTop: 4 }}>{ev.date} → {ev.endDate}</div>}
                    {ev.time && <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{ev.time}</div>}
                    {ev.description && <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>{ev.description}</div>}
                    <span className="badge" style={{ marginTop: 6 }}>{ev.ownerLabel} · {ev.type.replace('_', ' ')}</span>
                  </div>
                  {canManage(ev) && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => startEditing(ev)} title="Edit event">
                        <Edit3 size={14} />
                      </button>
                      <button type="button" className="btn btn-danger" style={{ padding: '4px 8px' }} onClick={() => void handleDelete(ev.id)} title="Delete event">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { profile } = useAuth();
  const demoMode = isDemoProfile(profile);
  const [items, setItems] = useState<Array<{ id: string; title: string; body: string; is_read: boolean }>>(
    demoMode
      ? [
          { id: 'n1', title: 'Attendance Pending', body: 'Programme A Section A Slot 1 requires marking today.', is_read: false },
          { id: 'n2', title: 'Drive Link Submitted', body: 'Aarav Sharma submitted DBMS Assignment 01 via Google Drive.', is_read: false },
        ]
      : []
  );
  const [notifError, setNotifError] = useState('');

  useEffect(() => {
    if (isDemoProfile(profile)) return;
    supabase.from('notifications').select('id, title, body, is_read').eq('user_id', profile!.id).order('created_at', { ascending: false }).then(({ data, error }) => {
      if (error) setNotifError(`Failed to load notifications: ${error.message}`);
      else if (data) setItems(data);
    });
  }, [profile?.id]);

  const markAllRead = async () => {
    setNotifError('');
    if (profile && isSupabaseConfigured && !profile.id.startsWith('demo-')) {
      const { error } = await supabase.from('notifications').update({ is_read: true }).eq('user_id', profile.id).eq('is_read', false);
      if (error) {
        setNotifError(`Could not mark notifications as read: ${error.message}`);
        return;
      }
    }
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    window.dispatchEvent(new Event('erp-notifications-updated'));
  };

  const markOneRead = async (id: string) => {
    setNotifError('');
    if (profile && isSupabaseConfigured && !profile.id.startsWith('demo-')) {
      const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id).eq('user_id', profile.id);
      if (error) {
        setNotifError(`Could not update notification: ${error.message}`);
        return;
      }
    }
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    window.dispatchEvent(new Event('erp-notifications-updated'));
  };

  return (
    <div className="erp-content">
      <div className="page-header">
        <div><h1 className="page-title">Notifications &amp; Task Alerts</h1><p className="page-sub">Live academic reminders and alerts.</p></div>
        <button className="btn" onClick={markAllRead}>Mark All Read</button>
      </div>
      {notifError && <div className="badge badge-danger" style={{ marginBottom: 12, padding: '6px 12px' }}>{notifError}</div>}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {items.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 14 }}>No notifications yet.</div> : items.map((n) => (
          <div key={n.id} style={{ paddingBottom: 10, borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div><strong>{n.title}</strong> — {n.body}</div>
            {!n.is_read && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="badge badge-warn">Unread</span>
                <button className="btn" style={{ padding: '3px 8px', fontSize: 12 }} onClick={() => markOneRead(n.id)}>Mark Read</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { theme, setThemeMode, profile, refreshProfile } = useAuth();
  const [wallpaper, setWallpaper] = useState(() => loadLocalWallpaper());
  const [wallpaperUrlInput, setWallpaperUrlInput] = useState(() => (loadLocalWallpaper().startsWith('http') ? loadLocalWallpaper() : ''));
  const [sidebarPrefs, setSidebarPrefs] = useState<SidebarPrefs>(() => loadSidebarPrefs());
  const updateSidebar = (next: SidebarPrefs) => { setSidebarPrefs(next); saveSidebarPrefs(next); };
  const [wallMsg, setWallMsg] = useState('');
  const [glassVis, setGlassVis] = useState(() => loadGlassVisibility());
  const [accentPrefs, setAccentPrefs] = useState<ThemeAccentPrefs>(() => loadAccentPrefs());
  const [textColorPrefs, setTextColorPrefs] = useState<CustomTextColorPrefs>(() => loadTextColorPrefs());
  const [liquidPrefs, setLiquidPrefs] = useState<LiquidGlassPrefs>(() => loadLiquidGlassPrefs());
  const [fontId, setFontId] = useState<string>(() => loadFontPref());
  const updateAccent = (next: ThemeAccentPrefs) => { setAccentPrefs(next); saveAccentPrefs(next); };
  const updateTextColor = (next: CustomTextColorPrefs) => { setTextColorPrefs(next); saveTextColorPrefs(next); };
  const updateLiquidPrefs = (next: LiquidGlassPrefs) => { setLiquidPrefs(next); saveLiquidGlassPrefs(next); };
  const [wpBlur, setWpBlur] = useState(() => loadWallpaperBlur());
  const [wpTone, setWpTone] = useState<WallpaperToneMode>(() => loadWallpaperToneMode());
  const [hoverGuide, setHoverGuide] = useState<boolean>(() => loadHoverGuideEnabled());
  const demo = isDemoProfile(profile);
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [mobile, setMobile] = useState(profile?.mobile || '');
  const [gender, setGender] = useState(profile?.gender || '');
  const [dob, setDob] = useState(profile?.dob || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [avatarIcon, setAvatarIcon] = useState(profile?.avatar_icon || '🎓');
  const [guardianName, setGuardianName] = useState(profile?.guardian_name || '');
  const [motherName, setMotherName] = useState(profile?.mother_name || '');
  const [guardianPhone, setGuardianPhone] = useState(profile?.guardian_phone || '');
  const [bloodGroup, setBloodGroup] = useState(profile?.blood_group || '');
  const [photoDriveUrl, setPhotoDriveUrl] = useState(profile?.photo_drive_url || '');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || '');
    setMobile(profile.mobile || '');
    setGender(profile.gender || '');
    setDob(profile.dob || '');
    setAddress(profile.address || '');
    setBio(profile.bio || '');
    setAvatarIcon(profile.avatar_icon || '🎓');
    setGuardianName(profile.guardian_name || '');
    setMotherName(profile.mother_name || '');
    setGuardianPhone(profile.guardian_phone || '');
    setBloodGroup(profile.blood_group || '');
    setPhotoDriveUrl(profile.photo_drive_url || '');
  }, [profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demo) {
      setSaveMsg('Profile updates are saved in live mode.');
      return;
    }
    setSaving(true);
    setSaveMsg('');
    try {
      const { error } = await supabase.rpc('update_own_profile', {
        p_full_name: fullName,
        p_mobile: mobile || null,
        p_gender: gender || null,
        p_dob: dob || null,
        p_address: address || null,
        p_bio: bio || null,
        p_avatar_icon: avatarIcon,
        p_guardian_name: guardianName || null,
        p_guardian_phone: guardianPhone || null,
        p_blood_group: bloodGroup || null,
        p_photo_drive_url: photoDriveUrl.trim() || null,
        p_mother_name: motherName.trim() || null,
      });
      if (error) throw error;
      await refreshProfile();
      setSaveMsg('Profile saved!');
    } catch (err: any) {
      setSaveMsg(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="erp-content">
      <div className="page-header"><div><h1 className="page-title">My Profile &amp; System Settings</h1><p className="page-sub">Update your personal details, choose an avatar icon, and manage theme preferences.</p></div></div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form onSubmit={handleSaveProfile} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="avatar" style={{ width: 52, height: 52, fontSize: 22, overflow: 'hidden', padding: 0 }}><DrivePhotoImg url={photoDriveUrl || profile?.photo_drive_url} alt={fullName || 'Profile'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} fallback={avatarIcon} /></div>
            <div>
              <h2 style={{ fontSize: 16, margin: 0 }}>Personal Profile Details</h2>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{profile?.email} · {profile?.role.toUpperCase()}</div>
            </div>
          </div>

          {saveMsg && <div className="badge badge-primary" style={{ padding: '6px 10px' }}>{saveMsg}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Full Name</label><input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Mobile Number</label><input type="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+91 98*** ***10" /></div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Date of Birth</label><input type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></div>
          </div>

          <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Address</label><input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="City, State" /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Father&apos;s / Guardian Name</label><input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="Father / Guardian name" /></div>
              <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Mother&apos;s Name</label><input value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="Mother's name (for Hall Ticket)" /></div>
            </div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Guardian Contact</label><input value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} placeholder="+91 98*** ***00" /></div>
            <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Blood Group</label><select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}><option value="">Select</option><option value="A+">A+</option><option value="A-">A-</option><option value="B+">B+</option><option value="B-">B-</option><option value="O+">O+</option><option value="O-">O-</option><option value="AB+">AB+</option><option value="AB-">AB-</option></select></div>
          <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--primary)', background: 'var(--primary-soft)' }}>
            <label style={{ fontSize: 12.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>Official College Record &amp; Hall Ticket Photo (Google Drive Link)</label>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, lineHeight: 1.45 }}>
              <strong>Important:</strong> This photo will be used for all official college records and Hall Tickets. Upload a clear passport-size photo in <strong>proper college uniform</strong> to Google Drive with sharing set to <strong>Anyone with the link – Commenter or Editor</strong>, then paste the Drive link below.
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="url"
                style={{ flex: 1, minWidth: 220 }}
                value={photoDriveUrl}
                onChange={(e) => setPhotoDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view"
              />
              {photoDriveUrl.trim() && (
                <DrivePhotoImg
                  url={photoDriveUrl}
                  alt="Official uniform preview"
                  style={{ width: 56, height: 68, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)', background: '#fff' }}
                />
              )}
            </div>
          </div>

          <div><label style={{ fontSize: 12.5, fontWeight: 600 }}>Bio / About</label><textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Short bio or academic interests..." /></div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 6 }}>Choose Default Icon (50 Options)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(38px, 1fr))', gap: 6 }}>
              {DEFAULT_AVATAR_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setAvatarIcon(ic)}
                  style={{
                    padding: '6px 0',
                    fontSize: 18,
                    borderRadius: 8,
                    border: avatarIcon === ic ? '2px solid var(--primary)' : '1px solid var(--border)',
                    background: avatarIcon === ic ? 'var(--primary-soft)' : 'var(--surface-alt)',
                    cursor: 'pointer',
                  }}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Profile'}</button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <h2 style={{ fontSize: 16, marginTop: 0 }}>Appearance &amp; Themes</h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 0 }}>Choose a theme (saved on your device).</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 8 }}>
              {([
                ['light', 'Light'],
                ['dark', 'Dark'],
                ['glass-dark', 'Glass Dark'],
                ['liquid-glass-dark', 'Liquid Glass Dark'],
              ] as Array<[ThemeMode, string]>).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`btn ${theme === mode ? 'btn-primary' : ''}`}
                  onClick={() => setThemeMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
            {(theme === 'glass-dark' || theme === 'liquid-glass-dark') && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                  <span>Glass Visibility Control</span>
                  <span className="mono">{glassVis > 0 ? `+${glassVis}%` : `${glassVis}%`}</span>
                </div>
                <input
                  type="range"
                  min={-150}
                  max={150}
                  step={5}
                  value={glassVis}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setGlassVis(v);
                    saveGlassVisibility(v);
                  }}
                  style={{ padding: 0 }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                  <span>-150% (More Clear)</span>
                  <span>0%</span>
                  <span>+150% (More Frosted)</span>
                </div>

                <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--surface-alt)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>Liquid Glass Features</span>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '2px 8px', fontSize: 11 }}
                      onClick={() => updateLiquidPrefs(DEFAULT_LIQUID_GLASS_PREFS)}
                    >
                      Reset Defaults
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={liquidPrefs.specularShimmer}
                        onChange={(e) => updateLiquidPrefs({ ...liquidPrefs, specularShimmer: e.target.checked })}
                      />
                      <span>Specular Rim Shimmer</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={liquidPrefs.fluidHover}
                        onChange={(e) => updateLiquidPrefs({ ...liquidPrefs, fluidHover: e.target.checked })}
                      />
                      <span>Fluid Hover Lift</span>
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        style={{ width: 'auto' }}
                        checked={liquidPrefs.auroraGlow}
                        onChange={(e) => updateLiquidPrefs({ ...liquidPrefs, auroraGlow: e.target.checked })}
                      />
                      <span>Ambient Aurora Glow</span>
                    </label>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600, marginBottom: 2 }}>
                        <span>Refraction Blur</span>
                        <span className="mono">{liquidPrefs.refractionBlur}px</span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={34}
                        step={1}
                        value={liquidPrefs.refractionBlur}
                        onChange={(e) => updateLiquidPrefs({ ...liquidPrefs, refractionBlur: Number(e.target.value) })}
                        style={{ padding: 0 }}
                      />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600, marginBottom: 2 }}>
                        <span>Glass Vibrancy</span>
                        <span className="mono">{liquidPrefs.saturation}%</span>
                      </div>
                      <input
                        type="range"
                        min={120}
                        max={240}
                        step={5}
                        value={liquidPrefs.saturation}
                        onChange={(e) => updateLiquidPrefs({ ...liquidPrefs, saturation: Number(e.target.value) })}
                        style={{ padding: 0 }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Theme Colors</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                {ACCENT_SOLID_PRESETS.map((p) => {
                  const active = !accentPrefs.isMix && accentPrefs.color1.toLowerCase() === p.color1.toLowerCase();
                  return (
                    <button
                      key={p.label}
                      type="button"
                      title={p.label}
                      onClick={() => updateAccent({ color1: p.color1, color2: p.color1, isMix: false, label: p.label })}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, cursor: 'pointer',
                        border: active ? `2px solid ${p.color1}` : '1px solid var(--border)',
                        background: active ? 'var(--primary-soft)' : 'var(--surface-alt)',
                        color: 'var(--text)', fontSize: 12, fontWeight: 600,
                      }}
                    >
                      <span style={{ width: 13, height: 13, borderRadius: '50%', background: p.color1, display: 'inline-block' }} />
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Mix / Gradient Colors</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                {ACCENT_MIX_PRESETS.map((p) => {
                  const active = accentPrefs.isMix && accentPrefs.color1 === p.color1 && accentPrefs.color2 === p.color2;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      title={p.label}
                      onClick={() => updateAccent({ color1: p.color1, color2: p.color2, isMix: true, label: p.label })}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, cursor: 'pointer',
                        border: active ? `2px solid ${p.color1}` : '1px solid var(--border)',
                        background: active ? 'var(--primary-soft)' : 'var(--surface-alt)',
                        color: 'var(--text)', fontSize: 12, fontWeight: 600,
                      }}
                    >
                      <span style={{ width: 18, height: 13, borderRadius: 999, background: `linear-gradient(135deg, ${p.color1}, ${p.color2})`, display: 'inline-block' }} />
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Custom Mixer:</span>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <span>Color 1</span>
                  <input
                    type="color"
                    value={accentPrefs.color1}
                    onChange={(e) => updateAccent({ ...accentPrefs, color1: e.target.value, label: 'Custom' })}
                    style={{ width: 32, height: 26, padding: 1, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <span>Color 2</span>
                  <input
                    type="color"
                    value={accentPrefs.color2}
                    onChange={(e) => updateAccent({ ...accentPrefs, color2: e.target.value, isMix: true, label: 'Custom Mix' })}
                    style={{ width: 32, height: 26, padding: 1, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    checked={accentPrefs.isMix}
                    onChange={(e) => updateAccent({ ...accentPrefs, isMix: e.target.checked })}
                  />
                  <span>Mix Gradient</span>
                </label>
              </div>
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Side Panel (Sidebar) Color &amp; Glass</div>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => updateSidebar(DEFAULT_SIDEBAR_PREFS)}
                >
                  Reset Side Panel
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                Separate background color for the navigation side panel (wallpaper never bleeds behind it).
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {SIDEBAR_COLOR_PRESETS.map((p) => {
                  const active = sidebarPrefs.bgColor.toLowerCase() === p.bgColor.toLowerCase();
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => updateSidebar({ ...sidebarPrefs, bgColor: p.bgColor, textColor: '', label: p.label })}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 9px', borderRadius: 999, cursor: 'pointer',
                        border: active ? '2px solid var(--primary)' : '1px solid var(--border)',
                        background: active ? 'var(--primary-soft)' : 'var(--surface-alt)',
                        color: 'var(--text)', fontSize: 11.5, fontWeight: 600,
                      }}
                    >
                      <span style={{ width: 12, height: 12, borderRadius: '50%', background: p.bgColor, border: '1px solid rgba(148,163,184,0.6)', display: 'inline-block' }} />
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 11px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <span>Panel Color</span>
                  <input
                    type="color"
                    value={sidebarPrefs.bgColor}
                    onChange={(e) => updateSidebar({ ...sidebarPrefs, bgColor: e.target.value, label: 'Custom' })}
                    style={{ width: 32, height: 26, padding: 1, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <span>Panel Text</span>
                  <input
                    type="color"
                    value={sidebarPrefs.textColor || '#ffffff'}
                    onChange={(e) => updateSidebar({ ...sidebarPrefs, textColor: e.target.value })}
                    style={{ width: 32, height: 26, padding: 1, cursor: 'pointer' }}
                  />
                </label>
                {sidebarPrefs.textColor && (
                  <button type="button" className="btn" style={{ padding: '2px 7px', fontSize: 11 }} onClick={() => updateSidebar({ ...sidebarPrefs, textColor: '' })}>
                    Auto Text
                  </button>
                )}
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    checked={sidebarPrefs.glassEnabled}
                    onChange={(e) => updateSidebar({ ...sidebarPrefs, glassEnabled: e.target.checked })}
                  />
                  <span>Glass Sheen</span>
                </label>
              </div>
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Custom Text Color &amp; Card Surface</div>
                {(textColorPrefs.enabled || textColorPrefs.surfaceMode !== 'auto') && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => updateTextColor(DEFAULT_TEXT_COLOR_PREFS)}
                  >
                    Reset to Auto
                  </button>
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                Pick Pure Black, Pure White, or any custom color. Dark text automatically switches cards to crisp light frost so every label stays legible.
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {TEXT_COLOR_PRESETS.map((p) => {
                  const active = (!p.enabled && !textColorPrefs.enabled) || (p.enabled && textColorPrefs.enabled && textColorPrefs.primary.toLowerCase() === p.primary.toLowerCase());
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => updateTextColor({ ...textColorPrefs, enabled: p.enabled, primary: p.primary, muted: p.muted, textShadow: p.textShadow, label: p.label })}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 9px', borderRadius: 999, cursor: 'pointer',
                        border: active ? '2px solid var(--primary)' : '1px solid var(--border)',
                        background: active ? 'var(--primary-soft)' : 'var(--surface-alt)',
                        color: 'var(--text)', fontSize: 11.5, fontWeight: 600,
                      }}
                    >
                      {p.enabled && (
                        <span style={{ width: 12, height: 12, borderRadius: '50%', background: p.primary, border: '1px solid rgba(148,163,184,0.6)', display: 'inline-block' }} />
                      )}
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '9px 11px', borderRadius: 8, background: 'var(--surface-alt)', border: '1px solid var(--border)', marginBottom: 8 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <span>Primary Text</span>
                  <input
                    type="color"
                    value={textColorPrefs.primary}
                    onChange={(e) => updateTextColor({ ...textColorPrefs, enabled: true, primary: e.target.value, label: 'Custom' })}
                    style={{ width: 32, height: 26, padding: 1, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <span>Muted Text</span>
                  <input
                    type="color"
                    value={textColorPrefs.muted}
                    onChange={(e) => updateTextColor({ ...textColorPrefs, enabled: true, muted: e.target.value, label: 'Custom' })}
                    style={{ width: 32, height: 26, padding: 1, cursor: 'pointer' }}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    checked={textColorPrefs.textShadow}
                    onChange={(e) => updateTextColor({ ...textColorPrefs, enabled: true, textShadow: e.target.checked })}
                  />
                  <span>Readability Shadow</span>
                </label>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Card Surface:</span>
                {([
                  ['auto', 'Auto'],
                  ['light-glass', 'Light Frost'],
                  ['dark-glass', 'Dark Frost'],
                  ['pure-white', 'Pure White'],
                  ['pure-black', 'Pure Black'],
                  ['custom', 'Custom'],
                ] as Array<[CardSurfaceMode, string]>).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`btn ${textColorPrefs.surfaceMode === mode ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 11.5 }}
                    onClick={() => updateTextColor({ ...textColorPrefs, surfaceMode: mode })}
                  >
                    {lbl}
                  </button>
                ))}
                {textColorPrefs.surfaceMode === 'custom' && (
                  <input
                    type="color"
                    value={textColorPrefs.surfaceColor || '#ffffff'}
                    onChange={(e) => updateTextColor({ ...textColorPrefs, surfaceMode: 'custom', surfaceColor: e.target.value })}
                    style={{ width: 30, height: 24, padding: 1, cursor: 'pointer' }}
                  />
                )}
              </div>
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <label style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 6 }}>Font Style (All Pages)</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8 }}>
                {FONT_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`btn ${fontId === f.id ? 'btn-primary' : ''}`}
                    style={{ fontFamily: f.family, fontSize: 12.5, padding: '7px 10px', justifyContent: 'flex-start' }}
                    onClick={() => {
                      setFontId(f.id);
                      saveFontPref(f.id);
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="card">
            <h2 style={{ fontSize: 16, marginTop: 0 }}>Custom Wallpaper (Device Only)</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
              Paste an image URL or upload a photo. Stored only on your device—applies behind the main workspace while keeping your Side Panel on its own clean color.
            </p>
            {wallMsg && <div className="badge badge-primary" style={{ marginBottom: 10 }}>{wallMsg}</div>}
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input
                type="url"
                value={wallpaperUrlInput}
                onChange={(e) => setWallpaperUrlInput(e.target.value)}
                placeholder="https://example.com/wallpaper.jpg"
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const u = wallpaperUrlInput.trim();
                  if (!u) return;
                  saveLocalWallpaper(u);
                  setWallpaper(u);
                  setWallMsg('Custom wallpaper applied locally!');
                }}
              >
                Apply
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="btn" style={{ cursor: 'pointer' }}>
                Upload Image
                <input
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.svg,.bmp,.avif,.ico,.tif,.tiff,.heic,.heif"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await compressImageFileToDataUrl(file);
                      saveLocalWallpaper(dataUrl);
                          setWallpaper(dataUrl);
                      setWallpaperUrlInput('');
                      setWallMsg('Custom image wallpaper saved on your device!');
                    } catch (err: any) {
                      setWallMsg(err.message || 'Could not load image.');
                    }
                  }}
                />
              </label>
              {wallpaper && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    saveLocalWallpaper('');
                    setWallpaper('');
                    setWallpaperUrlInput('');
                    setWallMsg('Wallpaper removed.');
                  }}
                >
                  Remove Wallpaper
                </button>
              )}
            </div>
            {wallpaper && (
              <>
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    <span>Wallpaper Clarity / Blur</span>
                    <span className="mono">{wpBlur}px {wpBlur <= 2 ? '(Crystal Clear)' : ''}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    step={1}
                    value={wpBlur}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setWpBlur(v);
                      saveWallpaperBlur(v);
                    }}
                    style={{ padding: 0 }}
                  />
                </div>
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Text Color for Wallpaper</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {([['auto', 'Auto'], ['light', 'Dark Text'], ['dark', 'Light Text']] as Array<[WallpaperToneMode, string]>).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        className={`btn ${wpTone === m ? 'btn-primary' : ''}`}
                        style={{ padding: '5px 8px', fontSize: 12 }}
                        onClick={() => { setWpTone(m); saveWallpaperToneMode(m); }}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ marginTop: 12, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)', height: 90, backgroundColor: 'var(--surface-alt)', backgroundImage: `url("${wallpaper}")`, backgroundSize: 'cover', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' }} />
              </>
            )}
          </div>

          <div className="card">
            <h2 style={{ fontSize: 16, marginTop: 0 }}>Beginner Mode (Fresher Guide)</h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0 }}>
              UI-only helper for new users. Stored locally on this device with zero database queries.
            </p>
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-alt)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>Hover Function Guide (Mouse-Only)</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    Point your laptop/desktop mouse over any button or tab to see what it does. Disabled on touch screens.
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn ${hoverGuide ? 'btn-primary' : ''}`}
                  onClick={() => {
                    const next = !hoverGuide;
                    setHoverGuide(next);
                    saveHoverGuideEnabled(next);
                  }}
                >
                  {hoverGuide ? 'Hover Guide: ON' : 'Hover Guide: OFF'}
                </button>
              </div>
            </div>
          </div>

          {profile?.role === 'admin' && (
            <div className="card">
              <h2 style={{ fontSize: 16, marginTop: 0 }}>System Status</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <ShieldCheck size={16} color={isSupabaseConfigured ? 'var(--success)' : 'var(--warning)'} />
                <span className={`badge ${isSupabaseConfigured ? 'badge-success' : 'badge-warn'}`}>{isSupabaseConfigured ? 'System Connected' : 'Setup Pending'}</span>
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>Environment configuration is managed securely via server settings.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
