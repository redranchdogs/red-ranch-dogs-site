import { useEffect, useMemo, useRef, useState } from "react";
import parentProfiles from "./data/parents.json";
import {
  AGREEMENT_CHECKBOX_LABEL,
  chicagoDateParts,
  filledStudAgreement,
  isStudAgreementEmail,
  publicStudOptions,
  resolveStudName
} from "./studAgreementContract.js";

const studOptions = publicStudOptions(parentProfiles);

async function typedSignaturePng(name) {
  if (document.fonts?.load) {
    await document.fonts.load('600 64px "Caveat"');
  }
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 220;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#211f1b";
  context.font = '600 84px "Caveat", "Segoe Script", cursive';
  context.textBaseline = "middle";
  context.fillText(name, 24, canvas.height / 2, canvas.width - 48);
  return canvas.toDataURL("image/png");
}

function queryStudName() {
  if (typeof window === "undefined") return "";
  return resolveStudName(new URLSearchParams(window.location.search).get("stud"), studOptions);
}

function SignaturePad({ canvasRef, onStrokeChange }) {
  const drawing = useRef(false);
  const lastPoint = useRef(null);
  const stroked = useRef(false);

  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      // Restore ink synchronously so resize cannot leave a valid but blank canvas.
      const snapshot = stroked.current ? document.createElement("canvas") : null;
      if (snapshot) {
        snapshot.width = canvas.width;
        snapshot.height = canvas.height;
        snapshot.getContext("2d").drawImage(canvas, 0, 0);
      }
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      const context = canvas.getContext("2d");
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = "#211f1b";
      context.lineWidth = 2.4;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      if (snapshot) context.drawImage(snapshot, 0, 0, width, height);
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [canvasRef]);

  const pointFromEvent = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const startDraw = (event) => {
    event.preventDefault();
    const canvas = canvasRef.current;
    canvas.setPointerCapture?.(event.pointerId);
    drawing.current = true;
    lastPoint.current = pointFromEvent(event);
  };

  const moveDraw = (event) => {
    if (!drawing.current) return;
    event.preventDefault();
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    const next = pointFromEvent(event);
    const previous = lastPoint.current || next;
    if (previous.x === next.x && previous.y === next.y) return;
    const mid = { x: (previous.x + next.x) / 2, y: (previous.y + next.y) / 2 };
    context.beginPath();
    context.moveTo(previous.x, previous.y);
    context.quadraticCurveTo(previous.x, previous.y, mid.x, mid.y);
    context.stroke();
    lastPoint.current = next;
    if (!stroked.current) {
      stroked.current = true;
      onStrokeChange(true);
    }
  };

  const endDraw = (event) => {
    if (!drawing.current) return;
    drawing.current = false;
    lastPoint.current = null;
    canvasRef.current?.releasePointerCapture?.(event.pointerId);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    stroked.current = false;
    onStrokeChange(false);
  };

  return (
    <div className="stud-agreement-pad-wrap">
      <canvas
        ref={canvasRef}
        className="stud-agreement-pad"
        aria-label="Draw your signature"
        onPointerDown={startDraw}
        onPointerMove={moveDraw}
        onPointerUp={endDraw}
        onPointerCancel={endDraw}
        onPointerLeave={endDraw}
      />
      <button type="button" className="button secondary small" onClick={clear}>
        Clear signature
      </button>
    </div>
  );
}

function AgreementDocument({ fields }) {
  const agreement = filledStudAgreement(fields);
  let numberIndex = 0;

  return (
    <article className="stud-agreement-document">
      <h2>{agreement.title}</h2>
      <p>{agreement.intro}</p>
      {agreement.partyLines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {agreement.sections.map((section) => {
        numberIndex = 0;
        return (
          <section key={section.heading}>
            <h3>{section.heading}</h3>
            {section.blocks.map((block, index) => {
              if (block.type === "bullet") {
                return (
                  <p className="stud-agreement-bullet" key={`${section.heading}-${index}`}>
                    <span aria-hidden="true">●</span>
                    <span>{block.text}</span>
                  </p>
                );
              }
              if (block.type === "number") {
                numberIndex += 1;
                return (
                  <p className="stud-agreement-bullet" key={`${section.heading}-${index}`}>
                    <span>{numberIndex}.</span>
                    <span>{block.text}</span>
                  </p>
                );
              }
              return <p key={`${section.heading}-${index}`}>{block.text}</p>;
            })}
          </section>
        );
      })}
      <section>
        <h3>{agreement.signatures.heading}</h3>
        <p>{agreement.signatures.studOwner}</p>
        <p>Signature: ____________________________</p>
        <p>{agreement.signatures.studOwnerRole}</p>
        <p>{agreement.signatures.damOwner}</p>
        <p>Signature: ____________________________</p>
      </section>
    </article>
  );
}

export default function StudAgreementPage() {
  const canvasRef = useRef(null);
  const today = useMemo(() => chicagoDateParts(), []);
  const presetStud = useMemo(() => queryStudName(), []);
  const [studName, setStudName] = useState(presetStud);
  const [customStud, setCustomStud] = useState(presetStud && !studOptions.some((stud) => stud.name === presetStud));
  const [damOwnerName, setDamOwnerName] = useState("");
  const [programName, setProgramName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [damName, setDamName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [signatureMode, setSignatureMode] = useState("draw");
  const [typedSignature, setTypedSignature] = useState("");
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [companyWebsite, setCompanyWebsite] = useState("");
  const submissionInFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [submissionError, setSubmissionError] = useState("");
  const error = validationError || submissionError;
  const errorRef = useRef(null);
  const [result, setResult] = useState(null);
  const hasSignature = signatureMode === "draw" ? hasDrawnSignature : Boolean(typedSignature.trim());

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const fields = {
    date: today.longDate,
    studName,
    damOwnerName,
    programName,
    email,
    phone,
    damName
  };

  const downloadPdf = () => {
    if (!result?.pdfBase64) return;
    const bytes = Uint8Array.from(atob(result.pdfBase64), (char) => char.charCodeAt(0));
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.fileName || "red-ranch-dogs-stud-agreement.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const chooseMethod = (mode) => {
    if (mode === signatureMode) return;
    // Switching away unmounts the canvas and discards its strokes.
    setHasDrawnSignature(false);
    setValidationError("");
    setSignatureMode(mode);
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    if (submissionInFlight.current || result) return;
    setSubmissionError("");
    setValidationError("");

    if (!studName.trim()) {
      setValidationError("Enter the Stud Dog name.");
      return;
    }
    if (!damOwnerName.trim() || !email.trim() || !phone.trim() || !damName.trim()) {
      setValidationError("Fill in every required field before signing.");
      return;
    }
    if (!isStudAgreementEmail(email.trim())) {
      setValidationError("Enter one valid email address.");
      return;
    }
    if (!agreed) {
      setValidationError("Confirm that you have read and agree to the Red Ranch Dogs Stud Agreement.");
      return;
    }

    if (!hasSignature) {
      setValidationError(signatureMode === "draw" ? "Draw your signature before signing." : "Type your signature before signing.");
      return;
    }

    // Preparing a typed signature can wait on a web font.
    submissionInFlight.current = true;
    setBusy(true);
    try {
      let signatureImage;
      try {
        signatureImage = signatureMode === "draw"
          ? canvasRef.current.toDataURL("image/png")
          : await typedSignaturePng(typedSignature.trim());
      } catch {
        setSubmissionError("We couldn’t prepare your signature. Try again or switch signature methods.");
        return;
      }
      const response = await fetch("/api/stud-agreement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: today.isoDate,
          studName: studName.trim(),
          damOwnerName: damOwnerName.trim(),
          programName: programName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          damName: damName.trim(),
          agreed: true,
          signatureMode,
          typedSignature: signatureMode === "type" ? typedSignature.trim() : "",
          signatureImage,
          companyWebsite
        })
      });
      const payload = await response.json().catch(() => ({}));
      // A signed PDF remains downloadable if SMTP accepted only one or neither copy.
      if (!payload.pdfBase64 || (!response.ok && response.status !== 502)) {
        throw new Error(payload.message || "Unable to sign right now. Please call or text us.");
      }
      if (!payload?.agreementId || !payload.pdfBase64 || !payload.signerEmail) {
        setSubmissionError("We couldn’t confirm your signed agreement. Please call or text us before signing again.");
        return;
      }
      setResult(payload);
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    } catch (submitError) {
      setSubmissionError(submitError.message || "Unable to sign right now. Please call or text us.");
    } finally {
      submissionInFlight.current = false;
      setBusy(false);
    }
  };

  if (result) {
    return (
      <section className="stud-agreement-page form-shell">
        <div>
          <p className="eyebrow">Stud agreement signed</p>
          <h1>Your signed agreement is ready</h1>
          <p className="lead" role={result.delivery?.client && result.delivery?.owner ? "status" : "alert"}>
            {result.message}
          </p>
          <dl className="stud-agreement-confirm">
            <div>
              <dt>Agreement ID</dt>
              <dd>{result.agreementId}</dd>
            </div>
            <div>
              <dt>Signed</dt>
              <dd>{result.signedAtCt}</dd>
            </div>
            <div>
              <dt>Stud Dog</dt>
              <dd>{result.studName}</dd>
            </div>
            <div>
              <dt>Dam</dt>
              <dd>{result.damName}</dd>
            </div>
            <div>
              <dt>Dam Owner</dt>
              <dd>{result.damOwnerName}</dd>
            </div>
          </dl>
          <button type="button" className="button primary" onClick={downloadPdf}>
            Download Signed PDF
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="stud-agreement-page form-shell">
      <div>
        <p className="eyebrow">Red Ranch Dogs</p>
        <h1>{studName ? `Stud Agreement for ${studName}` : "Stud Agreement"}</h1>
        <p className="lead">
          Read every section, then sign below. This page is for approved breeding programs completing a Red Ranch Dogs stud agreement.
        </p>

        <AgreementDocument fields={fields} />

        <form className="lead-form stud-agreement-form" onSubmit={onSubmit} onChange={() => setValidationError("")} aria-busy={busy} noValidate>
          <h2>Sign this agreement</h2>
          <label className="form-honeypot" aria-hidden="true">
            Company website
            <input
              name="companyWebsite"
              tabIndex="-1"
              autoComplete="off"
              value={companyWebsite}
              onChange={(event) => setCompanyWebsite(event.target.value)}
            />
          </label>
          <div className="field-grid">
            <label>
              Date
              <input name="date" value={today.longDate} readOnly />
            </label>
            <label htmlFor="agreement-stud">
              Stud Dog Name
              {presetStud && !customStud ? (
                <input id="agreement-stud" name="studName" value={studName} onChange={(event) => setStudName(event.target.value)} required />
              ) : (
                <select
                  id="agreement-stud"
                  name="studSelect"
                  value={customStud ? "other" : studName}
                  onChange={(event) => {
                    if (event.target.value === "other") {
                      setCustomStud(true);
                      setStudName("");
                      return;
                    }
                    setCustomStud(false);
                    setStudName(event.target.value);
                  }}
                  required={!customStud}
                >
                  <option value="">Select a stud</option>
                  {studOptions.map((stud) => (
                    <option key={stud.slug} value={stud.name}>
                      {stud.name}
                    </option>
                  ))}
                  <option value="other">Enter another stud name</option>
                </select>
              )}
            </label>
            {customStud && (
              <label>
                Other stud dog name
                <input name="studName" value={studName} onChange={(event) => setStudName(event.target.value)} required />
              </label>
            )}
            <label>
              Dam Owner Full Name
              <input name="damOwnerName" autoComplete="name" value={damOwnerName} onChange={(event) => setDamOwnerName(event.target.value)} required />
            </label>
            <label>
              Program / Kennel Name
              <input name="programName" autoComplete="organization" value={programName} onChange={(event) => setProgramName(event.target.value)} />
            </label>
            <label>
              Email Address
              <input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <label>
              Phone Number
              <input name="phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required />
            </label>
            <label className="full">
              Dam{"\u2019"}s Name
              <input name="damName" value={damName} onChange={(event) => setDamName(event.target.value)} required />
            </label>
          </div>

          <label className="checkbox-line stud-agreement-agree">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} required />
            <span>{AGREEMENT_CHECKBOX_LABEL}</span>
          </label>

          <fieldset className="stud-agreement-signature" disabled={busy}>
            <legend>Signature</legend>
            <div className="stud-agreement-mode" role="group" aria-label="Signature method">
              <button
                type="button"
                aria-pressed={signatureMode === "draw"}
                className="button secondary"
                onClick={() => chooseMethod("draw")}
              >
                Draw
              </button>
              <button
                type="button"
                aria-pressed={signatureMode === "type"}
                className="button secondary"
                onClick={() => chooseMethod("type")}
              >
                Type
              </button>
            </div>
            {signatureMode === "draw" ? (
              <SignaturePad canvasRef={canvasRef} onStrokeChange={(drawn) => {
                setHasDrawnSignature(drawn);
                if (drawn) setValidationError("");
              }} />
            ) : (
              <label>
                Type your full name
                <input
                  name="typedSignature"
                  value={typedSignature}
                  onChange={(event) => setTypedSignature(event.target.value)}
                  autoComplete="name"
                />
                <span className="stud-agreement-typed-preview" aria-hidden="true">
                  {typedSignature || "Your signature"}
                </span>
              </label>
            )}
          </fieldset>

          {error && (
            <p ref={errorRef} tabIndex={-1} className="form-status error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="button primary" disabled={busy || !hasSignature}>
            {busy ? "Signing..." : "Sign Agreement"}
          </button>
        </form>
      </div>
    </section>
  );
}
