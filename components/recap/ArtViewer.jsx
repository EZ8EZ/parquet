"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Expand, X } from "lucide-react";

/**
 * A season's scene (D217): the whole picture at the card's width, and a tap opens it full screen.
 * Full screen it fills the viewport's height and pans sideways; the close button, Escape and the
 * phone's back gesture all bring you back to the recap where you were.
 */
export function ArtViewer({ art, label, alt }) {
  const dialog = useRef(null);
  const pushed = useRef(false);
  const [open, setOpen] = useState(false);

  const show = useCallback(() => {
    dialog.current?.showModal();
    setOpen(true);
    // One history entry, so the back gesture closes the viewer instead of leaving the page.
    window.history.pushState({ ...window.history.state, artViewer: true }, "");
    pushed.current = true;
  }, []);

  // Closing by button or Escape: drop the history entry we added (that fires popstate, which closes).
  const hide = useCallback(() => {
    if (pushed.current) window.history.back();
    else dialog.current?.close();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPop = () => {
      pushed.current = false;
      dialog.current?.close();
    };
    window.addEventListener("popstate", onPop);
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      root.style.overflow = overflow;
    };
  }, [open]);

  return (
    <figure className="relative -mx-4 mt-3 sm:mx-0" data-testid="season-art">
      <button type="button" onClick={show} className="press block w-full" aria-label={`Enlarge the ${label} scene`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP set; next/image adds nothing here */}
        <img
          src={art.src}
          srcSet={art.srcSet}
          sizes="(min-width: 640px) 640px, 100vw"
          width={art.width}
          height={art.height}
          alt={alt}
          decoding="async"
          className="block h-auto w-full sm:rounded-xl"
        />
      </button>
      <span className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded-full bg-bg/75 px-2 py-0.5 text-micro font-semibold text-secondary backdrop-blur">
        <Expand size={12} aria-hidden="true" />
        Tap to enlarge
      </span>

      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onCancel={(e) => {
          e.preventDefault();
          hide();
        }}
        aria-label={`${label} scene`}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-ink backdrop:bg-black"
        data-testid="season-art-viewer"
      >
        {open && (
          <div className="no-scrollbar flex h-full items-center overflow-x-auto overscroll-contain">
            {/* eslint-disable-next-line @next/next/no-img-element -- same file as above, already cached */}
            <img
              src={art.src}
              width={art.width}
              height={art.height}
              alt={alt}
              className="zoom-in mx-auto block h-full max-h-[857px] w-auto max-w-none portrait:h-[62dvh]"
            />
          </div>
        )}
        <button
          type="button"
          onClick={hide}
          className="fixed right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex items-center gap-1.5 rounded-full bg-bg/85 px-3.5 py-2.5 text-sm font-semibold text-ink shadow-lg ring-1 ring-white/15 backdrop-blur"
          aria-label="Close"
        >
          <X size={16} aria-hidden="true" />
          Close
        </button>
        <span className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 rounded-full bg-bg/75 px-2.5 py-1 text-micro font-semibold text-secondary backdrop-blur landscape:hidden">
          Swipe to pan · turn sideways for the whole scene
        </span>
      </dialog>
    </figure>
  );
}
