import { useState, useEffect, useCallback } from 'react';

export type ActiveTaskLocation = 'advocate' | 'land' | 'templates';

export interface ProcessingState {
  isProcessing: boolean;
  activeTask: string | null;
  activeLocation: ActiveTaskLocation | null;
}

type Listener = (state: ProcessingState) => void;

let currentState: ProcessingState = {
  isProcessing: false,
  activeTask: null,
  activeLocation: null,
};

const listeners = new Set<Listener>();

function setState(next: Partial<ProcessingState>) {
  currentState = { ...currentState, ...next };
  listeners.forEach((fn) => fn(currentState));
}

export function startProcessing(taskName: string, location: ActiveTaskLocation) {
  setState({ isProcessing: true, activeTask: taskName, activeLocation: location });
}

export function stopProcessing() {
  setState({ isProcessing: false, activeTask: null, activeLocation: null });
}

export function getProcessingState(): ProcessingState {
  return currentState;
}

export function useProcessingLock() {
  const [state, setLocalState] = useState<ProcessingState>(currentState);

  useEffect(() => {
    const listener: Listener = (s) => setLocalState(s);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);

  const tryStart = useCallback(
    (taskName: string, location: ActiveTaskLocation): boolean => {
      if (currentState.isProcessing) return false;
      startProcessing(taskName, location);
      return true;
    },
    []
  );

  const stop = useCallback(() => stopProcessing(), []);

  return { state, tryStart, stop };
}
