// Reuse the Website Bridge's Drive authorization. Never expose its credentials
// to the browser or let a request choose the destination folder.
export async function saveStudAgreementPdf({ agreementId, pdfBase64 }, {
  env = process.env,
  request = fetch
} = {}) {
  const url = env.RED_RANCH_BRIDGE_URL;
  const secret = env.RED_RANCH_BRIDGE_SECRET;
  if (!url || !secret) return;

  const response = await request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: globalThis.AbortSignal.timeout(10000),
    body: JSON.stringify({ action: "saveStudAgreement", secret, agreementId, pdfBase64 })
  });
  if (!response.ok || (await response.json())?.ok !== true) {
    throw new Error("Stud agreement archive was not confirmed.");
  }
}
