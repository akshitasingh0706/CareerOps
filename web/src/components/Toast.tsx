"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

type Piece = { id: number; left: number; dx: number; rot: number; dur: number; color: string; delay: number };
type Ctx = { toast: (msg: string) => void; celebrate: (msg?: string) => void };

const ToastContext = createContext<Ctx>({ toast: () => {}, celebrate: () => {} });
export const useToast = () => useContext(ToastContext);

const COLORS = ["#5fd6cb", "#8b7bf0", "#ff9ecb", "#f6d58e", "#7fd8d0"];

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);

  const celebrate = useCallback(
    (m?: string) => {
      // Randomness is created in an event handler, never during render.
      setPieces(
        Array.from({ length: 36 }, (_, i) => ({
          id: Date.now() + i,
          left: Math.random() * 100,
          dx: (Math.random() - 0.5) * 220,
          rot: Math.random() * 720,
          dur: 1.8 + Math.random() * 1.4,
          delay: Math.random() * 0.4,
          color: COLORS[i % COLORS.length],
        })),
      );
      setTimeout(() => setPieces([]), 3600);
      if (m) toast(m);
    },
    [toast],
  );

  return (
    <ToastContext.Provider value={{ toast, celebrate }}>
      {children}
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={
            {
              left: `${p.left}vw`,
              backgroundColor: p.color,
              animationDelay: `${p.delay}s`,
              "--dx": `${p.dx}px`,
              "--rot": `${p.rot}deg`,
              "--dur": `${p.dur}s`,
            } as React.CSSProperties
          }
        />
      ))}
      {msg && (
        <div
          role="status"
          className="toast fixed bottom-6 left-1/2 z-50 max-w-[90vw] rounded-full bg-zinc-900 px-5 py-2.5 text-center text-sm font-semibold text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
        >
          {msg}
        </div>
      )}
    </ToastContext.Provider>
  );
}
