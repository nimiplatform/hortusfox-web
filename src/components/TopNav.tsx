import {
  CalendarDays,
  Leaf,
  MapPin,
  Monitor,
  Moon,
  Plus,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { HortusSettings } from '../hortus/types';

export type HortusTab = 'plants' | 'calendar' | 'locations';

export interface TopNavProps {
  readonly activeTab: HortusTab;
  readonly onChangeTab: (tab: HortusTab) => void;
  readonly dueCareCount: number;
  readonly activePropagationsCount: number;
  readonly theme: HortusSettings['theme'];
  readonly onCycleTheme: () => void;
  readonly onOpenAddPlant: () => void;
  readonly onOpenBotanist: () => void;
}

export function TopNav({
  activeTab,
  onChangeTab,
  dueCareCount,
  activePropagationsCount,
  theme,
  onCycleTheme,
  onOpenAddPlant,
  onOpenBotanist,
}: TopNavProps) {
  const themeLabel =
    theme === 'auto' ? 'Auto theme' : theme === 'dark' ? 'Dark theme' : 'Light theme';

  return (
    <header
      data-testid="hortus-nav"
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--hf-surface) 92%, transparent)',
        borderColor: 'var(--hf-border)',
      }}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onChangeTab('plants')}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ backgroundColor: 'var(--hf-brand)' }}
          >
            <Leaf className="h-5 w-5" />
          </span>
          <div>
            <div className="text-base font-semibold leading-tight tracking-tight">
              HortusFox
            </div>
            <div
              className="text-[11px] leading-tight"
              style={{ color: 'var(--hf-muted)' }}
            >
              Houseplant &amp; Garden Care
            </div>
          </div>
        </button>

        {/* Primary navigation tabs */}
        <nav aria-label="Primary" className="flex items-center gap-1">
          <button
            type="button"
            data-testid="nav-tab-plants"
            onClick={() => onChangeTab('plants')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'plants'
                ? 'text-white shadow-sm'
                : 'hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            style={
              activeTab === 'plants'
                ? { backgroundColor: 'var(--hf-brand)' }
                : { color: 'var(--hf-text)' }
            }
          >
            <Leaf className="h-4 w-4" />
            <span>My Plants</span>
          </button>

          <button
            type="button"
            data-testid="nav-tab-calendar"
            onClick={() => onChangeTab('calendar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'calendar'
                ? 'text-white shadow-sm'
                : 'hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            style={
              activeTab === 'calendar'
                ? { backgroundColor: 'var(--hf-brand)' }
                : { color: 'var(--hf-text)' }
            }
          >
            <CalendarDays className="h-4 w-4" />
            <span>Care Calendar</span>
            {dueCareCount > 0 && (
              <span
                className="ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none"
                style={
                  activeTab === 'calendar'
                    ? { backgroundColor: 'rgba(255,255,255,0.22)', color: '#ffffff' }
                    : { backgroundColor: 'var(--hf-today-bg)', color: 'var(--hf-today-text)' }
                }
              >
                {dueCareCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="nav-tab-locations"
            onClick={() => onChangeTab('locations')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'locations'
                ? 'text-white shadow-sm'
                : 'hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            style={
              activeTab === 'locations'
                ? { backgroundColor: 'var(--hf-brand)' }
                : { color: 'var(--hf-text)' }
            }
          >
            <MapPin className="h-4 w-4" />
            <span>Locations &amp; Propagation</span>
            {activePropagationsCount > 0 && (
              <span
                className="ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none"
                style={
                  activeTab === 'locations'
                    ? { backgroundColor: 'rgba(255,255,255,0.22)', color: '#ffffff' }
                    : { backgroundColor: 'var(--hf-brand-soft)', color: 'var(--hf-brand)' }
                }
              >
                {activePropagationsCount}
              </span>
            )}
          </button>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="btn-open-botanist"
            onClick={onOpenBotanist}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--hf-brand-soft)',
              borderColor: 'var(--hf-border)',
              color: 'var(--hf-brand)',
            }}
          >
            <Sparkles className="h-4 w-4" />
            <span>AI Botanist</span>
          </button>

          <button
            type="button"
            data-testid="btn-add-plant"
            onClick={onOpenAddPlant}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-95"
            style={{ backgroundColor: 'var(--hf-brand)' }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Plant</span>
          </button>

          <button
            type="button"
            data-testid="btn-theme-toggle"
            onClick={onCycleTheme}
            title={themeLabel}
            aria-label={themeLabel}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors hover:bg-black/5 dark:hover:bg-white/5"
            style={{ borderColor: 'var(--hf-border)', color: 'var(--hf-muted)' }}
          >
            {theme === 'light' ? (
              <Sun className="h-4 w-4" />
            ) : theme === 'dark' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
