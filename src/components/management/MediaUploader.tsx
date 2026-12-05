"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Upload, UploadCloud, LockKeyhole, X, Check, AlertCircle } from "lucide-react";
import { mediaUploadAccept, validateUploadFile, type MediaSection, type UploadAvailability } from "@/lib/media-upload-policy";
import { adminApi } from "./api";
import s from "./AdminPanel.module.css";

export default function MediaUploader<T>({ kind, uploaded, section = "projects" }: { kind?: "image" | "video"; section?: MediaSection; uploaded: (asset: T) => void }) {
  const [availability, setAvailability] = useState<UploadAvailability | null>(null), [chosen, setChosen] = useState<{ file: File; url: string } | null>(null);
  const [message, setMessage] = useState(""), [error, setError] = useState(false), [previewFailed, setPreviewFailed] = useState(false), [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<"idle" | "sending" | "processing">("idle"), [progress, setProgress] = useState(0);
  const input = useRef<HTMLInputElement>(null), request = useRef<XMLHttpRequest | null>(null);
  const busy = phase !== "idle";
  useEffect(() => {
    let active = true;
    const refresh = () => adminApi<UploadAvailability>("media/uploads").then(result => { if (active) setAvailability(result); }).catch(() => { if (active) setAvailability({ enabled: false, message: "Storage availability could not be checked. Please retry shortly.", imageBytes: 0, videoBytes: 0 }); });
    void refresh(); const timer = setInterval(() => { void refresh(); }, 20_000);
    return () => { active = false; clearInterval(timer); request.current?.abort(); };
  }, []);
  useEffect(() => () => { if (chosen) URL.revokeObjectURL(chosen.url); }, [chosen]);
  function choose(files: FileList | File[] | null) {
    if (busy) return;
    setMessage(""); setError(false);
    if (!availability?.enabled) { setError(true); setMessage(availability?.message ?? "Checking storage configuration…"); return; }
    if (!files?.length) return;
    if (files.length !== 1) { setError(true); setMessage("Please upload one file at a time."); return; }
    const file = files[0], invalid = validateUploadFile(file.name, file.type, file.size);
    if (invalid || (kind && !file.type.startsWith(kind + "/"))) { setError(true); setMessage(invalid ?? `Choose an ${kind} file for this position.`); return; }
    setPreviewFailed(false); setChosen({ file, url: URL.createObjectURL(file) }); setProgress(0);
  }
  function drop(event: DragEvent) { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files); }
  async function upload() {
    if (!chosen || busy || previewFailed || !availability?.enabled) return;
    setPhase("sending"); setProgress(0); setError(false); setMessage("");
    try {
      const session = await adminApi<{ csrfToken: string }>("auth/session");
      const result = await new Promise<T>((resolve, reject) => {
        const xhr = new XMLHttpRequest(); request.current = xhr;
        xhr.open("POST", "/api/admin/media/uploads"); xhr.timeout = 240_000;
        xhr.setRequestHeader("X-Media-Section", section); xhr.setRequestHeader("Content-Type", chosen.file.type); xhr.setRequestHeader("X-File-Name", encodeURIComponent(chosen.file.name)); xhr.setRequestHeader("X-CSRF-Token", session.csrfToken);
        xhr.upload.onprogress = event => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
        xhr.upload.onload = () => { setProgress(100); setPhase("processing"); };
        xhr.onload = () => { try { const body = JSON.parse(xhr.responseText); if (xhr.status === 201 && body.success) resolve(body.data); else reject(Error(body.error?.message ?? "Upload failed. Please try again.")); } catch { reject(Error("The server could not finish this upload. Please try again.")); } };
        xhr.onerror = () => reject(Error("The upload connection failed. Check your network and retry."));
        xhr.ontimeout = () => reject(Error("Upload timed out. Try a smaller file or retry."));
        xhr.onabort = () => reject(Error("Upload stopped. Reopen the library to check whether saving had already finished."));
        xhr.send(chosen.file);
      });
      uploaded(result); setChosen(null); setMessage("Uploaded successfully. Select the new media below to use it.");
    } catch (cause) { setError(true); setMessage(cause instanceof Error ? cause.message : "Upload failed."); }
    finally { setPhase("idle"); request.current = null; if (input.current) input.current.value = ""; }
  }
  const accept = kind ? mediaUploadAccept.split(",").filter(type => type.startsWith(kind + "/")).join(",") : mediaUploadAccept;
  return <section className={s.uploadPanel} aria-label="Upload media">
    <input ref={input} type="file" accept={accept} hidden disabled={!availability?.enabled || busy} aria-label="Choose image or video from computer" onChange={event => choose(event.target.files)} />
    <div className={`${s.uploadDrop} ${dragging ? s.uploadDragging : ""}`} aria-disabled={!availability?.enabled || busy} onDragOver={event => { event.preventDefault(); if (availability?.enabled && !busy) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}>
      <span className={s.uploadIcon}>{availability?.enabled ? <UploadCloud size={23} /> : <LockKeyhole size={21} />}</span>
      <div><strong>{availability?.enabled ? "Drop an image or video here" : availability ? "Uploads are disabled" : "Checking storage…"}</strong><p>{availability?.message ?? "Verifying storage access before enabling uploads."}</p><small>JPEG, PNG, WebP, GIF, AVIF · 15 MB · MP4, WebM · 100 MB</small></div>
      <button className={s.secondary} disabled={!availability?.enabled || busy} onClick={() => input.current?.click()}><Upload size={15} />Upload from Computer</button>
    </div>
    {chosen && <div className={s.uploadReview}><div className={s.uploadPreview}>{chosen.file.type.startsWith("image/") ? <Image src={chosen.url} unoptimized alt="Selected upload preview" width={320} height={220} onError={() => { setPreviewFailed(true); setError(true); setMessage("This image cannot be previewed. Choose a valid supported file."); }} /> : <video src={chosen.url} controls preload="metadata" playsInline onError={() => { setPreviewFailed(true); setError(true); setMessage("This video cannot be previewed. Choose a playable MP4 or WebM file."); }} />}</div><div><strong>{chosen.file.name}</strong><p>{(chosen.file.size / 1024 / 1024).toFixed(2)} MB · {chosen.file.type}</p><small>Saved media will be publicly accessible. Website positions change only after you select and save a replacement.</small>{busy ? <div className={s.uploadProgress}><label htmlFor="media-upload-progress">{phase === "sending" ? `Transferring to server · ${progress}%` : "Validating and saving file & database…"}</label><progress id="media-upload-progress" max={100} value={phase === "sending" ? progress : undefined} /></div> : <button className={s.primary} disabled={previewFailed || !availability?.enabled} onClick={upload}><Upload size={15} />Upload file</button>}</div><button className={s.iconButton} aria-label="Remove selected upload" disabled={busy} onClick={() => setChosen(null)}><X size={17} /></button></div>}
    {message && <p className={`${s.notice} ${error ? s.error : ""}`} role={error ? "alert" : "status"}>{error ? <AlertCircle size={16} /> : <Check size={16} />}{message}</p>}
  </section>;
}
