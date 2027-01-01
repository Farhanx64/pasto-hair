import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ComponentProps } from "react";

/** A navigation CTA is one anchor, never a button nested inside a link. */
export function ActionLink({
  children,
  className = "",
  secondary = false,
  ...props
}: ComponentProps<typeof Link> & { secondary?: boolean }) {
  return (
    <Link
      {...props}
      className={`action-link ${secondary ? "action-secondary" : "action-primary"} ${className}`}
    >
      {children}
      <ArrowUpRight size={19} aria-hidden="true" />
    </Link>
  );
}
