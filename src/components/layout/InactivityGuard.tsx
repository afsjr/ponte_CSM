'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LucideClock, LucideLogOut } from 'lucide-react';
import {
  INACTIVITY_KEEPALIVE_INTERVAL_MS,
  INACTIVITY_LOGOUT_EVENT_KEY,
  INACTIVITY_STORAGE_KEY,
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_MS,
  getRemainingInactivityMs,
  parseActivityTimestamp,
} from '@/lib/auth/inactivity';
import { flushAllPendingDrafts, hasAnyPendingDrafts } from '@/lib/offline/flush-registry';

const ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'scroll',
  'touchstart',
  'click',
  'pointerdown',
] as const;

const ACTIVITY_THROTTLE_MS = 5_000;

export function InactivityGuard() {
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastStoredRef = useRef<number>(0);
  const lastKeepaliveRef = useRef<number>(Date.now());
  const hasPendingActivityRef = useRef<boolean>(false);
  const keepaliveInFlightRef = useRef<boolean>(false);
  const loggingOutRef = useRef<boolean>(false);

  const performLogout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    try {
      await flushAllPendingDrafts(2000);
    } catch {
      // Nunca impede o logout; rascunhos locais permanecem salvos no IndexedDB
    }
    try {
      window.localStorage.setItem(INACTIVITY_LOGOUT_EVENT_KEY, String(Date.now()));
    } catch {
      // Ignora erro de localStorage
    }
    try {
      await fetch('/api/auth/logout-inactivity', {
        method: 'POST',
        credentials: 'same-origin',
      });
    } catch {
      // Mesmo em erro de rede, redireciona para login
    } finally {
      window.location.assign('/login?motivo=inatividade');
    }
  }, []);

  const sendKeepalive = useCallback(async () => {
    if (keepaliveInFlightRef.current || loggingOutRef.current) return;
    keepaliveInFlightRef.current = true;
    hasPendingActivityRef.current = false;
    lastKeepaliveRef.current = Date.now();
    try {
      const res = await fetch('/api/auth/keepalive', {
        method: 'POST',
        credentials: 'same-origin',
      });
      if (res.status === 401) {
        void performLogout();
      }
    } catch {
      // Erro transitório de rede: tenta na próxima janela com atividade
      hasPendingActivityRef.current = true;
    } finally {
      keepaliveInFlightRef.current = false;
    }
  }, [performLogout]);

  const registerActivity = useCallback(
    (force = false) => {
      if (loggingOutRef.current) return;
      const now = Date.now();
      if (!force && now - lastStoredRef.current < ACTIVITY_THROTTLE_MS) {
        return;
      }
      lastActivityRef.current = now;
      lastStoredRef.current = now;
      hasPendingActivityRef.current = true;
      setRemainingSeconds(null);

      try {
        window.localStorage.setItem(INACTIVITY_STORAGE_KEY, String(now));
      } catch {
        // Ignora erro de localStorage
      }

      if (force || now - lastKeepaliveRef.current >= INACTIVITY_KEEPALIVE_INTERVAL_MS) {
        void sendKeepalive();
      }
    },
    [sendKeepalive]
  );

  useEffect(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    lastStoredRef.current = now;
    lastKeepaliveRef.current = now;
    try {
      window.localStorage.setItem(INACTIVITY_STORAGE_KEY, String(now));
    } catch {
      // Ignora erro de localStorage
    }

    const onUserEvent = () => registerActivity(false);
    ACTIVITY_EVENTS.forEach((eventName) => {
      window.addEventListener(eventName, onUserEvent, { passive: true });
    });

    const onStorage = (event: StorageEvent) => {
      if (event.key === INACTIVITY_LOGOUT_EVENT_KEY && event.newValue) {
        if (!loggingOutRef.current) {
          loggingOutRef.current = true;
          window.location.assign('/login?motivo=inatividade');
        }
        return;
      }

      if (event.key === INACTIVITY_STORAGE_KEY) {
        const ts = parseActivityTimestamp(event.newValue);
        if (ts !== null && ts > lastActivityRef.current) {
          lastActivityRef.current = ts;
          if (getRemainingInactivityMs(ts, Date.now(), INACTIVITY_TIMEOUT_MS) > INACTIVITY_WARNING_MS) {
            setRemainingSeconds(null);
          }
        }
      }
    };
    window.addEventListener('storage', onStorage);

    const checkInactivity = () => {
      if (loggingOutRef.current) return;
      const currentNow = Date.now();

      try {
        const storedTs = parseActivityTimestamp(window.localStorage.getItem(INACTIVITY_STORAGE_KEY));
        if (storedTs !== null && storedTs > lastActivityRef.current) {
          lastActivityRef.current = storedTs;
        }
      } catch {
        // Ignora erro de localStorage
      }

      const remaining = getRemainingInactivityMs(
        lastActivityRef.current,
        currentNow,
        INACTIVITY_TIMEOUT_MS
      );

      if (remaining <= 0) {
        void performLogout();
        return;
      }

      if (
        hasPendingActivityRef.current &&
        currentNow - lastKeepaliveRef.current >= INACTIVITY_KEEPALIVE_INTERVAL_MS
      ) {
        void sendKeepalive();
      }

      if (remaining <= INACTIVITY_WARNING_MS) {
        setRemainingSeconds(Math.ceil(remaining / 1000));
      } else {
        setRemainingSeconds(null);
      }
    };

    const intervalId = window.setInterval(checkInactivity, 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('storage', onStorage);
      ACTIVITY_EVENTS.forEach((eventName) => {
        window.removeEventListener(eventName, onUserEvent);
      });
    };
  }, [performLogout, registerActivity, sendKeepalive]);

  if (remainingSeconds === null) {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="inatividade-titulo"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 shadow-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 shrink-0">
            <LucideClock size={22} />
          </div>
          <div className="space-y-1">
            <h2
              id="inatividade-titulo"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Sessão prestes a expirar
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Por segurança, você será desconectado em{' '}
              <strong className="text-amber-700 dark:text-amber-400 tabular-nums">
                {remainingSeconds}s
              </strong>{' '}
              por inatividade.
            </p>
            {hasAnyPendingDrafts() && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                Suas alterações pendentes estão protegidas neste dispositivo e tentaremos sincronizá-las ao sair.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => void performLogout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <LucideLogOut size={15} />
            Sair agora
          </button>
          <button
            type="button"
            onClick={() => registerActivity(true)}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--color-csm-red)] text-white hover:opacity-90 transition-opacity"
          >
            Continuar conectado
          </button>
        </div>
      </div>
    </div>
  );
}
