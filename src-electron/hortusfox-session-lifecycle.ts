export interface HortusFoxSessionLifecycleOptions {
  readonly onClearCredentials?: () => Promise<void> | void;
  readonly onRelockSafety?: () => void;
  readonly resetRenderer: () => void;
}

export interface HortusFoxSessionLifecycleController {
  readonly onSessionInvalidated: () => void;
}

export function createHortusFoxSessionLifecycleHandlers(
  options: HortusFoxSessionLifecycleOptions,
): HortusFoxSessionLifecycleController {
  return {
    onSessionInvalidated(): void {
      options.onRelockSafety?.();
      void Promise.resolve(options.onClearCredentials?.()).finally(() => {
        options.resetRenderer();
      });
    },
  };
}
