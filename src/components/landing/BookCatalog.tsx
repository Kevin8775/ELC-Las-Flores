"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

type PageImage = {
  src: string;
  alt: string;
  w: number;
  h: number;
};

/** Las 7 capturas del material: portada + 6 páginas de nivel. */
const PAGES: PageImage[] = [
  {
    src: "/GeneralSectionOfAmericanEnglishFile.webp",
    alt: "Sección general del material American English File",
    w: 1296,
    h: 688
  },
  {
    src: "/AmericanEnglishFileStarter-4thEdition.webp",
    alt: "American English File Starter, cuarta edición",
    w: 1297,
    h: 730
  },
  {
    src: "/AmericanEnglishFile1-4thEdition.webp",
    alt: "American English File 1, cuarta edición",
    w: 1294,
    h: 729
  },
  {
    src: "/AmericanEnglishFile2-4thEdition.webp",
    alt: "American English File 2, cuarta edición",
    w: 1754,
    h: 752
  },
  {
    src: "/AmericanEnglishFile3-4thEdition.webp",
    alt: "American English File 3, cuarta edición",
    w: 1746,
    h: 726
  },
  {
    src: "/AmericanEnglishFile4-3rdEdition.webp",
    alt: "American English File 4, tercera edición",
    w: 1299,
    h: 727
  },
  {
    src: "/AmericanEnglishFile5-3rdEdition.webp",
    alt: "American English File 5, tercera edición",
    w: 1293,
    h: 733
  }
];

/**
 * Hojas del libro (cara frontal / cara trasera = índices de PAGES).
 * La hoja 0 es la portada; la trasera de la última hoja queda vacía
 * porque no hay contraportada (el último giro está deshabilitado).
 * Al girar las hojas 1..3 se ven los pliegos: Starter|1, 2|3 y 4|5.
 */
const LEAVES: Array<{ front: number | null; back: number | null }> = [
  { front: 0, back: 1 },
  { front: 2, back: 3 },
  { front: 4, back: 5 },
  { front: 6, back: null }
];

const MAX_TURNED = LEAVES.length - 1;
const LAST_PAGE = PAGES.length - 1;
const TURN_MS = 800;

interface BookCatalogProps {
  /** Enfoca el libro al montarlo (al expandir la sección). */
  autoFocus?: boolean;
}

/** Zoom de una página a pantalla completa (Esc o clic para cerrar). */
function ZoomView({ page, onClose }: { page: PageImage; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  // Convención del Modal: foco al abrir, scroll bloqueado, Esc cierra
  // y el foco vuelve a quien lo abrió al cerrar.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // Diálogo con un solo foco: Tab se queda en el botón de cerrar.
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="book-zoom"
      role="dialog"
      aria-modal="true"
      aria-label={`Página ampliada: ${page.alt}`}
      onClick={onClose}
    >
      <div
        className="relative flex max-h-full max-w-full flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <Image
          src={page.src}
          alt={page.alt}
          width={page.w}
          height={page.h}
          quality={85}
          draggable={false}
          className="h-auto max-h-[80vh] w-auto max-w-[92vw] object-contain"
        />
        <p className="mt-3 max-w-[92vw] text-center text-sm text-white/80">{page.alt}</p>
      </div>
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Cerrar ampliación"
        className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center bg-white/10 text-white transition hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

export function BookCatalog({ autoFocus = false }: BookCatalogProps) {
  const regionRef = useRef<HTMLDivElement>(null);

  // Mismo patrón que CardSwap: móvil = una página a la vez (≤767px).
  const [compact, setCompact] = useState(false);
  const compactRef = useRef(false);

  // Escritorio: número de hojas giradas (0 = portada cerrada).
  const [turned, setTurned] = useState(0);
  // Móvil: índice de la página visible.
  const [single, setSingle] = useState(0);
  // Hoja en giro (z-index transitorio) y página ampliada.
  const [turning, setTurning] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);

  const interactedRef = useRef(false);
  const turnTimerRef = useRef(0);
  const turnTokenRef = useRef(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => {
      compactRef.current = mq.matches;
      setCompact(mq.matches);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (autoFocus) {
      requestAnimationFrame(() => regionRef.current?.focus());
    }
  }, [autoFocus]);

  useEffect(() => () => window.clearTimeout(turnTimerRef.current), []);

  const turn = (target: number): void => {
    interactedRef.current = true;
    const clamped = Math.max(0, Math.min(MAX_TURNED, target));
    if (clamped === turned) return;
    // La hoja que gira es la que estaba en el borde del cambio.
    const leafIndex = clamped > turned ? turned : clamped;
    setTurned(clamped);
    setTurning(leafIndex);
    window.clearTimeout(turnTimerRef.current);
    const token = ++turnTokenRef.current;
    turnTimerRef.current = window.setTimeout(() => {
      if (turnTokenRef.current === token) setTurning(null);
    }, TURN_MS);
  };

  // El catálogo "se abre solo" un momento después de expandir la sección,
  // salvo que el usuario ya haya interactuado con el libro.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!interactedRef.current && !compactRef.current) turn(1);
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goNext = (): void => {
    if (compact) {
      interactedRef.current = true;
      setSingle(i => Math.min(LAST_PAGE, i + 1));
    } else {
      turn(turned + 1);
    }
  };

  const goPrev = (): void => {
    if (compact) {
      interactedRef.current = true;
      setSingle(i => Math.max(0, i - 1));
    } else {
      turn(turned - 1);
    }
  };

  const openZoom = (index: number): void => {
    // Tras un swipe no queremos que el clic fantasma abra el zoom.
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    interactedRef.current = true;
    setZoom(index);
  };

  const closeZoom = useCallback(() => setZoom(null), []);

  const onPointerDown = (e: ReactPointerEvent): void => {
    swipedRef.current = false;
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e: ReactPointerEvent): void => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || zoom !== null) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swipedRef.current = true;
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const onKeyDown = (e: ReactKeyboardEvent): void => {
    if (zoom !== null) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      goNext();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      goPrev();
    }
  };

  const prevDisabled = compact ? single === 0 : turned === 0;
  const nextDisabled = compact ? single === LAST_PAGE : turned === MAX_TURNED;
  const nextLabel = !compact && turned === 0 ? "Abrir el libro" : "Página siguiente";

  const status = compact
    ? `Página ${single + 1} de ${PAGES.length}`
    : turned === 0
      ? "Portada cerrada"
      : `Pliego ${turned} de ${MAX_TURNED}`;

  const hint = compact
    ? "Desliza o usa las flechas para pasar las páginas. Toca una para ampliarla."
    : turned === 0
      ? "Pulsa la flecha para abrir el catálogo. Toca la portada para ampliarla."
      : "Desliza, usa las flechas o las teclas ← → para hojear. Toca una página para ampliarla.";

  return (
    <div
      ref={regionRef}
      role="region"
      aria-label="Catálogo de material didáctico"
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="book-root"
    >
      <div className="book-row flex items-center justify-center gap-2 sm:gap-4">
        <button
          type="button"
          className="book-nav"
          onClick={goPrev}
          disabled={prevDisabled}
          aria-label="Página anterior"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div
          className={`book-stage${compact ? " book-stage--single" : ""}${turned === 0 && !compact ? " is-closed" : ""}`}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDragStart={(e) => e.preventDefault()}
        >
          {compact ? (
            <button
              key={single}
              type="button"
              className="book-face book-single-page"
              onClick={() => openZoom(single)}
              aria-label={`Ampliar: ${PAGES[single].alt}`}
            >
              <Image
                src={PAGES[single].src}
                alt={PAGES[single].alt}
                fill
                draggable={false}
                sizes="92vw"
                className="object-contain"
              />
            </button>
          ) : (
            <>
              <span className="book-shadow" aria-hidden="true" />
              <div className="book-spread">
                {LEAVES.map((leaf, i) => {
                  const isTurned = i < turned;
                  // Z-index en reposo + boost transitorio durante el giro.
                  const z = turning === i ? 50 : isTurned ? i + 1 : LEAVES.length - i;
                  // Solo la cara en uso es tabulable/visible para lectores.
                  const frontVisible = !isTurned && i === turned;
                  const backVisible = isTurned && i === turned - 1;
                  return (
                    <div
                      key={i}
                      className={`book-leaf${isTurned ? " is-turned" : ""}${turning === i ? " is-turning" : ""}`}
                      style={{ zIndex: z }}
                    >
                      {leaf.front !== null && (
                        <button
                          type="button"
                          className="book-face book-face--front"
                          onClick={() => openZoom(leaf.front as number)}
                          tabIndex={frontVisible ? 0 : -1}
                          aria-hidden={frontVisible ? undefined : true}
                          aria-label={`Ampliar: ${PAGES[leaf.front].alt}`}
                        >
                          <Image
                            src={PAGES[leaf.front].src}
                            alt={PAGES[leaf.front].alt}
                            fill
                            draggable={false}
                            sizes="(max-width: 767px) 92vw, 50vw"
                            className="object-contain"
                          />
                        </button>
                      )}
                      {leaf.back !== null && (
                        <button
                          type="button"
                          className="book-face book-face--back"
                          onClick={() => openZoom(leaf.back as number)}
                          tabIndex={backVisible ? 0 : -1}
                          aria-hidden={backVisible ? undefined : true}
                          aria-label={`Ampliar: ${PAGES[leaf.back].alt}`}
                        >
                          <Image
                            src={PAGES[leaf.back].src}
                            alt={PAGES[leaf.back].alt}
                            fill
                            draggable={false}
                            sizes="(max-width: 767px) 92vw, 50vw"
                            className="object-contain"
                          />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <span className="book-gutter" aria-hidden="true" />
            </>
          )}
        </div>

        <button
          type="button"
          className="book-nav"
          onClick={goNext}
          disabled={nextDisabled}
          aria-label={nextLabel}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <p className="mt-4 text-center text-sm text-ink-subtle">{hint}</p>
      <span className="sr-only" role="status">
        {status}
      </span>

      {zoom !== null && <ZoomView page={PAGES[zoom]} onClose={closeZoom} />}
    </div>
  );
}
