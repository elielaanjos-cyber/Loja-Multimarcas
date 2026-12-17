export function Field({
  label, name, type = "text", defaultValue, error, autoComplete, required = true, hint, inputMode, maxLength,
}: {
  label: string; name: string; type?: string; defaultValue?: string; error?: string; autoComplete?: string;
  required?: boolean; hint?: string; inputMode?: "text" | "tel" | "email" | "numeric"; maxLength?: number;
}) {
  const id = `f-${name}`;
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
        {!required && <span className="font-normal text-ink-muted"> (opcional)</span>}
      </label>
      <input
        id={id} name={name} type={type} defaultValue={defaultValue} required={required} autoComplete={autoComplete}
        inputMode={inputMode} maxLength={maxLength} aria-invalid={error ? true : undefined} aria-describedby={describedBy}
        className={`w-full rounded-md border px-3 py-2.5 text-sm ${error ? "border-sale" : "border-line"} focus:border-brand`}
      />
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-ink-muted">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-sm text-sale">{error}</p>}
    </div>
  );
}
