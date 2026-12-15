/**
 * WEEKLY DATA (D239), on the Beta Usage page: what depends on each new week, whether it has caught
 * up, and what the watchdog re-ran. Reads the watchdog's last report; computes nothing.
 */
import { Check, Clock, PauseCircle, RotateCw, TriangleAlert } from "lucide-react";
import { Chip, SectionHeader } from "@/components/ui";
import { rowState } from "@/lib/weekly/load";

const CHIP = {
  current: { tone: "positive", icon: Check, label: "Current" },
  waiting: { tone: "neutral", icon: Clock, label: "Due later" },
  held: { tone: "info", icon: PauseCircle, label: "Waiting on input" },
  behind: { tone: "warn", icon: TriangleAlert, label: "Behind" },
  rerun: { tone: "accent", icon: RotateCw, label: "Re-running" },
};

const when = (iso) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });

const shown = (v) => {
  if (v == null) return "none";
  if (/^\d{4}-\d{2}-\d{2}T/.test(String(v))) return when(v);
  if (/^week-\d{2}$/.test(String(v))) return `week ${Number(String(v).slice(5))}`;
  return typeof v === "number" ? `week ${v}` : String(v);
};

export function WeeklyData({ status }) {
  return (
    <section data-weekly-data>
      <SectionHeader title="Weekly data" />
      {!status ? (
        <p className="text-note text-secondary">No check yet. The watchdog runs every hour Monday to Wednesday.</p>
      ) : (
        <>
          <ul className="divide-y divide-border rounded-card bg-surface">
            {status.rows.map((r) => {
              const running = status.dispatched?.includes(r.workflow) || status.lastRuns?.some((x) => x.workflow === r.workflow && x.status !== "completed");
              const st = rowState(r);
              const chip = CHIP[st !== "current" && running ? "rerun" : st];
              return (
                <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-3" data-weekly-row={r.id} data-state={st}>
                  <div className="min-w-0">
                    <p className="text-note font-semibold text-ink">{r.label}</p>
                    <p className="text-meta text-secondary">
                      Has {shown(r.have)}
                      {r.fresh ? "" : `, needs ${shown(r.want)}`}
                      {r.blocked?.length ? ` · after ${r.blocked.join(", ")}` : ""}
                    </p>
                    <p className="text-meta text-secondary">Feeds {r.pages.join(", ")}</p>
                  </div>
                  <Chip tone={chip.tone} icon={chip.icon} size="sm" className="shrink-0">
                    {chip.label}
                  </Chip>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-meta text-secondary">
            Checked {when(status.checkedAt)}
            {status.week ? ` · week ${status.week} under way` : ""}
            {status.dispatched?.length ? ` · re-ran ${status.dispatched.join(", ")}` : ""}
            {status.errors?.length ? ` · ${status.errors.length} read errors` : ""}
          </p>
        </>
      )}
    </section>
  );
}
