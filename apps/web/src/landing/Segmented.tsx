import { useId } from "react";
import { motion } from "motion/react";

/** Tabs with one glass lens that slides to the chosen side. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const lens = useId();
  return (
    <div className="lg-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
        >
          {o.id === value && (
            <motion.span
              layoutId={lens}
              className="lg-seg-lens"
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
            />
          )}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}
