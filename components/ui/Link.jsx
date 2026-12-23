"use client";
import NextLink from "next/link";

/**
 * D254: the app's link. next/link renders every linked page in view ahead of a tap, and every page
 * here is rendered per request, so one open of the report card also rendered five other weeks. On
 * the free hosting plan that spends the month's CPU on pages nobody opened. A tap loads the page.
 */
export default function Link(props) {
  return <NextLink prefetch={false} {...props} />;
}
