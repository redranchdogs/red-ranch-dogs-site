import { useEffect, useRef, useState } from "react";

// Local dev and server-side route checks consume the original records directly.
// The production build moves each profile's photo history out of the site bundle.
function inlineGallery(puppy) {
  const weeks = puppy.weeklyPhotos || [];
  const weekly = new Set(weeks.flatMap(group => group.photos || []));
  return { weeks, extras: (puppy.photos || []).filter(photo => photo && !weekly.has(photo)) };
}

function validGallery(data, puppy) {
  const photos = list => Array.isArray(list) && list.every(src =>
    typeof src === "string" && src.startsWith("/images/") && !/collar[-_ ]*(id|reference)|id[-_ ]*collar/i.test(src)
  );
  const weeks = puppy.weeklyPhotos || [];
  return data?.slug === puppy.slug && photos(data.extras) && Array.isArray(data.weeks) &&
    data.weeks.length === weeks.length &&
    data.weeks.every((group, i) => group?.week === weeks[i].week && photos(group.photos));
}

export default function PuppyPhotos({ puppy, ImageGallery, SectionHeader }) {
  const { galleryUrl, name } = puppy;
  const retryTarget = useRef(null);
  const [gallery, setGallery] = useState(() => galleryUrl ? null : inlineGallery(puppy));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!galleryUrl) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setFailed(true);
    }, 15000);
    fetch(galleryUrl, { signal: controller.signal, cache: attempt ? "reload" : "default" })
      .then(response => {
        if (!response.ok) throw new Error("Gallery unavailable");
        return response.json();
      })
      .then(data => {
        if (!validGallery(data, puppy)) throw new Error("Unexpected gallery");
        if (!controller.signal.aborted) setGallery(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [galleryUrl, puppy, attempt]);

  const hasWeeks = Boolean(puppy.weeklyPhotos?.length);
  const loading = !gallery && !failed;
  if (!hasWeeks && !galleryUrl && !gallery?.extras.length) return null;
  return (
    <div ref={retryTarget} tabIndex={-1} role="group" aria-label={`${name} photos`}>
      {loading && <p className="sr-only" role="status">Loading photos…</p>}
      {hasWeeks && (
        <section className="content-section puppy-weekly-photo-section" id="weekly-photos">
          <SectionHeader
            title={`${name}'s weekly photos`}
            copy="Follow this puppy's growth with the newest photos first, then scroll back through earlier updates."
          />
          <div className="puppy-weekly-photo-list" aria-busy={loading}>
            {gallery?.weeks.map((group) => (
              <article className="group-panel puppy-weekly-photo-group" key={group.week}>
                <div className="puppy-weekly-photo-heading">
                  <h2>{group.week} photos</h2>
                </div>
                <ImageGallery
                  images={group.photos || []}
                  variants={gallery.photos}
                  label={`${name} ${group.week} puppy photo`}
                  className="puppy-weekly-swipe-gallery"
                />
              </article>
            ))}
          </div>
        </section>
      )}
      {failed && (
        <div className="content-section">
          <p role="alert">Photos couldn’t load.</p>
          <button type="button" className="button secondary" onClick={() => {
            retryTarget.current?.focus({ preventScroll: true });
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Try again</button>
        </div>
      )}
      {gallery?.extras.length > 0 && (
        <section className="content-section litter-gallery-section puppy-detail-gallery">
          <SectionHeader title={`${name} additional photos`} />
          <ImageGallery images={gallery.extras} variants={gallery.photos} label={`${name} puppy photo`} />
        </section>
      )}
    </div>
  );
}
