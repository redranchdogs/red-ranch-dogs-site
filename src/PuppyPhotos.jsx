import { useEffect, useState } from "react";

// Local dev and server-side route checks consume the original records directly.
// The production build moves each profile's photo history out of the site bundle.
function inlineGallery(puppy) {
  const weeks = puppy.weeklyPhotos || [];
  const weekly = new Set(weeks.flatMap(group => group.photos || []));
  return { weeks, extras: (puppy.photos || []).filter(photo => photo && !weekly.has(photo)) };
}

export default function PuppyPhotos({ puppy, ImageGallery, SectionHeader }) {
  const { galleryUrl, name } = puppy;
  const [gallery, setGallery] = useState(() => galleryUrl ? null : inlineGallery(puppy));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!galleryUrl) return;
    const controller = new AbortController();
    fetch(galleryUrl, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Gallery unavailable");
        return response.json();
      })
      .then(data => {
        if (!controller.signal.aborted) setGallery(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [galleryUrl, attempt]);

  const hasWeeks = Boolean(puppy.weeklyPhotos?.length);
  return (
    <>
      {hasWeeks && (
        <section className="content-section puppy-weekly-photo-section" id="weekly-photos">
          <SectionHeader
            title={`${name}'s weekly photos`}
            copy="Follow this puppy's growth with the newest photos first, then scroll back through earlier updates."
          />
          <div className="puppy-weekly-photo-list" aria-busy={!gallery && !failed}>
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
        <div className="content-section" role="status">
          <p>Photos couldn’t load.</p>
          <button type="button" className="button secondary" onClick={() => {
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Try again</button>
        </div>
      )}
      {gallery?.extras.length > 0 && (
        <section className="content-section litter-gallery-section puppy-detail-gallery">
          <SectionHeader title={`${name} additional photos`} copy="Additional puppy photos can be added here as this profile grows." />
          <ImageGallery images={gallery.extras} variants={gallery.photos} label={`${name} puppy photo`} />
        </section>
      )}
    </>
  );
}
