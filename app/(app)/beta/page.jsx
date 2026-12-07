/**
 * THE BETA HUB (D188): every page behind the password, one tap away. New (rebuilt pages not yet
 * public) first, then the older pages by section (Team, Trade, League, More), each section's own
 * hub first. Search sits on top, and "View as public" previews what a visitor without the
 * password sees, without dropping it. The proxy keeps public visitors out (lib/auth/focus.js).
 */
import { Suspense } from "react";
import { Eye } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { SearchPanel } from "@/components/SearchPanel";
import { TabIndex } from "@/components/TabIndex";
import { betaHub } from "@/lib/nav";
import { readAccessView } from "@/lib/auth/focusServer";
import { setPublicPreview } from "@/lib/auth/preview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Beta" };

export default async function BetaPage() {
  const view = await readAccessView();
  return (
    <div>
      <PageHeader
        title="Beta"
        aside={
          view.canPreview ? (
            <form action={setPublicPreview}>
              <input type="hidden" name="preview" value="on" />
              <button type="submit" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3.5 text-meta font-semibold text-ink transition-colors hover:bg-surface-2" data-preview-on>
                <Eye size={15} aria-hidden="true" />
                View as public
              </button>
            </form>
          ) : null
        }
      />
      <Suspense fallback={<div className="skeleton h-12 rounded-full" aria-hidden="true" />}>
        <SearchPanel basePath="/beta" />
      </Suspense>
      {betaHub().map((sec) => (
        <TabIndex key={sec.id} items={sec.items} title={sec.label} headingId={`beta-${sec.id}`} subs={false} className={sec.id === "new" ? "mt-6" : "mt-5"} />
      ))}
    </div>
  );
}
