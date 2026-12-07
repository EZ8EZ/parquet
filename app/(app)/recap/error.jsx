"use client";
/**
 * THE RECAP'S OWN ERROR STATE (D214). A season that will not load says which page broke and
 * offers the way back that always works: League history, which reads no single season, and
 * the newest recap. Logged to the console only, as the root boundary does.
 */
import { useEffect } from "react";
import { BookOpen, Landmark, RotateCcw } from "lucide-react";
import { Button, ButtonLink, EmptyState } from "@/components/ui";

export default function RecapError({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="pt-6">
      <EmptyState
        as="h1"
        tone="negative"
        icon={<BookOpen size={32} aria-hidden="true" />}
        title="This season wouldn't load"
        action={
          <>
            <Button onClick={() => reset()}>
              <RotateCcw size={16} aria-hidden="true" />
              Try again
            </Button>
            <ButtonLink href="/awards" variant="secondary">
              <Landmark size={16} aria-hidden="true" />
              League history
            </ButtonLink>
          </>
        }
      >
        Something broke while pulling this season&apos;s record together. The other seasons and the league&apos;s history are unaffected.
      </EmptyState>
    </div>
  );
}
