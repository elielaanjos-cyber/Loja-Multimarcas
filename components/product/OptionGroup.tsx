"use client";

export function OptionGroup({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">
        {legend}: <span className="font-normal text-ink-muted">{value}</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <label key={opt} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={opt}
              checked={value === opt}
              onChange={() => onChange(opt)}
              className="peer sr-only"
            />
            <span className="block min-w-24 rounded-lg border-2 border-line bg-surface px-4 py-2.5 text-center text-sm font-semibold hover:border-brand/50 peer-checked:border-brand peer-checked:bg-accent-soft peer-checked:text-brand peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              {opt}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
