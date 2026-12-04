const claimedFormStarts = new Set();

export function resetFormStarts() {
  claimedFormStarts.clear();
}

export function claimFormStart(formType = "", pagePath = "/") {
  const key = `${formType}|${pagePath || "/"}`;
  if (claimedFormStarts.has(key)) return false;
  claimedFormStarts.add(key);
  return true;
}
