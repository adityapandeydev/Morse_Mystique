import type { ComponentProps } from "react";
import { Link } from "react-router-dom";

/** A key: light sweeps across it on hover and it travels down when pressed. */
export function Button({ children, className = "", ...props }: ComponentProps<"button">) {
  return (
    <button type="button" className={`btn ${className}`} {...props}>
      <span>{children}</span>
    </button>
  );
}

export function ButtonLink({ children, className = "", ...props }: ComponentProps<typeof Link>) {
  return (
    <Link className={`btn ${className}`} {...props}>
      <span>{children}</span>
    </Link>
  );
}

/** A quieter choice: the underline draws back on hover. */
export function TextButton({ className = "", ...props }: ComponentProps<"button">) {
  return <button type="button" className={`text-btn ${className}`} {...props} />;
}

export function TextLink({ className = "", ...props }: ComponentProps<typeof Link>) {
  return <Link className={`text-btn ${className}`} {...props} />;
}
