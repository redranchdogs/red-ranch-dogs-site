// Shared by the built HTML and the interactive pages. Only catalog dogs belong
// here. The parent directory also includes outside studs and historical records.
import { createElement as h } from "react";
import { publicParentProfileHref } from "./publicProfileLinks.js";
import { resolveImageUrl } from "./imageVersions.js";

export const services = "/stud-services";
export const directory = services + "/our-studs";
export const coordination = services + "/reproductive-services";
export const timing = services + "/reproductive-education";

const roster = [
  ["bernedoodle", "Bernedoodle", ["garth-brooks", "hank-williams", "beau"]],
  ["goldendoodle", "Goldendoodle", ["waylon-jennings", "tex", "sundance", "enzo", "butch-cassidy", "knox"]],
  ["poodle", "Poodle", ["robert-redford", "johnny-cash", "wyatt-earp"]],
  ["cavalier", "Cavalier King Charles Spaniel", ["bodhe"]]
];

export function studGroups(parents) {
  return roster.map(([id, breed, slugs]) => {
    const dogs = slugs.flatMap(slug => {
      const parent = parents.find(p => p.slug === slug && p.role === "stud");
      const href = publicParentProfileHref(parent, parents);
      return href ? [{ ...parent, href }] : [];
    });
    return { id, breed, dogs };
  }).filter(group => group.dogs.length);
}

const pages = {
  [services]: {
    title: "Stud Services in Salado, Texas",
    intro: "Stud services for approved breeding programs. Side-by-side AI is included in Salado. Ask about shipped semen.",
    links: [[directory, "Compare all studs"], [coordination, "Collection and shipping"], [timing, "Breeding timing"]]
  },
  [directory]: {
    title: "Our Studs in Salado, Texas",
    intro: "Compare weights and stud fees. See profiles for genetics and testing records where available.",
    links: [[services, "Stud services"], [coordination, "Collection and shipping"]]
  },
  [coordination]: {
    title: "Reproductive Services",
    intro: "Send a short inquiry about stud fit, timing, AI, or shipping.",
    sections: [
      ["Timing support", "When your girl comes in, we usually start a group text to coordinate cycle timing, progesterone updates, AI, or shipping."],
      ["Collection and delivery", "Before service, we confirm negative brucellosis, timing, payment, and whether you are coming to Salado or using shipped semen."]
    ],
    links: [[directory, "Compare studs"], [timing, "Breeding timing and progesterone testing"]]
  },
  [timing]: {
    title: "Breeding Timing and Progesterone Testing",
    intro: "Reach out early in the heat cycle. If you have progesterone results, include dates, values, and the machine used.",
    sections: [
      ["Progesterone machines", "IDEXX Catalyst and Wondfo Pro DX / PETlife can use different calibration and reference guidance."],
      ["Progesterone stalls", "A stall can look like repeated similar values or a very slow climb."]
    ],
    links: [[directory, "Compare studs"], [coordination, "Reproductive services"]]
  }
};

export function StudDirectoryLink({ Link = "a" }) {
  return h(Link, { className: "stud-text-link", href: directory }, "Compare studs for breeding");
}

function StudRow({ dog, Link, selectStud, fee, photoProps }) {
  const photo = resolveImageUrl(dog.mainPhoto);
  const hasEmbark = dog.healthTestingLinks?.some(url => /^https:\/\/([\w-]+\.)*embarkvet\.com\//i.test(url));
  const profileLabel = hasEmbark ? "Profile & Embark" : "Profile";
  return h("article", { className: "stud-card" },
    photo && h("img", { loading: "lazy", ...photoProps(photo, "studPortrait"), src: photo, alt: dog.name }),
    h("div", null,
      h("h3", null, dog.name),
      h("p", null, dog.breed),
      h("p", null, dog.weight, fee && " · " + fee),
      h("div", { className: "stud-row-links" },
        h(Link, { href: dog.href, "aria-label": profileLabel + " for " + dog.name }, profileLabel),
        h(Link, { href: "#stud-inquiry", "aria-label": "Inquire about " + dog.name,
          onClick: selectStud && (() => selectStud(dog.name)) }, "Inquire")
      )
    )
  );
}

export function StudContent({ route, groups, Link = "a", photoProps, selectStud, fees, children }) {
  const page = pages[route];
  const catalog = route === directory;
  const inquiry = catalog || route === services;
  return h("div", { className: "stud-content" },
    h("header", null,
      h("h1", null, page.title),
      h("p", null, page.intro),
      h(Link, { className: "button primary", href: inquiry ? "#stud-inquiry" : services + "#stud-inquiry" }, "Start stud inquiry")
    ),
    inquiry && h("nav", { className: "stud-breeds", "aria-label": "Studs by breed" },
      groups.map(({ id, breed }) => h(Link, { key: id, href: (catalog ? "" : directory) + "#" + id },
        catalog ? (id === "cavalier" ? "Cavalier" : breed) : breed + " studs"))
    ),
    route === services && h("p", null, "A current negative brucellosis test is required before service."),
    page.sections?.map(([title, copy]) => h("section", { key: title }, h("h2", null, title), h("p", null, copy))),
    catalog && groups.map(({ id, breed, dogs }) => h("section", { className: "stud-group-panel", key: id, id },
      h("h2", null, breed + " Studs"),
      h("div", { className: "stud-card-grid" }, dogs.map(dog =>
        h(StudRow, { key: dog.slug, dog, Link, selectStud, fee: fees?.get(dog.name), photoProps })))
    )),
    h("nav", { className: "stud-resources", "aria-label": "Breeder resources" },
      page.links.map(([href, label]) => h(Link, { key: href, href }, label))
    ),
    inquiry && h("section", { className: "form-shell stud-inquiry-shell", id: "stud-inquiry", tabIndex: -1 },
      children || h("noscript", null, "Enable JavaScript to send a stud inquiry."))
  );
}
