import type { ButtonHTMLAttributes } from "react";

type PrimaryButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  fullWidth?: boolean;
};

export function PrimaryButton({
  children,
  fullWidth = true,
  className = "",
  ...props
}: PrimaryButtonProps) {
  return (
    <button
      className={`btn-primary ${fullWidth ? "btn-primary--full" : ""} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
