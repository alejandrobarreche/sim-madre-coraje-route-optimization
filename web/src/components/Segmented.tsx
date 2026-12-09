import { type ReactNode, useId } from "react";

type Option<T extends string> = { value: T; label: string; icon?: ReactNode };

/** El selector de la web: un carril con las opciones y la elegida levantada. Uno para todo, en todas partes. */
export function Toggle<T extends string>(props: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset className="toggle" aria-labelledby={id}>
      <legend id={id} className="sr-only">
        {props.label}
      </legend>
      {props.options.map((option) => (
        <label key={option.value} className={option.value === props.value ? "is-on" : undefined}>
          <input
            type="radio"
            name={id}
            value={option.value}
            checked={option.value === props.value}
            onChange={() => props.onChange(option.value)}
          />
          {option.icon}
          <span className="toggle-text">{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
