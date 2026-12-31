"use client";
import { useFormStatus } from "react-dom";
export function Submit({
  label,
  warn = false,
}: {
  label: string;
  warn?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className={warn ? "danger" : "primary"}
      onClick={(e) => {
        if (
          warn &&
          !window.confirm(label + "? This will affect the live platform.")
        )
          e.preventDefault();
      }}
    >
      {pending ? "Saving…" : label}
    </button>
  );
}
