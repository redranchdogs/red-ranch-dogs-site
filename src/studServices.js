// Shared by the built HTML and the interactive pages. Only catalog dogs belong
// here. The parent directory also includes outside studs and historical records.
import { createElement as h } from "react";
import { publicParentProfileHref } from "./publicProfileLinks.js";
import { resolveImageUrl } from "./imageVersions.js";

export const services = "/stud-services";
export const directory = services + "/our-studs";
export const coordination = services + "/reproductive-services";
export const timing = services + "/reproductive-education";

export const brucellosisRule = "For both side-by-side AI and shipped semen, we require a negative brucellosis result dated within 30 days before the first breeding session or shipment.";

export const studTerms = [
  ["Before service", `Send your dam’s genetic results and progesterone timing. ${brucellosisRule} Payment is due before breeding or shipment.`],
  ["If our female takes priority", "Please have a backup stud ready. If our female takes priority before the first session or shipment, we’ll issue full credit within 14 days or rebreed on your dam’s next heat. After the first session or shipment, we’ll move the remaining attempts to her next heat or offer a suitable substitute at no new stud fee."],
  ["If plans change", "If you cancel, we credit your stud fee toward a later cycle. Use any stud fee credit for the same dam within 12 months of issue. Stud fee credits can never be converted to a refund. If you miss a cycle or your dam doesn’t ovulate, we reschedule for her next heat at no new fee."],
  ["Repeat service", "If your dam doesn’t conceive, or a confirmed pregnancy produces no live puppy, we offer one repeat service on her next heat with a licensed vet’s certification. One live puppy doesn’t qualify. We use the same stud if available or offer a suitable replacement. If our female takes priority during a repeat, we’ll move it to a later cycle or offer a substitute at no new stud fee."],
  ["Shipping", "You arrange and pay for the receiving clinic and courier. We check viability before the first shipment. The pregnancy guarantee for shipped semen applies only if a licensed reproductive veterinary clinic handles it. If a collection is nonviable or we can’t ship viable semen or provide the service, we credit the stud fee or arrange a rebreed. The attempt doesn’t count. For any interruption, we refund unused shipment fees. Courier costs already incurred remain your responsibility."],
  ["After whelping", "Send the whelping date and photos or video, and report any possible hereditary issues. Credit the stud as “Red Ranch Dogs” in promotions. The puppies belong to you as the dam owner and may not go to pet stores, research facilities or shelters."]
];

// The static HTML omits dollar amounts, as it does on the stud cards.
export function studCharges(showAmounts) {
  return [
    `The ${showAmounts ? "$1,500 " : ""}stud fee is nonrefundable once paid. It covers one heat cycle with up to two sessions or shipments, including side-by-side AI in Salado. Shipped semen costs extra${showAmounts ? " ($350 per shipment)" : " per shipment"}.`,
    `You pay for progesterone testing, your dam’s vet care and courier costs. Repeat service excludes shipping and veterinary care. We charge you the guardian payment${showAmounts ? " of $125 per session" : ""} only on a repeat. We itemize any other charge before booking.`
  ];
}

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
    intro: "We work with approved breeding programs in Salado and arrange shipped semen with your receiving clinic.",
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
      ["Timing support", "When your dam comes into heat, we usually start a group text to coordinate progesterone updates and timing for local AI or shipping."]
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
    page.sections?.map(([title, copy]) => h("section", { key: title }, h("h2", null, title), h("p", null, copy))),
    (route === services || route === coordination) && h("section", null,
      h("h2", null, "What the stud fee covers"),
      studCharges(Boolean(fees)).map(copy => h("p", { key: copy }, copy))
    ),
    (route === services || route === coordination) && studTerms.map(([title, copy]) =>
      h("section", { key: title }, h("h2", null, title), h("p", null, copy))
    ),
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
