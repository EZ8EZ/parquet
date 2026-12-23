import Link from "@/components/ui/Link";
import { ChevronRight } from "lucide-react";
import { surfacesIn } from "@/lib/nav";
import { iconForSurface } from "./nav-icons";
import { cn } from "@/lib/ui";

/**
 * The pages filed under a tab, as compact link rows. `section` narrows to one group; `items`
 * (registry entries) replaces the lookup, as on the Beta hub; `subs={false}` drops the sub-lines
 * (DESIGN.md principle 6: the hub is labels only).
 */
export function TabIndex({ tab, section, title, className, exclude = [], items: given = null, headingId, subs = true }) {
  const items = (given ?? surfacesIn(tab)).filter(
    (s) => (!section || s.section === section) && !exclude.includes(s.href),
  );
  if (!items.length) return null;
  return (
    <section className={cn("mt-5", className)} aria-label={headingId ? undefined : title} aria-labelledby={headingId}>
      {title && (
        <h2 id={headingId} className="mb-2 text-lede font-semibold tracking-tight text-ink">
          {title}
        </h2>
      )}
      <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
        {items.map((s) => {
          const Icon = iconForSurface(s.href);
          return (
            <li key={s.href}>
              <Link
                href={s.href}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2"
              >
                <Icon size={16} aria-hidden="true" className="shrink-0 text-accent-text" />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold leading-tight text-ink">
                    {s.label}
                  </span>
                  {subs && (
                    <span className="block text-meta leading-snug text-secondary">
                      {s.sub}
                    </span>
                  )}
                </span>
                <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-faint" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
