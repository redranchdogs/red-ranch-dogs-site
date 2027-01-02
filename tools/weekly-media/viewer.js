// Keep full edits and the private collar reference on the same review page.
const review = document.querySelector("main");
const viewer = document.querySelector("#viewer");
const frame = viewer.querySelector("#photo-frame");
const title = viewer.querySelector("#photo-title");
const filename = viewer.querySelector("#filename");
const previous = viewer.querySelector("#previous");
const next = viewer.querySelector("#next");
const zoom = viewer.querySelector("#zoom");
const front = viewer.querySelector("#front");
let links = [];
let index;

function fit() {
  frame.classList.remove("full");
  zoom.textContent = "Full size";
}

function show(position) {
  if (position < 0 || position >= links.length) return;
  index = position;
  const link = links[index];
  const section = link.closest("section");
  const radio = link.closest("figure")?.querySelector("input");
  const name = section?.querySelector("h3").textContent || "Unsure";
  title.textContent = name + (radio ? " · " + (index + 1) + " of " + links.length : "");
  filename.textContent = link.textContent;
  previous.hidden = next.hidden = links.length < 2;
  previous.disabled = !index;
  next.disabled = index === links.length - 1;
  front.hidden = !radio || radio.matches(":disabled");
  front.textContent = radio?.checked ? "Current front" : "Use as front";
  front.disabled = zoom.disabled = true;
  fit();
  const image = new Image();
  image.alt = name + ", " + filename.textContent;
  frame.replaceChildren(image);
  image.onload = () => {
    if (image !== frame.firstChild) return;
    zoom.disabled = false;
    if (radio && !radio.matches(":disabled") && !radio.checked) front.disabled = false;
  };
  image.onerror = () => {
    if (image === frame.firstChild) frame.textContent = "Could not open this photo. Check the copies.";
  };
  image.src = link.href;
}

review.addEventListener("click", event => {
  const link = event.target.closest('.id, .held-photo, [data-kind="photos"] a');
  if (!link || !viewer.showModal || event.button ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  links = link.matches(".id, .held-photo") ? [link] : Array.from(link.closest(".grid").querySelectorAll("a"));
  show(links.indexOf(link));
  viewer.showModal();
});
viewer.onclose = () => {
  if (viewer.open) return;
  frame.replaceChildren();
  links = [];
};
viewer.querySelector("#close-photo").onclick = () => viewer.close();
previous.onclick = () => show(index - 1);
next.onclick = () => show(index + 1);
viewer.onkeydown = event => {
  if (frame.classList.contains("full") || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    show(index + (event.key === "ArrowLeft" ? -1 : 1));
  }
};
zoom.onclick = () => {
  if (frame.classList.contains("full")) return fit();
  frame.classList.add("full");
  zoom.textContent = "Fit photo";
  frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
  frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
  frame.focus();
};
front.onclick = () => {
  const radio = links[index].closest("figure")?.querySelector("input:enabled");
  if (!radio) return;
  viewer.close();
  radio.click();
};
