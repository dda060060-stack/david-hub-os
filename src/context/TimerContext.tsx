import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useHub } from './HubContext';
import { playChime } from '../utils/audio';

export type TimerPhase = 'focus' | 'break';

interface TimerContextValue {
  phase: TimerPhase;
  secondsLeft: number;
  totalSeconds: number;
  isRunning: boolean;
  subject: string;
  setSubject: (subject: string) => void;
  toggle: () => void;
  reset: () => void;
  switchPhase: (nextPhase: TimerPhase) => void;
  formatted: string;
  progress: number; // 0..100
  justFinished: TimerPhase | null;
  clearJustFinished: () => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export const TimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data, logFocusSession } = useHub();
  const { focusMinutes, breakMinutes, soundEnabled } = data.focusSettings;

  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(focusMinutes * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [subject, setSubject] = useState<string>('Automatisme & API');
  const [justFinished, setJustFinished] = useState<TimerPhase | null>(null);

  const prevFocusMin = useRef(focusMinutes);
  const prevBreakMin = useRef(breakMinutes);

  // Sync remaining time when settings change while paused
  useEffect(() => {
    if (!isRunning) {
      if (phase === 'focus' && prevFocusMin.current !== focusMinutes) {
        setSecondsLeft(focusMinutes * 60);
      } else if (phase === 'break' && prevBreakMin.current !== breakMinutes) {
        setSecondsLeft(breakMinutes * 60);
      }
    }
    prevFocusMin.current = focusMinutes;
    prevBreakMin.current = breakMinutes;
  }, [focusMinutes, breakMinutes, isRunning, phase]);

  // Countdown tick
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  // Handle completion
  useEffect(() => {
    if (isRunning && secondsLeft === 0) {
      setIsRunning(false);
      setJustFinished(phase);

      if (soundEnabled) {
        playChime(phase === 'focus' ? 'focus-done' : 'break-done');
      }

      if (phase === 'focus') {
        logFocusSession(focusMinutes, subject.trim() || undefined);
        setPhase('break');
        setSecondsLeft(breakMinutes * 60);
      } else {
        setPhase('focus');
        setSecondsLeft(focusMinutes * 60);
      }
    }
  }, [isRunning, secondsLeft, phase, soundEnabled, focusMinutes, breakMinutes, subject, logFocusSession]);

  // Reflect live countdown in browser tab title when running
  useEffect(() => {
    const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
    const secs = String(secondsLeft % 60).padStart(2, '0');
    if (isRunning) {
      document.title = `${mins}:${secs} • ${phase === 'focus' ? 'Focus' : 'Pause'} — David HUB OS`;
    } else {
      document.title = 'David HUB OS — Académique, NotebookLM, CGE & Focus';
    }
  }, [isRunning, secondsLeft, phase]);

  const toggle = useCallback(() => {
    setJustFinished(null);
    setIsRunning((prev) => !prev);
  }, []);

  const reset = useCallback(() => {
    setIsRunning(false);
    setJustFinished(null);
    setSecondsLeft((phase === 'focus' ? focusMinutes : breakMinutes) * 60);
  }, [phase, focusMinutes, breakMinutes]);

  const switchPhase = useCallback(
    (nextPhase: TimerPhase) => {
      setIsRunning(false);
      setJustFinished(null);
      setPhase(nextPhase);
      setSecondsLeft((nextPhase === 'focus' ? focusMinutes : breakMinutes) * 60);
    },
    [focusMinutes, breakMinutes]
  );

  const clearJustFinished = useCallback(() => setJustFinished(null), []);

  const totalSeconds = (phase === 'focus' ? focusMinutes : breakMinutes) * 60;
  const progress = totalSeconds > 0 ? Math.min(100, Math.max(0, ((totalSeconds - secondsLeft) / totalSeconds) * 100)) : 0;
  const formatted = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  const value = useMemo<TimerContextValue>(
    () => ({
      phase,
      secondsLeft,
      totalSeconds,
      isRunning,
      subject,
      setSubject,
      toggle,
      reset,
      switchPhase,
      formatted,
      progress,
      justFinished,
      clearJustFinished,
    }),
    [
      phase,
      secondsLeft,
      totalSeconds,
      isRunning,
      subject,
      toggle,
      reset,
      switchPhase,
      formatted,
      progress,
      justFinished,
      clearJustFinished,
    ]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
};

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimer must be used inside TimerProvider');
  return ctx;
}
