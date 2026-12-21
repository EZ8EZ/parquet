import { handleSchedule } from "@vercel/schedules";
import { kickWatchdog } from "@/lib/weekly/kick";

/**
 * D247: private, schedule-only function (vercel.json gives it the schedule/v1beta trigger, so it has
 * no public URL). Vercel's scheduler calls it hourly Monday to Wednesday; it starts the GitHub
 * watchdog, which re-runs whichever weekly job is behind and is a no-op when everything is current.
 */
export const POST = handleSchedule(async (metadata) => {
  const r = await kickWatchdog({ token: process.env.GITHUB_DISPATCH_TOKEN });
  console.log(`${metadata.name} ${metadata.executionId}: started ${r.dispatched}`);
});
