"use client";
import { useFormStatus } from "react-dom";
import { buttonClasses } from "@/components/ui/Button";

/** Campos de formulário do painel (mesmo visual dos campos da loja, com mais opções). */
const inputCls = (error?: string) => `w-full rounded-md border bg-surface px-3 py-2 text-sm ${error ? "border-sale" : "border-line"} focus:border-brand`;

interface Common {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
}

function Wrapper({ label, name, error, hint, required = true, className = "", children }: Common & { children: React.ReactNode }) {
  const id = `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
        {!required && <span className="font-normal text-ink-muted"> (opcional)</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="mt-1 text-sm text-sale">{error}</p>}
    </div>
  );
}

const describedBy = (name: string, error?: string, hint?: string) =>
  [error ? `f-${name}-err` : null, hint ? `f-${name}-hint` : null].filter(Boolean).join(" ") || undefined;

export function AdminField(
  props: Common & { type?: string; defaultValue?: string; inputMode?: "text" | "decimal" | "numeric" | "url"; maxLength?: number; placeholder?: string; min?: number; step?: string },
) {
  const { type = "text", defaultValue, inputMode, maxLength, placeholder, min, step, ...c } = props;
  return (
    <Wrapper {...c}>
      <input
        id={`f-${c.name}`} name={c.name} type={type} defaultValue={defaultValue} required={c.required ?? true} inputMode={inputMode}
        maxLength={maxLength} placeholder={placeholder} min={min} step={step} aria-invalid={c.error ? true : undefined}
        aria-describedby={describedBy(c.name, c.error, c.hint)} className={inputCls(c.error)}
      />
    </Wrapper>
  );
}

export function AdminTextArea(props: Common & { defaultValue?: string; rows?: number; maxLength?: number; placeholder?: string; value?: string; onChange?: (value: string) => void }) {
  const { defaultValue, rows = 4, maxLength, placeholder, value, onChange, ...c } = props;
  return (
    <Wrapper {...c}>
      <textarea
        id={`f-${c.name}`} name={c.name} rows={rows} maxLength={maxLength} placeholder={placeholder} required={c.required ?? true}
        {...(value !== undefined ? { value, onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => onChange?.(e.target.value) } : { defaultValue })}
        aria-invalid={c.error ? true : undefined} aria-describedby={describedBy(c.name, c.error, c.hint)} className={inputCls(c.error)}
      />
    </Wrapper>
  );
}

export function AdminSelect(props: Common & { defaultValue?: string; options: { value: string; label: string }[]; placeholder?: string }) {
  const { defaultValue, options, placeholder, ...c } = props;
  return (
    <Wrapper {...c}>
      <select
        id={`f-${c.name}`} name={c.name} defaultValue={defaultValue ?? ""} required={c.required ?? true} aria-invalid={c.error ? true : undefined}
        aria-describedby={describedBy(c.name, c.error, c.hint)} className={inputCls(c.error)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrapper>
  );
}

export function AdminCheck({ label, name, defaultChecked, hint, error, className = "" }: { label: string; name: string; defaultChecked?: boolean; hint?: string; error?: string; className?: string }) {
  return (
    <div className={className}>
      <label className="flex items-start gap-2 text-sm font-semibold">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} aria-describedby={describedBy(name, error, hint)} className="mt-0.5 h-4 w-4 rounded border-line accent-black" />
        <span>{label}{hint && <span className="mt-0.5 block text-xs font-normal text-ink-muted" id={`f-${name}-hint`}>{hint}</span>}</span>
      </label>
      {error && <p id={`f-${name}-err`} role="alert" className="mt-1 text-sm text-sale">{error}</p>}
    </div>
  );
}

export function AdminSubmit({ children, pendingLabel = "Salvando…", variant = "primary", className = "" }: { children: React.ReactNode; pendingLabel?: string; variant?: "primary" | "outline"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClasses(variant, className)}>
      {pending ? pendingLabel : children}
    </button>
  );
}
