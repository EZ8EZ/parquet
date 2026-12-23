import Link from "@/components/ui/Link";
import { BrandMark } from "@/components/Brand";
import { GuideButton } from "@/components/HowToGuide";

/**
 * The app header: brand home link left. The right end is where the menu's team chip sits
 * (components/Desk.jsx, fixed over it, D155), so "whose team is this" is still answered on
 * every page. Sticky, solid, clears the notch via safe-area-inset-top.
 */
export function AppHeader() {
  return (
    <header className="sticky top-0 z-30 bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="flex h-[var(--header-h)] items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          aria-label="Parquet, Lock or Hold"
          className="-ml-1.5 flex min-h-11 items-center gap-2 px-1.5"
        >
          <BrandMark size={26} gradientId="header-mark" />
          <span className="brand-text text-lede font-bold tracking-tight">Parquet</span>
        </Link>
        {/* D191: the how-to guide, beside the brand (the chip holds the right end) */}
        <GuideButton className="-ml-1 mr-auto" />
        {/* the team chip on the right is the menu (components/Desk.jsx, D155), fixed over this spot */}
      </div>
    </header>
  );
}
