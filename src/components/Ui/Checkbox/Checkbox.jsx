import { Controller, useFormContext } from "react-hook-form";

import "./Checkbox.css";

export default function Checkbox({
  name,
  label,
  checked = false,
  onChange,
  disabled = false,
  className = "",
  ...props
}) {
  const methods = useFormContext();

  // Uso fora do FormProvider
  if (!methods || !name) {
    return (
      <label className={`mantos-checkbox ${className}`}>
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          disabled={disabled}
          {...props}
        />

        <span className="mantos-checkbox__check" />

        {label && <span className="mantos-checkbox__label">{label}</span>}
      </label>
    );
  }

  const { control } = methods;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className={`mantos-checkbox ${className}`}>
          <input
            type="checkbox"
            checked={!!field.value}
            onChange={(e) => field.onChange(e.target.checked)}
            onBlur={field.onBlur}
            ref={field.ref}
            disabled={disabled}
            {...props}
          />

          <span className="mantos-checkbox__check" />

          {label && <span className="mantos-checkbox__label">{label}</span>}
        </label>
      )}
    />
  );
}
