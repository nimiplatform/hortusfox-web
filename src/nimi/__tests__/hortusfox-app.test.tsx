import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { createStarterHortusState } from '../../hortus/starterData';
import { HORTUS_STORAGE_KEY } from '../../hortus/storage';
import { registerActiveNimiOperation } from '../runtime';

const TODAY = '2026-05-15';

describe('HortusFox App UI, quick-care workflows, and transient disconnect safety', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    document.querySelectorAll('nimi-shell').forEach((el) => el.remove());
  });

  it('opens cleanly in guest-preview with zero intrusive Nimi chrome and mounts <nimi-model-pill> only in the AI Botanist drawer', () => {
    const { container } = render(
      <App initialState={createStarterHortusState(TODAY)} todayIso={TODAY} />,
    );

    expect(screen.getByTestId('plants-grid-view')).toBeInTheDocument();
    expect(screen.getByTestId('plant-card-plant-monstera')).toBeInTheDocument();
    expect(screen.getByTestId('plant-card-plant-calathea')).toBeInTheDocument();

    // Zero <nimi-model-pill> mounted before opening the on-demand AI Botanist drawer
    expect(container.querySelector('nimi-model-pill')).toBeNull();

    // Open AI Botanist drawer on demand -> <nimi-model-pill slot-id="botanist" /> mounts inside drawer
    fireEvent.click(screen.getByTestId('btn-open-botanist'));
    const drawer = screen.getByTestId('ai-botanist-drawer');
    const pill = drawer.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('botanist');

    // Closing drawer removes it again
    fireEvent.click(screen.getByTestId('botanist-close-btn'));
    expect(screen.queryByTestId('ai-botanist-drawer')).toBeNull();
  });

  it('advances next-due watering date on 1-click Water and updates growth logs in Plant Detail', () => {
    render(<App initialState={createStarterHortusState(TODAY)} todayIso={TODAY} />);

    const monsteraCard = screen.getByTestId('plant-card-plant-monstera');
    expect(within(monsteraCard).getByText(/Water: Due today/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('plant-water-btn-plant-monstera'));
    expect(within(monsteraCard).getByText(/Water: In 7d/i)).toBeInTheDocument();

    // Open Plant Detail and add a growth note
    fireEvent.click(screen.getByTestId('plant-open-detail-plant-monstera'));
    const detail = screen.getByTestId('plant-detail-panel');
    expect(within(detail).getByText('Monstera deliciosa')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('growth-log-note-input'), {
      target: { value: 'Aerial root anchored onto damp moss pole.' },
    });
    fireEvent.change(screen.getByTestId('growth-log-height-input'), {
      target: { value: '96' },
    });
    fireEvent.click(screen.getByTestId('growth-log-submit-btn'));

    expect(
      within(screen.getByTestId('care-history-timeline')).getByText(
        'Aerial root anchored onto damp moss pole.',
      ),
    ).toBeInTheDocument();
  });

  it('never clears local plants or logs on transient nimi:scope-change({ scope: null, retained: true }) while cancelling active streams', () => {
    const shellEl = document.createElement('nimi-shell');
    document.body.appendChild(shellEl);

    render(<App initialState={createStarterHortusState(TODAY)} todayIso={TODAY} />);

    // Add a custom plant locally
    fireEvent.click(screen.getByTestId('btn-add-plant'));
    fireEvent.change(screen.getByTestId('plant-name-input'), {
      target: { value: 'String of Hearts' },
    });
    fireEvent.change(screen.getByTestId('plant-scientific-input'), {
      target: { value: 'Ceropegia woodii' },
    });
    fireEvent.click(screen.getByTestId('plant-save-btn'));

    expect(screen.getByText('String of Hearts')).toBeInTheDocument();

    // Register a mock active AI operation to verify it is cancelled on disconnect
    const cancelSpy = vi.fn();
    registerActiveNimiOperation(cancelSpy);

    // Emit transient disconnect event on <nimi-shell>
    shellEl.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    // Custom plant & starter plants remain 100% intact in UI and localStorage!
    expect(screen.getByText('String of Hearts')).toBeInTheDocument();
    expect(screen.getByText('Monstera Deliciosa')).toBeInTheDocument();
    const persisted = window.localStorage.getItem(HORTUS_STORAGE_KEY);
    expect(persisted).toContain('String of Hearts');
  });

  it('navigates Care Calendar and Locations & Propagation smoothly and promotes a cutting to My Plants', () => {
    render(<App initialState={createStarterHortusState(TODAY)} todayIso={TODAY} />);

    fireEvent.click(screen.getByTestId('nav-tab-calendar'));
    expect(screen.getByTestId('care-calendar-view')).toBeInTheDocument();
    expect(screen.getByTestId('care-bucket-overdue')).toBeInTheDocument();
    expect(screen.getByTestId('care-bucket-today')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('nav-tab-locations'));
    expect(screen.getByTestId('locations-view')).toBeInTheDocument();
    expect(screen.getByTestId('propagation-card-prop-monstera-1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('propagation-pot-prop-monstera-1'));
    expect(
      within(screen.getByTestId('propagation-card-prop-monstera-1')).getByText(
        /Added to My Plants/i,
      ),
    ).toBeInTheDocument();

    // Jump back to My Plants and verify new potted plant exists
    fireEvent.click(screen.getByTestId('nav-tab-plants'));
    expect(screen.getByText('Monstera Mid-Cut Node')).toBeInTheDocument();
  });
});
