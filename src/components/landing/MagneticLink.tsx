"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

type Props = {
  href: string;
  target?: string;
  rel?: string;
  className?: string;
  children: ReactNode;
};

/** Desplazamiento máximo del efecto magnético, en píxeles. */
const MAX_PULL = 6;

/**
 * Enlace que sigue al cursor unos píxeles cuando el puntero se acerca.
 * Solo con ratón y si el usuario no pidió reducir el movimiento.
 */
export function MagneticLink({ href, target, rel, className, children }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);

  const onPointerMove = (e: PointerEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);

    el.style.transform = `translate(${(dx * MAX_PULL).toFixed(2)}px, ${(dy * MAX_PULL).toFixed(2)}px)`;
  };

  const onPointerLeave = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <a
      ref={ref}
      href={href}
      target={target}
      rel={rel}
      className={`elc-magnetic ${className ?? ""}`}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </a>
  );
}
