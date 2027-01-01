"use client";

import { ReactNode, useState } from "react";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";
import { Button } from "./Button";

interface Step {
  label: string;
}

interface StepWizardProps {
  currentStep: number;
  steps: Step[];
  onPrev: () => void;
  onNext: () => void;
  onFinalSubmit?: () => void;
  isFirst: boolean;
  isLast: boolean;
  submitting?: boolean;
  submitLabel?: string;
  title?: string;
  onClose?: () => void;
  // Valida el paso actual antes de avanzar: devuelve el mensaje de error
  // (o null si el paso es válido). Sin esto el asistente avanzaba con
  // campos vacíos o montos inválidos.
  validateStep?: (step: number) => string | null;
  children: ReactNode;
}

export function StepWizard({
  currentStep,
  steps,
  onPrev,
  onNext,
  onFinalSubmit,
  isFirst,
  isLast,
  submitting = false,
  submitLabel,
  title,
  onClose,
  validateStep,
  children,
}: StepWizardProps) {
  const progress = ((currentStep + 1) / steps.length) * 100;
  const [stepError, setStepError] = useState<string | null>(null);

  function handleNext() {
    const error = validateStep?.(currentStep) ?? null;
    if (error) {
      setStepError(error);
      return;
    }
    setStepError(null);
    onNext();
  }

  function handlePrev() {
    setStepError(null);
    onPrev();
  }

  function handleFinalSubmit() {
    const error = validateStep?.(currentStep) ?? null;
    if (error) {
      setStepError(error);
      return;
    }
    setStepError(null);
    onFinalSubmit?.();
  }

  return (
    <div className="elc-card p-6">
      {title && <h2 className="mb-4 text-lg font-bold text-[#1E3A5F]">{title}</h2>}

      {/* Progress bar */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          {steps.map((step, i) => (
            <div key={i} className="flex items-center gap-2">
              <div
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-colors",
                  i < currentStep
                    ? "bg-green-500 text-white"
                    : i === currentStep
                    ? "bg-[#1E3A5F] text-white"
                    : "bg-surface-strong text-ink-subtle"
                )}
              >
                {i < currentStep ? <Check className="h-4 w-4" /> : i + 1}
              </div>
              <span
                className={cn(
                  "hidden text-xs font-medium sm:block",
                  i <= currentStep ? "text-[#1E3A5F]" : "text-ink-faint"
                )}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-[#1E3A5F] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Step content */}
      <div className="min-h-[200px] animate-[fade-in_0.2s_ease-out]">
        {children}
      </div>

      {/* Navigation */}
      {stepError && (
        <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm font-medium text-red-700">
          {stepError}
        </p>
      )}
      <div className="mt-6 flex justify-between gap-2">
        <div>
          {!isFirst && (
            <Button type="button" variant="secondary" onClick={handlePrev}>
              ← Anterior
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          {onClose && (
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
          )}
          {isLast ? (
            <Button type="button" loading={submitting} variant="accent" onClick={handleFinalSubmit}>
              {submitLabel ?? "Guardar"}
            </Button>
          ) : (
            <Button type="button" onClick={handleNext}>
              Siguiente →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
