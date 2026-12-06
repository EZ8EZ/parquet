import { cookies } from "next/headers";
import { FULL_ACCESS_COOKIE, PREVIEW_COOKIE, accessView } from "./focus.js";

/** Server components: this request's view (lib/auth/focus.js accessView): full, locked, preview. */
export async function readAccessView() {
  const jar = await cookies();
  return accessView(jar.get(FULL_ACCESS_COOKIE)?.value, jar.get(PREVIEW_COOKIE)?.value);
}

/** Server components: true when this visitor sees the public view (no password, or previewing it). */
export async function isFocusLocked() {
  return (await readAccessView()).locked;
}
