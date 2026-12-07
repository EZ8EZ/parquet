"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PREVIEW_COOKIE } from "./focus.js";
import { safeNextPath } from "./entry.js";

/**
 * "View as public" (D188): turn the public preview on or off for a full-access visitor. The
 * full-access cookie is never touched, so turning it off needs no password. On, it opens the
 * lock page (public in every view); off, it goes back to `back` (a same-origin path).
 */
export async function setPublicPreview(formData) {
  const on = String(formData.get("preview") ?? "") === "on";
  const jar = await cookies();
  if (on) {
    jar.set(PREVIEW_COOKIE, "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
    redirect("/");
  }
  jar.delete(PREVIEW_COOKIE);
  redirect(safeNextPath(String(formData.get("back") ?? "")) ?? "/");
}
