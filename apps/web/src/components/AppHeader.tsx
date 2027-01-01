import { useId } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { goBack, Link } from "../routing/router";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function RouteBreadcrumbs({
  items,
  backTo,
  backLabel = "Back",
  onNavigate,
}: {
  items: BreadcrumbItem[];
  backTo: string;
  backLabel?: string;
  onNavigate: (to: string) => void;
}) {
  return (
    <div className="gr-breadcrumb-bar">
      <button
        type="button"
        className="gr-inline-link"
        onClick={() => goBack(backTo)}
      >
        <ArrowLeftIcon size={14} weight="regular" aria-hidden="true" />
        {backLabel}
      </button>
      <nav aria-label="Breadcrumb" className="gr-breadcrumbs">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <span key={`${item.label}-${idx}`} className="gr-breadcrumb-item">
              {idx > 0 && <span aria-hidden="true" className="gr-breadcrumb-sep">/</span>}
              {item.to && !isLast ? (
                <Link to={item.to} onNavigate={onNavigate} className="gr-breadcrumb-link">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={isLast ? "page" : undefined} className="gr-breadcrumb-current">
                  {item.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>
    </div>
  );
}

export function BrandMark() {
  // Each copy needs its own colours: one that's hidden would take them from the rest.
  const id = useId();
  return (
    <span className="gr-brand-mark" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 64 64" fill="none">
        <defs>
          <linearGradient id={`${id}-gap`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FAF0DF" />
            <stop offset="55%" stopColor="#F0CFA0" />
            <stop offset="100%" stopColor="#C99763" />
          </linearGradient>
          <linearGradient id={`${id}-left`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#31363A" />
            <stop offset="100%" stopColor="#556066" />
          </linearGradient>
          <linearGradient id={`${id}-right`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#EDD9BC" />
            <stop offset="100%" stopColor="#A69680" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14" fill="#0B0D10" />
        <rect
          x="1"
          y="1"
          width="62"
          height="62"
          rx="13"
          stroke="#F0CFA0"
          strokeOpacity="0.34"
          strokeWidth="2"
        />
        <rect x="13" y="13" width="15" height="38" rx="2.5" fill={`url(#${id}-left)`} />
        <rect x="30.5" y="13" width="6" height="38" rx="1.5" fill={`url(#${id}-gap)`} />
        <rect x="39" y="19" width="12" height="32" rx="2.5" fill={`url(#${id}-right)`} />
      </svg>
    </span>
  );
}
