import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar,
  BarChart3,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Award,
  Sparkles,
  Check,
  X,
  BookOpen,
  ArrowUp,
  ArrowDown,
  Clock,
  PauseCircle,
  Copy,
  Download,
  Upload,
  SlidersHorizontal,
  Edit3,
  Flame,
  AlertCircle,
  CalendarSearch,
} from 'lucide-react';

type HabitStatus = 'completed' | 'failed' | 'skipped';
type HabitCategory = 'body' | 'work' | 'routine' | 'general';
type TimeUnit = 'week' | 'month' | 'quarter' | 'year';

interface Habit {
  id: string;
  name: string;
  days: number[];
  timeWindow: 'flexible' | 'morning';
  createdAt: string;
  order: number;
  category: HabitCategory;
  defaultTime?: string;
  defaultNote?: string;
}

interface DayHabitOverride {
  time?: string;
  note?: string;
  excluded?: boolean;
}

type HabitOverridesByDate = Record<string, Record<string, DayHabitOverride>>;
type CompletionsByDate = Record<string, Record<string, HabitStatus>>;
type JournalByDate = Record<string, string>;

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const MONTHS_HE = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
];

const HOURS_LIST = Array.from({ length: 24 }, (_, i) =>
  String(i).padStart(2, '0')
);
const MINUTES_LIST = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, '0')
);

const DEFAULT_HABITS: Habit[] = [
  {
    id: '1',
    name: 'אימון כושר',
    days: [0, 2, 4],
    timeWindow: 'flexible',
    createdAt: '2026-01-01',
    order: 0,
    category: 'body',
  },
  {
    id: '2',
    name: 'קריאת ספר (20 דק)',
    days: [0, 1, 2, 3, 4, 5, 6],
    timeWindow: 'morning',
    createdAt: '2026-01-01',
    order: 1,
    category: 'routine',
  },
  {
    id: '3',
    name: 'שתיית 2 ליטר מים',
    days: [0, 1, 2, 3, 4, 5, 6],
    timeWindow: 'flexible',
    createdAt: '2026-01-01',
    order: 2,
    category: 'body',
  },
  {
    id: '4',
    name: 'מדיטציה',
    days: [1, 3, 5],
    timeWindow: 'flexible',
    createdAt: '2026-01-01',
    order: 3,
    category: 'routine',
  },
];

const CATEGORY_META: Record<
  HabitCategory,
  { label: string; badge: string; border: string }
> = {
  body: {
    label: 'גוף',
    badge: 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40',
    border: 'border-r-4 border-r-emerald-500/70',
  },
  work: {
    label: 'עבודה',
    badge: 'bg-sky-950/60 text-sky-300 border-sky-800/40',
    border: 'border-r-4 border-r-sky-500/70',
  },
  routine: {
    label: 'שגרה',
    badge: 'bg-amber-950/60 text-amber-300 border-amber-800/40',
    border: 'border-r-4 border-r-amber-500/70',
  },
  general: {
    label: '',
    badge: '',
    border: 'border-r-4 border-r-slate-700/60',
  },
};

const MOTIVATION_QUOTES: Record<string, string[]> = {
  all_completed: [
    'כל ההרגלים המתוכננים בוצעו.',
    'היום נסגר בהצלחה. ממשיכים מחר.',
    'העבודה נעשתה.',
  ],
  active_pending: [
    'יש עדיין הרגלים פתוחים להיום.',
    'סגור את המשימות שנותרו לפי סדר העדיפות.',
  ],
  gave_up_early: [
    'סומן איקס על הרגל. אפשר עדיין לסגור את השאר.',
    'היום עוד לא נגמר.',
  ],
  missed_expired: ['חלון הזמן עבר. התרכז במה שפתוח.'],
};

function formatDateKey(dateInput: Date | string): string {
  const d = new Date(dateInput);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseDateKey(dateKey: string): Date {
  const parts = dateKey.trim().split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getWeekStartSunday(dateInput: Date): Date {
  const d = new Date(
    dateInput.getFullYear(),
    dateInput.getMonth(),
    dateInput.getDate()
  );
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function getWeekDates(referenceDate: Date): Date[] {
  const sunday = getWeekStartSunday(referenceDate);
  return Array.from(
    { length: 7 },
    (_, i) =>
      new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i)
  );
}

function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

function migrateHabits(raw: unknown): Habit[] {
  const arr = Array.isArray(raw) && raw.length > 0 ? raw : DEFAULT_HABITS;
  return arr
    .map((item, idx) => {
      const h = (item || {}) as Record<string, unknown>;
      const cat = h.category;
      const validCat: HabitCategory =
        cat === 'body' ||
        cat === 'work' ||
        cat === 'routine' ||
        cat === 'general'
          ? cat
          : 'general';
      return {
        id: String(h.id ?? `${Date.now()}_${idx}`),
        name: String(h.name ?? 'הרגל ללא שם'),
        days: Array.isArray(h.days)
          ? h.days.map(Number)
          : [0, 1, 2, 3, 4, 5, 6],
        timeWindow: h.timeWindow === 'morning' ? 'morning' : 'flexible',
        createdAt: typeof h.createdAt === 'string' ? h.createdAt : '2026-01-01',
        order: typeof h.order === 'number' ? h.order : idx,
        category: validCat,
        defaultTime:
          typeof h.defaultTime === 'string' ? h.defaultTime : undefined,
        defaultNote:
          typeof h.defaultNote === 'string' ? h.defaultNote : undefined,
      };
    })
    .sort((a, b) => a.order - b.order);
}

function isHabitScheduledOnDate(
  habit: Habit,
  date: Date,
  overridesByDate: HabitOverridesByDate
): boolean {
  const dateKey = formatDateKey(date);
  const ov = overridesByDate[dateKey]?.[habit.id];
  if (ov?.excluded) return false;
  if (habit.days.includes(date.getDay())) return true;
  if (ov?.time || ov?.note) return true;
  return false;
}

function getEffectiveMeta(
  habit: Habit,
  dateKey: string,
  overridesByDate: HabitOverridesByDate
) {
  const ov = overridesByDate[dateKey]?.[habit.id];
  return {
    time: ov?.time ?? habit.defaultTime ?? '',
    note: ov?.note ?? habit.defaultNote ?? '',
    excluded: Boolean(ov?.excluded),
  };
}

function computeSmartStreak(
  habit: Habit,
  completions: CompletionsByDate,
  overridesByDate: HabitOverridesByDate
) {
  const start = parseDateKey(habit.createdAt || '2026-01-01');
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = formatDateKey(end);

  let running = 0;
  let best = 0;
  const cursor = new Date(start);

  while (cursor <= end) {
    const key = formatDateKey(cursor);
    if (isHabitScheduledOnDate(habit, cursor, overridesByDate)) {
      const st = completions[key]?.[habit.id];
      if (st === 'completed') {
        running += 1;
        if (running > best) best = running;
      } else if (st === 'skipped') {
        // Excused skip preserves streak
      } else if (st === 'failed' || key < todayKey) {
        running = 0;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return { current: running, best };
}

interface AlarmPickerProps {
  value: string;
  onChange: (nextValue: string) => void;
}

function AlarmTimePicker({ value, onChange }: AlarmPickerProps) {
  const parsedHour =
    value && value.includes(':') ? value.split(':')[0].padStart(2, '0') : '08';
  const parsedMinute =
    value && value.includes(':') ? value.split(':')[1].padStart(2, '0') : '00';

  const hourRef = useRef<HTMLDivElement | null>(null);
  const minuteRef = useRef<HTMLDivElement | null>(null);
  const itemHeight = 36;

  useEffect(() => {
    if (!value) return;
    const hIdx = Math.max(0, HOURS_LIST.indexOf(parsedHour));
    const mIdx = Math.max(0, MINUTES_LIST.indexOf(parsedMinute));
    if (hourRef.current) {
      hourRef.current.scrollTop = hIdx * itemHeight;
    }
    if (minuteRef.current) {
      minuteRef.current.scrollTop = mIdx * itemHeight;
    }
  }, [value, parsedHour, parsedMinute]);

  const handleHourScroll = () => {
    if (!hourRef.current) return;
    const idx = Math.round(hourRef.current.scrollTop / itemHeight);
    const clamped = Math.max(0, Math.min(HOURS_LIST.length - 1, idx));
    const nextH = HOURS_LIST[clamped];
    const nextM = value && value.includes(':') ? parsedMinute : '00';
    onChange(`${nextH}:${nextM}`);
  };

  const handleMinuteScroll = () => {
    if (!minuteRef.current) return;
    const idx = Math.round(minuteRef.current.scrollTop / itemHeight);
    const clamped = Math.max(0, Math.min(MINUTES_LIST.length - 1, idx));
    const nextH = value && value.includes(':') ? parsedHour : '08';
    const nextM = MINUTES_LIST[clamped];
    onChange(`${nextH}:${nextM}`);
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2 overflow-hidden">
      <div className="flex items-center justify-between px-1">
        <span className="text-[11px] text-slate-400">
          {value ? `שעה: ${value}` : 'גלול או לחץ לבחירת שעה'}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[11px] text-rose-400 hover:underline"
          >
            נקה
          </button>
        )}
      </div>

      <div
        className="relative grid grid-cols-2 gap-3 h-[108px] select-none overflow-hidden"
        dir="ltr"
      >
        <div className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 h-[36px] rounded-xl bg-indigo-500/15 border border-indigo-500/35 z-10" />

        <div
          ref={hourRef}
          onScroll={handleHourScroll}
          className="h-full overflow-y-auto overflow-x-hidden snap-y snap-mandatory py-[36px] text-center"
        >
          {HOURS_LIST.map((h) => {
            const active = value ? h === parsedHour : false;
            return (
              <button
                key={h}
                type="button"
                onClick={() => {
                  onChange(`${h}:${value ? parsedMinute : '00'}`);
                  hourRef.current?.scrollTo({
                    top: HOURS_LIST.indexOf(h) * itemHeight,
                    behavior: 'smooth',
                  });
                }}
                style={{ height: `${itemHeight}px` }}
                className={`w-full snap-center flex items-center justify-center text-sm transition-colors ${
                  active ? 'text-indigo-300 font-extrabold' : 'text-slate-500'
                }`}
              >
                {h}
              </button>
            );
          })}
        </div>

        <div
          ref={minuteRef}
          onScroll={handleMinuteScroll}
          className="h-full overflow-y-auto overflow-x-hidden snap-y snap-mandatory py-[36px] text-center"
        >
          {MINUTES_LIST.map((m) => {
            const active = value ? m === parsedMinute : false;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onChange(`${value ? parsedHour : '08'}:${m}`);
                  minuteRef.current?.scrollTo({
                    top: MINUTES_LIST.indexOf(m) * itemHeight,
                    behavior: 'smooth',
                  });
                }}
                style={{ height: `${itemHeight}px` }}
                className={`w-full snap-center flex items-center justify-center text-sm transition-colors ${
                  active ? 'text-indigo-300 font-extrabold' : 'text-slate-500'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<
    'today' | 'journal' | 'analytics' | 'habits'
  >('today');

  const [habits, setHabits] = useState<Habit[]>(() => {
    try {
      const saved = localStorage.getItem('tracker_habits');
      return migrateHabits(saved ? JSON.parse(saved) : DEFAULT_HABITS);
    } catch {
      return DEFAULT_HABITS;
    }
  });

  const [completions, setCompletions] = useState<CompletionsByDate>(() => {
    try {
      const saved = localStorage.getItem('tracker_completions');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [journalEntries, setJournalEntries] = useState<JournalByDate>(() => {
    try {
      const saved = localStorage.getItem('tracker_journal');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [overridesByDate, setOverridesByDate] = useState<HabitOverridesByDate>(
    () => {
      try {
        const saved = localStorage.getItem('tracker_overrides_v1');
        return saved ? JSON.parse(saved) : {};
      } catch {
        return {};
      }
    }
  );

  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [sortMode, setSortMode] = useState<'custom' | 'time'>('custom');

  // Quick jump to specific date state
  const [isJumpOpen, setIsJumpOpen] = useState(false);
  const [jumpDay, setJumpDay] = useState<number>(new Date().getDate());
  const [jumpMonth, setJumpMonth] = useState<number>(new Date().getMonth() + 1);
  const [jumpYear, setJumpYear] = useState<number>(new Date().getFullYear());

  // Copy day hours & notes to other days in current week
  const [isCopyDayOpen, setIsCopyDayOpen] = useState(false);
  const [targetDayIndices, setTargetDayIndices] = useState<number[]>([]);

  // Add habit form
  const [isAddingHabit, setIsAddingHabit] = useState(false);
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitDays, setNewHabitDays] = useState<number[]>([
    0, 1, 2, 3, 4, 5, 6,
  ]);
  const [newHabitTimeWindow, setNewHabitTimeWindow] = useState<
    'flexible' | 'morning'
  >('flexible');
  const [newHabitCategory, setNewHabitCategory] =
    useState<HabitCategory>('general');
  const [newHabitTime, setNewHabitTime] = useState('');
  const [newHabitNote, setNewHabitNote] = useState('');

  // Per-day edit modal state
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editScope, setEditScope] = useState<'day' | 'all'>('day');

  // Dynamic statistics controls
  const [statsMode, setStatsMode] = useState<'unit' | 'custom'>('unit');
  const [statsAmount, setStatsAmount] = useState<number>(1);
  const [statsUnit, setStatsUnit] = useState<TimeUnit>('month');
  const [statsOffset, setStatsOffset] = useState<number>(0);

  const nowInit = new Date();
  const twoWeeksAgo = new Date(
    nowInit.getFullYear(),
    nowInit.getMonth(),
    nowInit.getDate() - 13
  );
  const [startY, setStartY] = useState(twoWeeksAgo.getFullYear());
  const [startM, setStartM] = useState(twoWeeksAgo.getMonth() + 1);
  const [startD, setStartD] = useState(twoWeeksAgo.getDate());
  const [endY, setEndY] = useState(nowInit.getFullYear());
  const [endM, setEndM] = useState(nowInit.getMonth() + 1);
  const [endD, setEndD] = useState(nowInit.getDate());

  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('tracker_habits', JSON.stringify(habits));
  }, [habits]);

  useEffect(() => {
    localStorage.setItem('tracker_completions', JSON.stringify(completions));
  }, [completions]);

  useEffect(() => {
    localStorage.setItem('tracker_journal', JSON.stringify(journalEntries));
  }, [journalEntries]);

  useEffect(() => {
    localStorage.setItem(
      'tracker_overrides_v1',
      JSON.stringify(overridesByDate)
    );
  }, [overridesByDate]);

  useEffect(() => {
    setJumpDay(selectedDate.getDate());
    setJumpMonth(selectedDate.getMonth() + 1);
    setJumpYear(selectedDate.getFullYear());
  }, [selectedDate]);

  const selectedDateKey = formatDateKey(selectedDate);
  const todayKey = formatDateKey(new Date());
  const isSelectedToday = selectedDateKey === todayKey;
  const currentHour = new Date().getHours();
  const currentWeekDays = useMemo(
    () => getWeekDates(selectedDate),
    [selectedDate]
  );

  const todayHabits = useMemo(() => {
    const filtered = habits.filter((h) =>
      isHabitScheduledOnDate(h, selectedDate, overridesByDate)
    );
    if (sortMode === 'time') {
      return [...filtered].sort((a, b) => {
        const tA = getEffectiveMeta(a, selectedDateKey, overridesByDate).time;
        const tB = getEffectiveMeta(b, selectedDateKey, overridesByDate).time;
        if (tA && tB) return tA.localeCompare(tB);
        if (tA && !tB) return -1;
        if (!tA && tB) return 1;
        return a.order - b.order;
      });
    }
    return [...filtered].sort((a, b) => a.order - b.order);
  }, [habits, selectedDate, selectedDateKey, overridesByDate, sortMode]);

  const dayCompletions = completions[selectedDateKey] || {};

  const { completedCount, skippedCount, effectiveTotal, progressPercent } =
    useMemo(() => {
      let comp = 0;
      let skip = 0;
      for (const h of todayHabits) {
        const st = dayCompletions[h.id];
        if (st === 'completed') comp += 1;
        else if (st === 'skipped') skip += 1;
      }
      const effTotal = Math.max(0, todayHabits.length - skip);
      const pct = effTotal > 0 ? Math.round((comp / effTotal) * 100) : 0;
      return {
        completedCount: comp,
        skippedCount: skip,
        effectiveTotal: effTotal,
        progressPercent: pct,
      };
    }, [todayHabits, dayCompletions]);

  const dailyQuote = useMemo(() => {
    if (todayHabits.length === 0) return 'אין הרגלים מתוכננים להיום.';
    let hasFailed = false;
    let hasPending = false;
    let allDoneOrSkipped = true;

    for (const h of todayHabits) {
      const meta = getEffectiveMeta(h, selectedDateKey, overridesByDate);
      let st: HabitStatus | undefined = dayCompletions[h.id];
      if (
        !st &&
        isSelectedToday &&
        h.timeWindow === 'morning' &&
        !meta.time &&
        currentHour >= 12
      ) {
        st = 'failed';
      }
      if (st === 'completed' || st === 'skipped') {
        // ok
      } else if (st === 'failed') {
        hasFailed = true;
        allDoneOrSkipped = false;
      } else {
        hasPending = true;
        allDoneOrSkipped = false;
      }
    }

    const cat = allDoneOrSkipped
      ? 'all_completed'
      : hasPending
      ? hasFailed
        ? 'gave_up_early'
        : 'active_pending'
      : 'missed_expired';
    const list = MOTIVATION_QUOTES[cat];
    return list[Math.floor(Math.random() * list.length)];
  }, [
    todayHabits,
    dayCompletions,
    selectedDateKey,
    overridesByDate,
    isSelectedToday,
    currentHour,
  ]);

  const handleApplyJumpDate = () => {
    const maxDay = getDaysInMonth(jumpYear, jumpMonth);
    const safeDay = Math.min(Math.max(1, jumpDay), maxDay);
    setSelectedDate(new Date(jumpYear, jumpMonth - 1, safeDay));
    setIsJumpOpen(false);
  };

  const openCopyDayPanel = () => {
    const otherDays = [0, 1, 2, 3, 4, 5, 6].filter(
      (d) => d !== selectedDate.getDay()
    );
    setTargetDayIndices(otherDays);
    setIsCopyDayOpen((v) => !v);
  };

  const handleCopyDayToSelectedDays = () => {
    if (targetDayIndices.length === 0) return;

    const sourceSnapshots = habits
      .map((h) => {
        const meta = getEffectiveMeta(h, selectedDateKey, overridesByDate);
        return {
          habitId: h.id,
          time: meta.time || undefined,
          note: meta.note || undefined,
        };
      })
      .filter((item) => item.time || item.note);

    if (sourceSnapshots.length === 0) {
      setBackupMessage('אין שעות או הערות מוגדרות ביום זה להעתקה.');
      setTimeout(() => setBackupMessage(null), 3000);
      return;
    }

    setOverridesByDate((prev) => {
      const next = { ...prev };
      for (const dIdx of targetDayIndices) {
        const targetDateObj = currentWeekDays[dIdx];
        if (!targetDateObj) continue;
        const targetKey = formatDateKey(targetDateObj);
        if (targetKey === selectedDateKey) continue;

        const targetDayMap = { ...(next[targetKey] || {}) };
        for (const snap of sourceSnapshots) {
          targetDayMap[snap.habitId] = {
            ...(targetDayMap[snap.habitId] || {}),
            ...(snap.time !== undefined ? { time: snap.time } : {}),
            ...(snap.note !== undefined ? { note: snap.note } : {}),
          };
        }
        next[targetKey] = targetDayMap;
      }
      return next;
    });

    setIsCopyDayOpen(false);
    setBackupMessage(
      `שעות והערות מיום ${DAYS[selectedDate.getDay()]} הועתקו ל-${
        targetDayIndices.length
      } ימים.`
    );
    setTimeout(() => setBackupMessage(null), 3000);
  };

  const setStatus = (habitId: string, value: HabitStatus) => {
    setCompletions((prev) => {
      const dayMap = { ...(prev[selectedDateKey] || {}) };
      if (dayMap[habitId] === value) {
        delete dayMap[habitId];
      } else {
        dayMap[habitId] = value;
      }
      return { ...prev, [selectedDateKey]: dayMap };
    });
  };

  const excludeHabitForSelectedDateOnly = (habitId: string) => {
    setOverridesByDate((prev) => {
      const dayMap = { ...(prev[selectedDateKey] || {}) };
      dayMap[habitId] = { ...(dayMap[habitId] || {}), excluded: true };
      return { ...prev, [selectedDateKey]: dayMap };
    });
  };

  const restoreHabitForSelectedDate = (habitId: string) => {
    setOverridesByDate((prev) => {
      const dayMap = { ...(prev[selectedDateKey] || {}) };
      const cur = { ...(dayMap[habitId] || {}) };
      delete cur.excluded;
      dayMap[habitId] = cur;
      return { ...prev, [selectedDateKey]: dayMap };
    });
  };

  const openHabitEditor = (habit: Habit) => {
    const meta = getEffectiveMeta(habit, selectedDateKey, overridesByDate);
    setEditingHabitId(habit.id);
    setEditTime(meta.time || '');
    setEditNote(meta.note || '');
    setEditScope('day');
  };

  const saveHabitEditor = () => {
    if (!editingHabitId) return;
    const cleanTime = editTime.trim() || undefined;
    const cleanNote = editNote.trim() || undefined;

    if (editScope === 'day') {
      setOverridesByDate((prev) => {
        const dayMap = { ...(prev[selectedDateKey] || {}) };
        dayMap[editingHabitId] = {
          ...(dayMap[editingHabitId] || {}),
          time: cleanTime,
          note: cleanNote,
          excluded: false,
        };
        return { ...prev, [selectedDateKey]: dayMap };
      });
    } else {
      setHabits((prev) =>
        prev.map((h) =>
          h.id === editingHabitId
            ? {
                ...h,
                defaultTime: cleanTime,
                defaultNote: cleanNote,
              }
            : h
        )
      );
    }
    setEditingHabitId(null);
  };

  const handleClonePreviousWeek = () => {
    const prevWeekRef = new Date(selectedDate);
    prevWeekRef.setDate(prevWeekRef.getDate() - 7);
    const srcDays = getWeekDates(prevWeekRef);
    const dstDays = getWeekDates(selectedDate);

    setOverridesByDate((prev) => {
      const next = { ...prev };
      for (let i = 0; i < 7; i++) {
        const srcKey = formatDateKey(srcDays[i]);
        const dstKey = formatDateKey(dstDays[i]);
        const srcDay = prev[srcKey];
        if (srcDay) {
          const dstDay = { ...(next[dstKey] || {}) };
          Object.entries(srcDay).forEach(([hId, ov]) => {
            if (ov.time || ov.note) {
              dstDay[hId] = {
                ...dstDay[hId],
                ...(ov.time !== undefined ? { time: ov.time } : {}),
                ...(ov.note !== undefined ? { note: ov.note } : {}),
              };
            }
          });
          next[dstKey] = dstDay;
        }
      }
      return next;
    });
    setBackupMessage('שעות ותיאורים הועתקו מהשבוע הקודם.');
    setTimeout(() => setBackupMessage(null), 3000);
  };

  const handleMoveHabit = (habitId: string, dir: 'up' | 'down') => {
    setHabits((prev) => {
      const sorted = [...prev].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((h) => h.id === habitId);
      if (idx === -1) return prev;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= sorted.length) return prev;
      const copy = [...sorted];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy.map((h, i) => ({ ...h, order: i }));
    });
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    const maxOrder = habits.reduce((m, h) => Math.max(m, h.order), -1);
    const created: Habit = {
      id: Date.now().toString(),
      name: newHabitName.trim(),
      days: newHabitDays.length > 0 ? newHabitDays : [0, 1, 2, 3, 4, 5, 6],
      timeWindow: newHabitTimeWindow,
      createdAt: formatDateKey(new Date()),
      order: maxOrder + 1,
      category: newHabitCategory,
      defaultTime: newHabitTime.trim() || undefined,
      defaultNote: newHabitNote.trim() || undefined,
    };
    setHabits((prev) => [...prev, created]);
    setNewHabitName('');
    setNewHabitDays([0, 1, 2, 3, 4, 5, 6]);
    setNewHabitTimeWindow('flexible');
    setNewHabitCategory('general');
    setNewHabitTime('');
    setNewHabitNote('');
    setIsAddingHabit(false);
  };

  const deleteHabit = (id: string) => {
    if (window.confirm('האם למחוק הרגל זה לצמיתות?')) {
      setHabits((prev) => prev.filter((h) => h.id !== id));
    }
  };

  const statsData = useMemo(() => {
    const base = new Date();
    const todayClean = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate()
    );
    let rangeStart: Date;
    let rangeEnd: Date;
    let rangeLabel: string;

    if (statsMode === 'custom') {
      const s = new Date(startY, startM - 1, startD);
      const e = new Date(endY, endM - 1, endD);
      rangeStart = s <= e ? s : e;
      rangeEnd = s <= e ? e : s;
      rangeLabel = `${rangeStart.getDate()}/${
        rangeStart.getMonth() + 1
      }/${rangeStart.getFullYear()} – ${rangeEnd.getDate()}/${
        rangeEnd.getMonth() + 1
      }/${rangeEnd.getFullYear()}`;
    } else {
      const amt = Math.max(1, Math.floor(statsAmount || 1));
      const off = Math.max(0, Math.floor(statsOffset || 0));

      if (statsUnit === 'week') {
        const curSun = getWeekStartSunday(todayClean);
        rangeEnd = new Date(curSun);
        rangeEnd.setDate(rangeEnd.getDate() - off * amt * 7 + (amt * 7 - 1));
        rangeStart = new Date(rangeEnd);
        rangeStart.setDate(rangeEnd.getDate() - (amt * 7 - 1));

        rangeLabel = `${rangeStart.getDate()}/${
          rangeStart.getMonth() + 1
        } – ${rangeEnd.getDate()}/${
          rangeEnd.getMonth() + 1
        }/${rangeEnd.getFullYear()}`;
      } else if (statsUnit === 'month') {
        const monthsBack = off * amt;
        rangeEnd = new Date(
          todayClean.getFullYear(),
          todayClean.getMonth() - monthsBack + 1,
          0
        );
        rangeStart = new Date(
          rangeEnd.getFullYear(),
          rangeEnd.getMonth() - amt + 1,
          1
        );

        if (amt === 1) {
          rangeLabel = `${
            MONTHS_HE[rangeStart.getMonth()]
          } ${rangeStart.getFullYear()}`;
        } else {
          rangeLabel = `${
            MONTHS_HE[rangeStart.getMonth()]
          } ${rangeStart.getFullYear()} – ${
            MONTHS_HE[rangeEnd.getMonth()]
          } ${rangeEnd.getFullYear()}`;
        }
      } else if (statsUnit === 'quarter') {
        const qStartMonth = Math.floor(todayClean.getMonth() / 3) * 3;
        rangeEnd = new Date(
          todayClean.getFullYear(),
          qStartMonth - off * amt * 3 + amt * 3,
          0
        );
        rangeStart = new Date(
          rangeEnd.getFullYear(),
          rangeEnd.getMonth() - amt * 3 + 1,
          1
        );
        const qNum = Math.floor(rangeStart.getMonth() / 3) + 1;

        if (amt === 1) {
          rangeLabel = `רבעון ${qNum} · ${MONTHS_HE[rangeStart.getMonth()]}–${
            MONTHS_HE[rangeEnd.getMonth()]
          } ${rangeStart.getFullYear()}`;
        } else {
          rangeLabel = `${
            MONTHS_HE[rangeStart.getMonth()]
          } ${rangeStart.getFullYear()} – ${
            MONTHS_HE[rangeEnd.getMonth()]
          } ${rangeEnd.getFullYear()}`;
        }
      } else {
        const endYr = todayClean.getFullYear() - off * amt;
        const startYr = endYr - amt + 1;
        rangeStart = new Date(startYr, 0, 1);
        rangeEnd = new Date(endYr, 11, 31);
        rangeLabel = amt === 1 ? `שנת ${endYr}` : `${startYr} – ${endYr}`;
      }
    }

    const spanDays = Math.max(
      1,
      Math.round(
        (rangeEnd.getTime() - rangeStart.getTime()) / (1000 * 60 * 60 * 24)
      ) + 1
    );
    const bucketGranularity: 'day' | 'week' | 'month' =
      spanDays <= 31 ? 'day' : spanDays <= 183 ? 'week' : 'month';

    let scheduledTasks = 0;
    let completedTasks = 0;
    let skippedTasks = 0;

    const perHabit = new Map<
      string,
      {
        id: string;
        name: string;
        completed: number;
        scheduled: number;
        skipped: number;
      }
    >();
    habits.forEach((h) => {
      perHabit.set(h.id, {
        id: h.id,
        name: h.name,
        completed: 0,
        scheduled: 0,
        skipped: 0,
      });
    });

    const dowStats = DAYS.map((name, idx) => ({
      dayIndex: idx,
      name,
      completed: 0,
      scheduled: 0,
      rate: 0,
    }));

    const buckets = new Map<
      string,
      {
        key: string;
        label: string;
        completed: number;
        scheduled: number;
        rate: number;
      }
    >();

    const cursor = new Date(
      rangeStart.getFullYear(),
      rangeStart.getMonth(),
      rangeStart.getDate()
    );
    const bound = new Date(
      rangeEnd.getFullYear(),
      rangeEnd.getMonth(),
      rangeEnd.getDate()
    );

    while (cursor <= bound) {
      const dKey = formatDateKey(cursor);
      const dow = cursor.getDay();
      const dayComps = completions[dKey] || {};

      const bKey =
        bucketGranularity === 'day'
          ? dKey
          : bucketGranularity === 'week'
          ? formatDateKey(getWeekStartSunday(cursor))
          : `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
              2,
              '0'
            )}`;

      const bLabel =
        bucketGranularity === 'day'
          ? `${cursor.getDate()}/${cursor.getMonth() + 1}`
          : bucketGranularity === 'week'
          ? `${getWeekStartSunday(cursor).getDate()}/${
              getWeekStartSunday(cursor).getMonth() + 1
            }`
          : `${MONTHS_HE[cursor.getMonth()].slice(0, 3)} ${String(
              cursor.getFullYear()
            ).slice(2)}`;

      if (!buckets.has(bKey)) {
        buckets.set(bKey, {
          key: bKey,
          label: bLabel,
          completed: 0,
          scheduled: 0,
          rate: 0,
        });
      }
      const bucket = buckets.get(bKey)!;

      for (const h of habits) {
        if (isHabitScheduledOnDate(h, cursor, overridesByDate)) {
          const st = dayComps[h.id];
          const hEntry = perHabit.get(h.id)!;

          if (st === 'skipped') {
            skippedTasks += 1;
            hEntry.skipped += 1;
            continue;
          }

          scheduledTasks += 1;
          hEntry.scheduled += 1;
          dowStats[dow].scheduled += 1;
          bucket.scheduled += 1;

          if (st === 'completed') {
            completedTasks += 1;
            hEntry.completed += 1;
            dowStats[dow].completed += 1;
            bucket.completed += 1;
          }
        }
      }

      cursor.setDate(cursor.getDate() + 1);
    }

    const successRate =
      scheduledTasks > 0
        ? Math.round((completedTasks / scheduledTasks) * 100)
        : 0;

    const habitList = Array.from(perHabit.values())
      .filter((x) => x.scheduled > 0 || x.skipped > 0)
      .map((x) => ({
        ...x,
        rate:
          x.scheduled > 0 ? Math.round((x.completed / x.scheduled) * 100) : 0,
      }))
      .sort((a, b) => b.rate - a.rate);

    const dowFinal = dowStats.map((d) => ({
      ...d,
      rate: d.scheduled > 0 ? Math.round((d.completed / d.scheduled) * 100) : 0,
    }));

    const trendList = Array.from(buckets.values()).map((b) => ({
      ...b,
      rate: b.scheduled > 0 ? Math.round((b.completed / b.scheduled) * 100) : 0,
    }));

    const frictionCandidates = dowFinal
      .filter((d) => d.scheduled >= 2 && d.rate < 100)
      .sort((a, b) => a.rate - b.rate);

    const frictionPoint =
      frictionCandidates.length > 0
        ? {
            dayName: frictionCandidates[0].name,
            rate: frictionCandidates[0].rate,
            completed: frictionCandidates[0].completed,
            scheduled: frictionCandidates[0].scheduled,
          }
        : null;

    return {
      rangeLabel,
      bucketGranularity,
      scheduledTasks,
      completedTasks,
      skippedTasks,
      successRate,
      habitList,
      dowFinal,
      trendList,
      frictionPoint,
    };
  }, [
    habits,
    completions,
    overridesByDate,
    statsMode,
    statsAmount,
    statsUnit,
    statsOffset,
    startY,
    startM,
    startD,
    endY,
    endM,
    endD,
  ]);

  const handleExportBackup = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      habits,
      completions,
      journalEntries,
      overridesByDate,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `habit-tracker-backup-${formatDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage('קובץ הגיבוי הורד.');
    setTimeout(() => setBackupMessage(null), 3000);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!Array.isArray(parsed.habits)) {
          setBackupMessage('קובץ גיבוי לא תקין.');
          return;
        }
        setHabits(migrateHabits(parsed.habits));
        if (parsed.completions && typeof parsed.completions === 'object') {
          setCompletions(parsed.completions);
        }
        if (
          parsed.journalEntries &&
          typeof parsed.journalEntries === 'object'
        ) {
          setJournalEntries(parsed.journalEntries);
        }
        if (
          parsed.overridesByDate &&
          typeof parsed.overridesByDate === 'object'
        ) {
          setOverridesByDate(parsed.overridesByDate);
        }
        setBackupMessage('הנתונים שוחזרו.');
      } catch {
        setBackupMessage('שגיאה בקריאת הקובץ.');
      }
      setTimeout(() => setBackupMessage(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const excludedTodayHabits = useMemo(
    () =>
      habits.filter(
        (h) =>
          (h.days.includes(selectedDate.getDay()) ||
            Boolean(
              overridesByDate[selectedDateKey]?.[h.id]?.time ||
                overridesByDate[selectedDateKey]?.[h.id]?.note
            )) &&
          Boolean(overridesByDate[selectedDateKey]?.[h.id]?.excluded)
      ),
    [habits, selectedDate, selectedDateKey, overridesByDate]
  );

  return (
    <div
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans"
      dir="rtl"
    >
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-indigo-600 p-2 rounded-xl text-white">
              <Sparkles className="w-4 h-4" />
            </div>
            <h1 className="font-bold text-base">מעקב הרגלים</h1>
          </div>

          <button
            type="button"
            onClick={() => setIsAddingHabit((v) => !v)}
            className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-2 rounded-xl transition"
          >
            <Plus className="w-4 h-4" />
            <span>הוסף הרגל</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-md w-full mx-auto p-4 pb-24 space-y-4">
        {backupMessage && (
          <div className="bg-indigo-950/80 border border-indigo-500/40 text-indigo-200 text-xs px-3.5 py-2.5 rounded-xl">
            {backupMessage}
          </div>
        )}

        {isAddingHabit && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <h3 className="font-bold text-slate-100 text-sm">הרגל חדש</h3>
            <form onSubmit={handleAddHabit} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  שם ההרגל
                </label>
                <input
                  type="text"
                  placeholder="לדוגמה: אימון כוח"
                  value={newHabitName}
                  onChange={(e) => setNewHabitName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    סיווג
                  </label>
                  <select
                    value={newHabitCategory}
                    onChange={(e) =>
                      setNewHabitCategory(e.target.value as HabitCategory)
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="general">ללא תג</option>
                    <option value="body">גוף</option>
                    <option value="work">עבודה</option>
                    <option value="routine">שגרה</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    חלון זמן
                  </label>
                  <select
                    value={newHabitTimeWindow}
                    onChange={(e) =>
                      setNewHabitTimeWindow(
                        e.target.value as 'flexible' | 'morning'
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="flexible">גמיש</option>
                    <option value="morning">בוקר</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  שעה קבועה
                </label>
                <AlarmTimePicker
                  value={newHabitTime}
                  onChange={setNewHabitTime}
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  תיאור
                </label>
                <input
                  type="text"
                  placeholder="תיאור קצר"
                  value={newHabitNote}
                  onChange={(e) => setNewHabitNote(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">
                  ימים
                </label>
                <div className="grid grid-cols-7 gap-1">
                  {DAYS.map((day, idx) => {
                    const active = newHabitDays.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setNewHabitDays((prev) =>
                            prev.includes(idx)
                              ? prev.filter((d) => d !== idx)
                              : [...prev, idx]
                          )
                        }
                        className={`py-2 text-xs font-medium rounded-lg transition ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-950 text-slate-500 border border-slate-800'
                        }`}
                      >
                        {day[0]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-xl text-xs font-semibold transition"
                >
                  שמור
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddingHabit(false)}
                  className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  ביטול
                </button>
              </div>
            </form>
          </div>
        )}

        {editingHabitId && (
          <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">
                שעה ותיאור · {selectedDate.toLocaleDateString('he-IL')}
              </h3>
              <button
                type="button"
                onClick={() => setEditingHabitId(null)}
                className="text-slate-400 hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">שעה</label>
              <AlarmTimePicker value={editTime} onChange={setEditTime} />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">תיאור</label>
              <input
                type="text"
                placeholder="הוסף תיאור..."
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditScope('day')}
                className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition ${
                  editScope === 'day'
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                ליום זה בלבד
              </button>
              <button
                type="button"
                onClick={() => setEditScope('all')}
                className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition ${
                  editScope === 'all'
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                לכל הימים הקבועים
              </button>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={saveHabitEditor}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-xl text-xs font-semibold transition"
              >
                שמור
              </button>
              <button
                type="button"
                onClick={() => setEditingHabitId(null)}
                className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs font-semibold"
              >
                סגור
              </button>
            </div>
          </div>
        )}

        {activeTab === 'today' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 text-center">
              <p className="text-xs text-slate-200">{dailyQuote}</p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-slate-300">
                  {MONTHS_HE[selectedDate.getMonth()]}{' '}
                  {selectedDate.getFullYear()}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(selectedDate);
                      d.setDate(d.getDate() - 7);
                      setSelectedDate(d);
                    }}
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400"
                    title="שבוע קודם"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(new Date())}
                    className="text-xs text-indigo-400 font-semibold px-2 py-1 hover:bg-slate-800 rounded-lg"
                  >
                    היום
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsJumpOpen((v) => !v)}
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg transition ${
                      isJumpOpen
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800'
                    }`}
                    title="קפיצה לתאריך"
                  >
                    <CalendarSearch className="w-3.5 h-3.5" />
                    <span>קפיצה</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date(selectedDate);
                      d.setDate(d.getDate() + 7);
                      setSelectedDate(d);
                    }}
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400"
                    title="שבוע הבא"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isJumpOpen && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      value={jumpDay}
                      onChange={(e) => setJumpDay(Number(e.target.value))}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {Array.from(
                        { length: getDaysInMonth(jumpYear, jumpMonth) },
                        (_, i) => i + 1
                      ).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>

                    <select
                      value={jumpMonth}
                      onChange={(e) => setJumpMonth(Number(e.target.value))}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {MONTHS_HE.map((mName, idx) => (
                        <option key={mName} value={idx + 1}>
                          {mName}
                        </option>
                      ))}
                    </select>

                    <select
                      value={jumpYear}
                      onChange={(e) => setJumpYear(Number(e.target.value))}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100"
                    >
                      {[2025, 2026, 2027, 2028].map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleApplyJumpDate}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold py-1.5 rounded-lg transition"
                    >
                      עבור לתאריך
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsJumpOpen(false)}
                      className="bg-slate-800 text-slate-300 text-xs font-semibold px-3 py-1.5 rounded-lg"
                    >
                      ביטול
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-7 gap-1">
                {currentWeekDays.map((date) => {
                  const key = formatDateKey(date);
                  const isSelected = key === selectedDateKey;
                  const isActualToday = key === todayKey;
                  const dHabits = habits.filter((h) =>
                    isHabitScheduledOnDate(h, date, overridesByDate)
                  );
                  const dComps = completions[key] || {};
                  const nonSkipped = dHabits.filter(
                    (h) => dComps[h.id] !== 'skipped'
                  );
                  const allDone =
                    nonSkipped.length > 0 &&
                    nonSkipped.every((h) => dComps[h.id] === 'completed');

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      className={`flex flex-col items-center py-2 px-1 rounded-xl transition relative ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : isActualToday
                          ? 'bg-slate-800/90 text-indigo-300 ring-1 ring-indigo-500/40'
                          : 'hover:bg-slate-800/50 text-slate-400'
                      }`}
                    >
                      <span className="text-[10px] font-medium">
                        {DAYS[date.getDay()]}
                      </span>
                      <span className="text-sm font-bold mt-0.5">
                        {date.getDate()}
                      </span>
                      {allDone && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={`rounded-2xl p-4 border transition ${
                isSelectedToday
                  ? 'bg-slate-900 border-indigo-500/35'
                  : 'bg-slate-900/70 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-100">
                      יום {DAYS[selectedDate.getDay()]} ·{' '}
                      {selectedDate.getDate()}/{selectedDate.getMonth() + 1}
                    </h2>
                    {isSelectedToday && (
                      <span className="text-[10px] bg-indigo-950 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-800/50">
                        היום
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {completedCount}/{effectiveTotal} בוצעו
                    {skippedCount > 0 ? ` · ${skippedCount} פטור` : ''}
                  </p>
                </div>
                <span className="text-lg font-extrabold text-indigo-400">
                  {progressPercent}%
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between flex-wrap gap-1.5 mt-3 pt-3 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() =>
                    setSortMode((m) => (m === 'custom' ? 'time' : 'custom'))
                  }
                  className={`flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg border transition ${
                    sortMode === 'time'
                      ? 'bg-indigo-950/80 border-indigo-500/40 text-indigo-300 font-semibold'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {sortMode === 'time' ? 'ממוין לפי שעה' : 'מיין לפי שעה'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openCopyDayPanel}
                  className={`flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg border transition ${
                    isCopyDayOpen
                      ? 'bg-indigo-950/80 border-indigo-500/40 text-indigo-300 font-semibold'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
                  }`}
                >
                  <Copy className="w-3.5 h-3.5 text-indigo-400" />
                  <span>העתק יום לימים</span>
                </button>

                <button
                  type="button"
                  onClick={handleClonePreviousWeek}
                  className="flex items-center gap-1 text-[11px] bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 px-2.5 py-1.5 rounded-lg transition"
                >
                  <Copy className="w-3.5 h-3.5 text-indigo-400" />
                  <span>העתק שבוע קודם</span>
                </button>
              </div>

              {isCopyDayOpen && (
                <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-300 font-semibold">
                      העתק שעות והערות מיום {DAYS[selectedDate.getDay()]} אל:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const allOther = [0, 1, 2, 3, 4, 5, 6].filter(
                          (d) => d !== selectedDate.getDay()
                        );
                        setTargetDayIndices((prev) =>
                          prev.length === allOther.length ? [] : allOther
                        );
                      }}
                      className="text-[10px] text-indigo-400 hover:underline"
                    >
                      בחר / בטל הכול
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {DAYS.map((dayLabel, dIdx) => {
                      const isSourceDay = dIdx === selectedDate.getDay();
                      const isSelectedTarget = targetDayIndices.includes(dIdx);
                      return (
                        <button
                          key={dIdx}
                          type="button"
                          disabled={isSourceDay}
                          onClick={() =>
                            setTargetDayIndices((prev) =>
                              prev.includes(dIdx)
                                ? prev.filter((x) => x !== dIdx)
                                : [...prev, dIdx]
                            )
                          }
                          className={`py-1.5 text-[11px] font-medium rounded-lg transition ${
                            isSourceDay
                              ? 'bg-slate-900 text-slate-600 border border-slate-800/50 cursor-not-allowed'
                              : isSelectedTarget
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-950 text-slate-400 border border-slate-800'
                          }`}
                        >
                          {dayLabel[0]}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={targetDayIndices.length === 0}
                      onClick={handleCopyDayToSelectedDays}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold py-1.5 rounded-lg transition"
                    >
                      העתק ({targetDayIndices.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCopyDayOpen(false)}
                      className="bg-slate-800 text-slate-300 text-xs font-semibold px-3 py-1.5 rounded-lg"
                    >
                      סגור
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {todayHabits.length === 0 ? (
                <div className="text-center py-8 bg-slate-900/40 border border-slate-800/70 rounded-2xl">
                  <p className="text-sm text-slate-400">אין הרגלים ליום זה</p>
                </div>
              ) : (
                todayHabits.map((habit) => {
                  const meta = getEffectiveMeta(
                    habit,
                    selectedDateKey,
                    overridesByDate
                  );
                  let status: HabitStatus | undefined =
                    dayCompletions[habit.id];
                  if (
                    !status &&
                    isSelectedToday &&
                    habit.timeWindow === 'morning' &&
                    !meta.time &&
                    currentHour >= 12
                  ) {
                    status = 'failed';
                  }

                  const isCompleted = status === 'completed';
                  const isFailed = status === 'failed';
                  const isSkipped = status === 'skipped';
                  const catStyle =
                    CATEGORY_META[habit.category] || CATEGORY_META.general;
                  const streak = computeSmartStreak(
                    habit,
                    completions,
                    overridesByDate
                  );

                  return (
                    <div
                      key={habit.id}
                      className={`p-3.5 rounded-2xl border transition ${
                        catStyle.border
                      } ${
                        isCompleted
                          ? 'bg-emerald-950/20 border-emerald-500/30'
                          : isSkipped
                          ? 'bg-slate-900/60 border-slate-700/60 opacity-85'
                          : isFailed
                          ? 'bg-rose-950/20 border-rose-500/30'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span
                              className={`text-sm font-semibold ${
                                isCompleted
                                  ? 'line-through text-emerald-300/90'
                                  : isSkipped
                                  ? 'text-slate-400'
                                  : isFailed
                                  ? 'line-through text-rose-300'
                                  : 'text-slate-100'
                              }`}
                            >
                              {habit.name}
                            </span>

                            {habit.category !== 'general' && catStyle.label && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border ${catStyle.badge}`}
                              >
                                {catStyle.label}
                              </span>
                            )}

                            {meta.time && (
                              <span className="text-[10px] bg-slate-800 text-indigo-300 px-2 py-0.5 rounded-full font-medium">
                                {meta.time}
                              </span>
                            )}
                          </div>

                          {meta.note && (
                            <p className="text-xs text-slate-300/90 mt-1 break-words">
                              {meta.note}
                            </p>
                          )}

                          <div className="flex items-center flex-wrap gap-3 mt-1.5 text-[11px] text-slate-400">
                            {streak.current > 0 && (
                              <span className="flex items-center gap-1 text-amber-400/90">
                                <Flame className="w-3 h-3" />
                                רצף {streak.current} (שיא {streak.best})
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => openHabitEditor(habit)}
                              className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 font-medium"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>שעה/תיאור</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                excludeHabitForSelectedDateOnly(habit.id)
                              }
                              className="text-slate-500 hover:text-rose-300"
                            >
                              הסר מהיום בלבד
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setStatus(habit.id, 'completed')}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                              isCompleted
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                            title="בוצע"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setStatus(habit.id, 'skipped')}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                              isSkipped
                                ? 'bg-amber-600 text-white'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                            title="פטור"
                          >
                            <PauseCircle className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setStatus(habit.id, 'failed')}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                              isFailed
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                            title="לא בוצע"
                          >
                            <X className="w-4 h-4 stroke-[3]" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {excludedTodayHabits.length > 0 && (
              <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-3 space-y-2">
                <span className="text-[11px] text-slate-400 font-semibold block">
                  הוסרו מיום זה בלבד:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {excludedTodayHabits.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => restoreHabitForSelectedDate(h.id)}
                      className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg"
                    >
                      + החזר: {h.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'journal' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-indigo-400" />
                <h2 className="text-sm font-bold text-slate-100">מחברת</h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(selectedDate);
                    d.setDate(d.getDate() - 1);
                    setSelectedDate(d);
                  }}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-indigo-300 font-semibold bg-indigo-950/70 px-2.5 py-1 rounded-lg border border-indigo-800/40">
                  {selectedDate.getDate()} {MONTHS_HE[selectedDate.getMonth()]}{' '}
                  {selectedDate.getFullYear()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(selectedDate);
                    d.setDate(d.getDate() + 1);
                    setSelectedDate(d);
                  }}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            <textarea
              value={journalEntries[selectedDateKey] || ''}
              onChange={(e) =>
                setJournalEntries((prev) => ({
                  ...prev,
                  [selectedDateKey]: e.target.value,
                }))
              }
              placeholder="כתוב כאן..."
              rows={9}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 leading-relaxed resize-none"
            />
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-bold text-slate-100">תקופה</h2>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setStatsMode('unit')}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold ${
                      statsMode === 'unit'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    יחידות זמן
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatsMode('custom')}
                    className={`text-[11px] px-2.5 py-1 rounded-lg font-semibold ${
                      statsMode === 'custom'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    טווח מותאם
                  </button>
                </div>
              </div>

              {statsMode === 'unit' ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        כמות
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={104}
                        value={statsAmount}
                        onChange={(e) => {
                          setStatsAmount(
                            Math.max(1, Number(e.target.value) || 1)
                          );
                          setStatsOffset(0);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        יחידה
                      </label>
                      <select
                        value={statsUnit}
                        onChange={(e) => {
                          setStatsUnit(e.target.value as TimeUnit);
                          setStatsOffset(0);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-100"
                      >
                        <option value="week">שבועות</option>
                        <option value="month">חודשים</option>
                        <option value="quarter">רבעונים</option>
                        <option value="year">שנים</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl p-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStatsOffset((o) => o + 1)}
                      className="flex items-center gap-1 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg shrink-0"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      <span>אחורה</span>
                    </button>

                    <div className="text-center min-w-0 flex-1">
                      <div className="text-xs font-bold text-indigo-300 truncate">
                        {statsData.rangeLabel}
                      </div>
                      {statsOffset > 0 && (
                        <button
                          type="button"
                          onClick={() => setStatsOffset(0)}
                          className="text-[10px] text-slate-400 underline"
                        >
                          חזור להיום
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={statsOffset === 0}
                      onClick={() => setStatsOffset((o) => Math.max(0, o - 1))}
                      className="flex items-center gap-1 text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 px-2.5 py-1.5 rounded-lg shrink-0"
                    >
                      <span>קדימה</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      מתאריך
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={startD}
                        onChange={(e) => setStartD(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-slate-100"
                      >
                        {Array.from({ length: 31 }, (_, i) => i + 1).map(
                          (d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          )
                        )}
                      </select>
                      <select
                        value={startM}
                        onChange={(e) => setStartM(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-slate-100"
                      >
                        {MONTHS_HE.map((mName, idx) => (
                          <option key={mName} value={idx + 1}>
                            {mName}
                          </option>
                        ))}
                      </select>
                      <select
                        value={startY}
                        onChange={(e) => setStartY(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-slate-100"
                      >
                        {[2025, 2026, 2027, 2028].map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      עד תאריך
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={endD}
                        onChange={(e) => setEndD(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-slate-100"
                      >
                        {Array.from({ length: 31 }, (_, i) => i + 1).map(
                          (d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          )
                        )}
                      </select>
                      <select
                        value={endM}
                        onChange={(e) => setEndM(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-slate-100"
                      >
                        {MONTHS_HE.map((mName, idx) => (
                          <option key={mName} value={idx + 1}>
                            {mName}
                          </option>
                        ))}
                      </select>
                      <select
                        value={endY}
                        onChange={(e) => setEndY(Number(e.target.value))}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-2 py-2 text-xs text-slate-100"
                      >
                        {[2025, 2026, 2027, 2028].map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400">אחוז הצלחה</span>
                  <div className="text-3xl font-black text-indigo-400 mt-0.5">
                    {statsData.successRate}%
                  </div>
                </div>
                <div className="text-left text-xs text-slate-400">
                  <div>
                    בוצעו:{' '}
                    <strong className="text-slate-200">
                      {statsData.completedTasks}
                    </strong>{' '}
                    / {statsData.scheduledTasks}
                  </div>
                  {statsData.skippedTasks > 0 && (
                    <div className="text-[11px] text-amber-400/90 mt-0.5">
                      פטור: {statsData.skippedTasks}
                    </div>
                  )}
                </div>
              </div>

              {statsData.frictionPoint && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-300">
                    <span className="font-bold text-amber-300">
                      נקודת חיכוך: יום {statsData.frictionPoint.dayName}
                    </span>{' '}
                    ({statsData.frictionPoint.rate}% ·{' '}
                    {statsData.frictionPoint.completed}/
                    {statsData.frictionPoint.scheduled})
                  </div>
                </div>
              )}
            </div>

            {statsData.trendList.length > 0 && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-200">מגמה</h3>
                  <span className="text-[10px] text-slate-400">
                    {statsData.bucketGranularity === 'day'
                      ? 'ימים'
                      : statsData.bucketGranularity === 'week'
                      ? 'שבועות'
                      : 'חודשים'}
                  </span>
                </div>
                <div className="flex items-end gap-1.5 h-28 overflow-x-auto pb-1">
                  {statsData.trendList.map((b) => (
                    <div
                      key={b.key}
                      className="flex-1 min-w-[28px] flex flex-col items-center gap-1"
                    >
                      <span className="text-[9px] text-slate-400">
                        {b.rate}%
                      </span>
                      <div className="w-full bg-slate-950 rounded-t-md h-20 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-indigo-500/85 rounded-t-md transition-all"
                          style={{ height: `${b.rate}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-slate-400 truncate max-w-full">
                        {b.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <h3 className="text-xs font-bold text-slate-200">ימים בשבוע</h3>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {statsData.dowFinal.map((d) => (
                  <div
                    key={d.dayIndex}
                    className="bg-slate-950 border border-slate-800/80 rounded-xl py-2 px-1"
                  >
                    <div className="text-[10px] text-slate-400">{d.name}</div>
                    <div className="text-xs font-bold text-slate-100 mt-1">
                      {d.scheduled > 0 ? `${d.rate}%` : '-'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-200">לפי הרגל</h3>
              {statsData.habitList.map((h) => (
                <div key={h.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-200">{h.name}</span>
                    <span className="text-slate-400">
                      {h.completed}/{h.scheduled} ({h.rate}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        h.rate >= 80
                          ? 'bg-emerald-500'
                          : h.rate >= 50
                          ? 'bg-indigo-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${h.rate}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'habits' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">
                הרגלים ({habits.length})
              </h2>
              <button
                type="button"
                onClick={() => setIsAddingHabit(true)}
                className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                חדש
              </button>
            </div>

            <div className="space-y-2.5">
              {[...habits]
                .sort((a, b) => a.order - b.order)
                .map((habit, idx, arr) => {
                  const catStyle =
                    CATEGORY_META[habit.category] || CATEGORY_META.general;
                  return (
                    <div
                      key={habit.id}
                      className={`bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-2 ${catStyle.border}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-slate-100">
                            {habit.name}
                          </span>
                          {habit.category !== 'general' && catStyle.label && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border ${catStyle.badge}`}
                            >
                              {catStyle.label}
                            </span>
                          )}
                          {habit.defaultTime && (
                            <span className="text-[10px] bg-slate-800 text-indigo-300 px-1.5 py-0.5 rounded">
                              {habit.defaultTime}
                            </span>
                          )}
                        </div>
                        <div className="flex gap-1 mt-2">
                          {DAYS.map((d, dIdx) => (
                            <span
                              key={dIdx}
                              className={`text-[10px] px-1.5 py-0.5 rounded ${
                                habit.days.includes(dIdx)
                                  ? 'bg-indigo-950 text-indigo-300 font-bold'
                                  : 'text-slate-600 bg-slate-950'
                              }`}
                            >
                              {d[0]}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveHabit(habit.id, 'up')}
                          className="p-1.5 bg-slate-800 disabled:opacity-30 rounded-lg text-slate-300"
                          title="העלה למעלה"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() => handleMoveHabit(habit.id, 'down')}
                          className="p-1.5 bg-slate-800 disabled:opacity-30 rounded-lg text-slate-300"
                          title="הורד למטה"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteHabit(habit.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-400"
                          title="מחק הרגל"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-200">גיבוי ושחזור</h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2.5 rounded-xl text-xs font-semibold transition"
                >
                  <Download className="w-4 h-4 text-indigo-400" />
                  <span>ייצוא JSON</span>
                </button>
                <label className="flex-1 flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer">
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>שחזור</span>
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 z-20">
        <div className="max-w-md mx-auto grid grid-cols-4 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className={`flex flex-col items-center py-2 rounded-xl transition ${
              activeTab === 'today'
                ? 'text-indigo-400 font-bold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Calendar className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">היום</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className={`flex flex-col items-center py-2 rounded-xl transition ${
              activeTab === 'journal'
                ? 'text-indigo-400 font-bold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <BookOpen className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">מחברת</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`flex flex-col items-center py-2 rounded-xl transition ${
              activeTab === 'analytics'
                ? 'text-indigo-400 font-bold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <BarChart3 className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">סטטיסטיקה</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('habits')}
            className={`flex flex-col items-center py-2 rounded-xl transition ${
              activeTab === 'habits'
                ? 'text-indigo-400 font-bold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Award className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">הרגלים</span>
          </button>
        </div>
      </nav>
    </div>
  );
}