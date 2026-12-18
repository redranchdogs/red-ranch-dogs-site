import { useLayoutEffect, useState } from "react";

// Only a transient allowlist of existing public slugs reaches the browser.
let current;
const isFresh = () => current && current.until > Date.now() && current.deadline > globalThis.performance.now();
export const needsReview = () => !isFresh() || current.review;
export const reviewMessage = "We’re confirming puppy availability. Please contact us for the latest update.";

export function gatedProfile(puppy) {
  if (String(puppy.status).trim().toLowerCase() !== "available") return puppy;
  return {
    ...puppy,
    get status() {
      return isFresh() && current.available.has(puppy.slug) ? puppy.status : "Availability to be confirmed";
    },
    get availabilityNote() {
      return isFresh() && current.available.has(puppy.slug) ? puppy.availabilityNote : "";
    }
  };
}

// Re-render the current route on updates, without remounting forms or replaying page views.
export function useSnapshotPage(render, [path]) {
  const [, refresh] = useState(0);
  useLayoutEffect(() => {
    let timer;
    let controller;
    function publish(value) {
      current = value;
      refresh(n => n + 1);
    }
    async function update() {
      window.clearTimeout(timer);
      controller?.abort();
      const request = new AbortController();
      controller = request;
      const { signal } = request;
      publish(null);
      const start = globalThis.performance.now();
      const timeout = window.setTimeout(() => request.abort(), 5000);
      try {
        const response = await fetch("/api/puppy-availability", { cache: "no-store", redirect: "error", signal });
        if (!response.ok) throw Error();
        const { available, validUntil, remaining, review } = await response.json();
        if (!Array.isArray(available) || !available.every(slug => typeof slug === "string") ||
            typeof review !== "boolean" || !Number.isSafeInteger(validUntil) ||
            !Number.isSafeInteger(remaining) || remaining > 86400000) throw Error();
        const deadline = start + remaining;
        const delay = Math.min(deadline - globalThis.performance.now(), validUntil - Date.now());
        if (delay <= 0) throw Error();
        if (signal.aborted) return;
        publish({ available: new Set(available), until: validUntil, deadline, review });
        timer = window.setTimeout(update, delay);
      } catch {
        if (signal === controller?.signal) publish(null);
      } finally {
        window.clearTimeout(timeout);
      }
    }
    function resume(event) {
      if (!document.hidden && (event.type !== "pageshow" || event.persisted)) update();
    }
    update();
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      controller.abort();
      controller = null;
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [path]);
  return render();
}
