import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  buildMonthCalendarGrid,
  buildScheduledCareEvents,
  formatRelativeDays,
  getTodayIso,
} from '../hortus/careMath';
import type {
  CareActionType,
  CareTaskCategory,
  HortusState,
  ScheduledCareEvent,
} from '../hortus/types';

export interface CareCalendarViewProps {
  readonly state: HortusState;
  readonly todayIso?: string;
  readonly onQuickCare: (plantId: string, action: CareActionType) => void;
  readonly onToggleTask: (taskId: string) => void;
  readonly onAddTask: (input: {
    readonly title: string;
    readonly description?: string;
    readonly plantId?: string | null;
    readonly dueDate?: string;
    readonly recurringDays?: number | null;
    readonly category?: CareTaskCategory;
  }) => void;
  readonly onDeleteTask: (taskId: string) => void;
  readonly onSelectPlant: (plantId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function CareCalendarView({
  state,
  todayIso = getTodayIso(),
  onQuickCare,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onSelectPlant,
}: CareCalendarViewProps) {
  const initialYear = Number.parseInt(todayIso.slice(0, 4), 10);
  const initialMonth = Number.parseInt(todayIso.slice(5, 7), 10) - 1;

  const [calYear, setCalYear] = useState(initialYear);
  const [calMonth, setCalMonth] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState<string>(todayIso);
  const [taskFilter, setTaskFilter] = useState<'todo' | 'done' | 'all'>('todo');

  // New task form
  const [title, setTitle] = useState('');
  const [plantId, setPlantId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(todayIso);
  const [recurringDays, setRecurringDays] = useState<string>('');
  const [category, setCategory] = useState<CareTaskCategory>('seasonal');

  const queue = useMemo(
    () => buildScheduledCareEvents(state, todayIso, 14),
    [state, todayIso],
  );

  // Full 60-day schedule map for calendar dots
  const calendarEventsByDate = useMemo(() => {
    const extended = buildScheduledCareEvents(state, todayIso, 60);
    const map = new Map<string, ScheduledCareEvent[]>();
    for (const ev of extended.all) {
      const list = map.get(ev.dueDate) ?? [];
      list.push(ev);
      map.set(ev.dueDate, list);
    }
    return map;
  }, [state, todayIso]);

  const monthCells = useMemo(
    () => buildMonthCalendarGrid(calYear, calMonth),
    [calYear, calMonth],
  );

  const selectedDayEvents = calendarEventsByDate.get(selectedDay) ?? [];

  const filteredTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (taskFilter === 'todo') return !task.done;
      if (taskFilter === 'done') return task.done;
      return true;
    });
  }, [state.tasks, taskFilter]);

  const handleShiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(calYear, calMonth + delta, 1));
    setCalYear(dt.getUTCFullYear());
    setCalMonth(dt.getUTCMonth());
  };

  const handleCreateTask = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    const rec = recurringDays.trim() ? Number.parseInt(recurringDays, 10) : null;
    onAddTask({
      title: title.trim(),
      plantId: plantId || null,
      dueDate: dueDate || todayIso,
      recurringDays: rec && rec > 0 ? rec : null,
      category,
    });
    setTitle('');
    setRecurringDays('');
  };

  const handleExecuteEvent = (ev: ScheduledCareEvent) => {
    if (ev.kind === 'water' && ev.plantId) {
      onQuickCare(ev.plantId, 'water');
    } else if (ev.kind === 'fertilize' && ev.plantId) {
      onQuickCare(ev.plantId, 'fertilize');
    } else if (ev.kind === 'task' && ev.taskId) {
      onToggleTask(ev.taskId);
    }
  };

  const renderBucket = (
    testId: string,
    heading: string,
    badgeClass: string,
    events: readonly ScheduledCareEvent[],
    emptyText: string,
  ) => (
    <div data-testid={testId} className="hf-surface flex flex-col rounded-2xl border p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{heading}</h3>
        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${badgeClass}`}>
          {events.length}
        </span>
      </div>
      {events.length === 0 ? (
        <p className="mt-3 text-xs" style={{ color: 'var(--hf-muted)' }}>
          {emptyText}
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {events.map((ev) => (
            <li
              key={ev.id}
              className="hf-surface-muted flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => ev.plantId && onSelectPlant(ev.plantId)}
                  className={`truncate font-semibold text-left ${ev.plantId ? 'hover:underline' : ''}`}
                >
                  {ev.title}
                </button>
                <div className="truncate text-[11px]" style={{ color: 'var(--hf-muted)' }}>
                  {ev.subtitle} · {formatRelativeDays(ev.daysUntil)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleExecuteEvent(ev)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                  ev.kind === 'water'
                    ? 'hf-badge-water'
                    : ev.kind === 'fertilize'
                      ? 'hf-badge-soon border'
                      : 'text-white'
                }`}
                style={ev.kind === 'task' ? { backgroundColor: 'var(--hf-brand)' } : undefined}
              >
                {ev.kind === 'water' ? (
                  <>
                    <Droplets className="h-3 w-3" /> Water
                  </>
                ) : ev.kind === 'fertilize' ? (
                  <>
                    <Sparkles className="h-3 w-3" /> Feed
                  </>
                ) : (
                  <>
                    <Check className="h-3 w-3" /> Done
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div data-testid="care-calendar-view" className="space-y-6">
      {/* Three-column Overdue / Due Today / Upcoming queue */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {renderBucket(
          'care-bucket-overdue',
          'Overdue Care',
          'hf-badge-overdue',
          queue.overdue,
          'No overdue watering, feeding, or seasonal tasks.',
        )}
        {renderBucket(
          'care-bucket-today',
          'Due Today',
          'hf-badge-today',
          queue.dueToday,
          'Everything scheduled for today is complete.',
        )}
        {renderBucket(
          'care-bucket-upcoming',
          'Upcoming (Next 14 Days)',
          'hf-badge-soon',
          queue.upcoming.slice(0, 8),
          'No upcoming care items in the next two weeks.',
        )}
      </section>

      {/* Monthly Care Calendar + Custom Seasonal Tasks */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Calendar Grid */}
        <div
          data-testid="calendar-grid"
          className="hf-surface rounded-2xl border p-5 shadow-xs lg:col-span-7"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" style={{ color: 'var(--hf-brand)' }} />
              <h3 className="text-base font-semibold">
                {MONTH_NAMES[calMonth]} {calYear}
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="calendar-prev-month"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Previous month"
                className="rounded-lg border p-1.5 hover:bg-black/5 dark:hover:bg-white/5"
                style={{ borderColor: 'var(--hf-border)' }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalYear(initialYear);
                  setCalMonth(initialMonth);
                  setSelectedDay(todayIso);
                }}
                className="rounded-lg border px-2.5 py-1 text-xs font-medium"
                style={{ borderColor: 'var(--hf-border)' }}
              >
                Today
              </button>
              <button
                type="button"
                data-testid="calendar-next-month"
                onClick={() => handleShiftMonth(1)}
                aria-label="Next month"
                className="rounded-lg border p-1.5 hover:bg-black/5 dark:hover:bg-white/5"
                style={{ borderColor: 'var(--hf-border)' }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold" style={{ color: 'var(--hf-muted)' }}>
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {monthCells.map((cell) => {
              const dayEvents = calendarEventsByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDay;
              const hasWater = dayEvents.some((e) => e.kind === 'water');
              const hasFert = dayEvents.some((e) => e.kind === 'fertilize');
              const hasTask = dayEvents.some((e) => e.kind === 'task');

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDay(cell.iso)}
                  className={`flex min-h-[52px] flex-col items-center justify-between rounded-xl border p-1.5 text-xs transition-colors ${
                    isSelected ? 'ring-2 ring-emerald-600' : ''
                  } ${cell.inCurrentMonth ? '' : 'opacity-40'}`}
                  style={{
                    borderColor: isToday ? 'var(--hf-brand)' : 'var(--hf-border)',
                    backgroundColor: isSelected
                      ? 'var(--hf-brand-soft)'
                      : 'var(--hf-canvas)',
                  }}
                >
                  <span className={isToday ? 'font-bold' : 'font-medium'}>
                    {cell.dayOfMonth}
                  </span>
                  <div className="flex items-center gap-1">
                    {hasWater && <span className="h-1.5 w-1.5 rounded-full bg-sky-500" title="Watering" />}
                    {hasFert && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="Fertilizing" />}
                    {hasTask && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title="Care Task" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected date detail strip */}
          <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--hf-border)' }}>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Scheduled on {selectedDay}</span>
              <span style={{ color: 'var(--hf-muted)' }}>
                {selectedDayEvents.length} item{selectedDayEvents.length === 1 ? '' : 's'}
              </span>
            </div>
            {selectedDayEvents.length === 0 ? (
              <p className="mt-1.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
                Quiet day in the greenhouse — no scheduled watering or tasks.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {selectedDayEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="hf-surface-muted flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs"
                  >
                    <span>
                      <strong>{ev.title}</strong>{' '}
                      <span style={{ color: 'var(--hf-muted)' }}>· {ev.locationName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleExecuteEvent(ev)}
                      className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                      style={{ backgroundColor: 'var(--hf-brand)' }}
                    >
                      Complete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Custom & Seasonal Care Tasks */}
        <div className="hf-surface flex flex-col rounded-2xl border p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold">Seasonal &amp; Care Tasks</h3>
            <div className="flex rounded-lg border p-0.5 text-xs" style={{ borderColor: 'var(--hf-border)' }}>
              {(['todo', 'done', 'all'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTaskFilter(mode)}
                  className={`rounded-md px-2 py-0.5 font-medium capitalize ${
                    taskFilter === mode ? 'text-white' : ''
                  }`}
                  style={
                    taskFilter === mode
                      ? { backgroundColor: 'var(--hf-brand)' }
                      : { color: 'var(--hf-muted)' }
                  }
                >
                  {mode === 'todo' ? 'To-Do' : mode === 'done' ? 'Done' : 'All'}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateTask} className="mt-4 space-y-2.5">
            <input
              type="text"
              data-testid="task-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New task (e.g., Wipe Monstera leaves, Check frost)..."
              className="w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--hf-canvas)',
                borderColor: 'var(--hf-border)',
              }}
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Task plant"
                value={plantId}
                onChange={(e) => setPlantId(e.target.value)}
                className="rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              >
                <option value="">All / General</option>
                {state.plants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Task category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CareTaskCategory)}
                className="rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              >
                <option value="seasonal">Seasonal Care</option>
                <option value="inspection">Pest / Health Check</option>
                <option value="pruning">Pruning / Cleaning</option>
                <option value="repotting">Repotting</option>
                <option value="watering">Watering</option>
                <option value="fertilizing">Fertilizing</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="Task due date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="flex-1 rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
              <input
                type="number"
                min={1}
                max={365}
                value={recurringDays}
                onChange={(e) => setRecurringDays(e.target.value)}
                placeholder="Repeat (d)"
                className="w-24 rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
              <button
                type="submit"
                data-testid="task-add-btn"
                className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: 'var(--hf-brand)' }}
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          </form>

          <ul className="mt-4 flex-1 space-y-2 overflow-y-auto">
            {filteredTasks.length === 0 ? (
              <li className="py-6 text-center text-xs" style={{ color: 'var(--hf-muted)' }}>
                No tasks in this view.
              </li>
            ) : (
              filteredTasks.map((task) => {
                const plant = task.plantId
                  ? state.plants.find((p) => p.id === task.plantId)
                  : null;
                return (
                  <li
                    key={task.id}
                    data-testid={`task-item-${task.id}`}
                    className="hf-surface-muted flex items-start justify-between gap-2 rounded-xl border p-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        data-testid={`task-toggle-${task.id}`}
                        onClick={() => onToggleTask(task.id)}
                        aria-label={task.done ? 'Mark task to-do' : 'Mark task done'}
                        className="mt-0.5 shrink-0"
                        style={{ color: task.done ? 'var(--hf-brand)' : 'var(--hf-muted)' }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <div>
                        <div className={task.done ? 'line-through opacity-60 font-medium' : 'font-semibold'}>
                          {task.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--hf-muted)' }}>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" /> {task.dueDate}
                          </span>
                          {plant && <span>· {plant.name}</span>}
                          {task.recurringDays && (
                            <span className="inline-flex items-center gap-0.5">
                              <Repeat className="h-3 w-3" /> every {task.recurringDays}d
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label={`Delete task ${task.title}`}
                      className="rounded-md p-1 opacity-60 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
