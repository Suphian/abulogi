"use client";

/** An ordered set of shortcuts. Being on a later step says nothing about the validity of earlier steps. */
export function FormSteps<T extends string>({ label, steps, current, onChange }: {
  label: string;
  steps: readonly { id: T; label: string }[];
  current: T;
  onChange(step: T): void;
}) {
  return (
    <ol role="list" aria-label={label} className="ui-form-steps">
      {steps.map(({ id, label }, i) => (
        <li key={id}>
          <button type="button" aria-current={current === id ? "step" : undefined} onClick={() => onChange(id)}>
            <span aria-hidden="true">{i + 1}</span>{label}
          </button>
        </li>
      ))}
    </ol>
  );
}
