"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { FormError } from "@/components/FormError";
import { drawCardArt, removeAvatar, saveLove, uploadAvatar } from "@/server/actions/avatar";
import type { VfcKit } from "@/domain/jersey";

const VIEW = 288; // cropper size in CSS px
const OUT = 1024; // uploaded JPEG size (the AI keeps a face better with more pixels)

type Source = { img: CanvasImageSource; w: number; h: number };

/** Square cropper: drag to move, slider or wheel to zoom; an oval shows where the face goes. */
function Cropper({ src, onDone, onCancel, busy }: { src: Source; onDone: (b: Blob) => void; onCancel: () => void; busy: boolean }) {
  const t = useTranslations("avatar");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const geometry = useCallback(
    (z: number, o: { x: number; y: number }) => {
      const scale = (VIEW / Math.min(src.w, src.h)) * z;
      const dw = src.w * scale;
      const dh = src.h * scale;
      // keep the image covering the square
      const maxX = (dw - VIEW) / 2;
      const maxY = (dh - VIEW) / 2;
      const ox = Math.max(-maxX, Math.min(maxX, o.x));
      const oy = Math.max(-maxY, Math.min(maxY, o.y));
      return { scale, left: (VIEW - dw) / 2 + ox, top: (VIEW - dh) / 2 + oy, dw, dh, ox, oy };
    },
    [src],
  );

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = VIEW * dpr;
    c.height = VIEW * dpr;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = geometry(zoom, off);
    ctx.clearRect(0, 0, VIEW, VIEW);
    ctx.drawImage(src.img, g.left, g.top, g.dw, g.dh);
    // dim outside the face oval
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.beginPath();
    ctx.rect(0, 0, VIEW, VIEW);
    ctx.ellipse(VIEW / 2, VIEW * 0.47, VIEW * 0.34, VIEW * 0.42, 0, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.ellipse(VIEW / 2, VIEW * 0.47, VIEW * 0.34, VIEW * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }, [src, zoom, off, geometry]);

  const exportBlob = () => {
    const g = geometry(zoom, off);
    const out = document.createElement("canvas");
    out.width = OUT;
    out.height = OUT;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(src.img, -g.left / g.scale, -g.top / g.scale, VIEW / g.scale, VIEW / g.scale, 0, 0, OUT, OUT);
    out.toBlob((b) => b && onDone(b), "image/jpeg", 0.9);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">{t("cropHint")}</p>
      <canvas
        ref={canvas}
        style={{ width: VIEW, height: VIEW }}
        className="cursor-grab touch-none rounded-xl bg-slate-200 active:cursor-grabbing"
        aria-label={t("cropArea")}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const g = geometry(zoom, { x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y });
          setOff({ x: g.ox, y: g.oy });
        }}
        onPointerUp={() => (drag.current = null)}
        onWheel={(e) => setZoom((z) => Math.max(1, Math.min(4, z - e.deltaY * 0.002)))}
      />
      <label className="flex max-w-[18rem] items-center gap-2 text-sm">
        <span>{t("zoom")}</span>
        <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-pitch-700" />
      </label>
      <div className="flex gap-2">
        <button type="button" className="btn" disabled={busy} onClick={exportBlob}>
          {t("usePhoto")}
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

/** Live camera (front camera on phones, webcam on computers). */
function Camera({ onShot, onCancel }: { onShot: (s: Source) => void; onCancel: () => void }) {
  const t = useTranslations("avatar");
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      })
      .catch(() => setFailed(true));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    // store it like the mirror image the person saw
    const ctx = c.getContext("2d")!;
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    onShot({ img: c, w: c.width, h: c.height });
  };

  return (
    <div className="space-y-3">
      {failed ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("cameraFailed")}</p>
      ) : (
        <video ref={video} playsInline muted className="aspect-square w-72 -scale-x-100 rounded-xl bg-black object-cover" />
      )}
      <div className="flex gap-2">
        {!failed && (
          <button type="button" className="btn" onClick={shoot}>
            📸 {t("shoot")}
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={onCancel}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}

export function AvatarEditor({
  hasPhoto,
  hasArt,
  loveText,
  kit: initialKit,
  jerseyLabel,
  aiImage,
  artQuota,
}: {
  /** AI portraits left this week. */
  artQuota: { left: number; limit: number };
  hasPhoto: boolean;
  hasArt: boolean;
  loveText: string;
  kit: VfcKit;
  /** Label of the jersey found for loveText, null = VFC kit. */
  jerseyLabel: string | null;
  aiImage: boolean;
}) {
  const t = useTranslations("avatar");
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"idle" | "camera" | "crop">("idle");
  const [src, setSrc] = useState<Source | null>(null);
  const [text, setText] = useState(loveText);
  const [kit, setKit] = useState<VfcKit>(initialKit);
  const [pending, start] = useTransition();
  const [drawingArt, setDrawingArt] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();

  const openFile = async (f: File | undefined) => {
    if (!f) return;
    setError(undefined);
    try {
      const bmp = await createImageBitmap(f);
      setSrc({ img: bmp, w: bmp.width, h: bmp.height });
      setMode("crop");
    } catch {
      setError("photoInvalid");
    }
  };

  const openCamera = () => {
    setError(undefined);
    if (typeof navigator.mediaDevices?.getUserMedia === "function") setMode("camera");
    else captureInput.current?.click(); // e.g. plain http on a phone: the system camera via the file input
  };

  const upload = (b: Blob) =>
    start(async () => {
      const form = new FormData();
      form.set("photo", new File([b], "avatar.jpg", { type: "image/jpeg" }));
      const res = await uploadAvatar(form);
      setError(res.error);
      if (res.ok) {
        setMode("idle");
        setSrc(null);
        setNote(t("photoSaved"));
        router.refresh();
      }
    });

  const draw = async () => {
    setError(undefined);
    setNote(undefined);
    setDrawingArt(true);
    const res = await drawCardArt();
    setDrawingArt(false);
    setError(res.error);
    if (res.ok) {
      setNote(t("artDone"));
      router.refresh();
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("photoTitle")}</h2>
        <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => void openFile(e.target.files?.[0])} />
        <input ref={captureInput} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => void openFile(e.target.files?.[0])} />
        {mode === "idle" && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>
              🖼️ {t("choose")}
            </button>
            <button type="button" className="btn-secondary" onClick={openCamera}>
              📷 {t("camera")}
            </button>
            {hasPhoto && (
              <button
                type="button"
                className="btn-secondary text-red-700"
                disabled={pending}
                onClick={() =>
                  confirm(t("removeConfirm")) &&
                  start(async () => {
                    await removeAvatar();
                    setNote(undefined);
                    router.refresh();
                  })
                }
              >
                {t("remove")}
              </button>
            )}
          </div>
        )}
        {mode === "camera" && (
          <Camera
            onCancel={() => setMode("idle")}
            onShot={(s) => {
              setSrc(s);
              setMode("crop");
            }}
          />
        )}
        {mode === "crop" && src && <Cropper src={src} busy={pending} onDone={upload} onCancel={() => setMode("idle")} />}
        <p className="text-xs text-slate-500">{t("photoPrivacy")}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("loveTitle")}</h2>
        <label className="block space-y-1">
          <span className="text-sm text-slate-600">{t("loveHint")}</span>
          <input className="input" value={text} maxLength={120} placeholder={t("lovePlaceholder")} onChange={(e) => setText(e.target.value)} />
        </label>
        <fieldset className="space-y-1">
          <legend className="text-sm text-slate-600">{t("kitHint")}</legend>
          <div className="flex gap-2">
            {(["white", "red"] as const).map((k) => (
              <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${kit === k ? "border-pitch-700 bg-pitch-50" : "border-slate-200"}`}>
                <input type="radio" name="kit" className="accent-pitch-700" checked={kit === k} onChange={() => setKit(k)} />
                <span className="flex h-5 w-5 overflow-hidden rounded-full ring-1 ring-black/20" aria-hidden>
                  <span className="w-1/2" style={{ background: k === "white" ? "#ffffff" : "#d7141a" }} />
                  <span className="w-1/2 bg-[#111]" />
                </span>
                {t(`kit_${k}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setNote(undefined);
                const res = await saveLove({ text, kit });
                setError(res.error);
                if (res.ok) {
                  setNote(
                    res.recognized === undefined ? t("kitSaved") : res.recognized ? t("loveFound", { label: res.label ?? "" }) : t("loveUnknown"),
                  );
                  router.refresh();
                }
              })
            }
          >
            {t("saveLove")}
          </button>
          <span className="text-sm text-slate-600">{t("jerseyNow", { label: jerseyLabel ?? t(`kit_${initialKit}`) })}</span>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t("artTitle")}</h2>
        {aiImage ? (
          <>
            <p className="text-sm text-slate-600">{t("artHint")}</p>
            <button type="button" className="btn" disabled={!hasPhoto || drawingArt || pending || artQuota.left === 0} onClick={() => void draw()}>
              {drawingArt ? `⏳ ${t("artDrawing")}` : hasArt ? `✨ ${t("artAgain")}` : `✨ ${t("artDraw")}`}
            </button>
            <p className={`text-xs ${artQuota.left === 0 ? "font-medium text-amber-700" : "text-slate-500"}`}>
              {artQuota.left === 0 ? t("artNoneLeft", { limit: artQuota.limit }) : t("artLeft", { left: artQuota.left, limit: artQuota.limit })}
            </p>
            {!hasPhoto && <p className="text-xs text-slate-500">{t("artNeedsPhoto")}</p>}
          </>
        ) : (
          <p className="text-sm text-slate-600">{t("artOff")}</p>
        )}
      </section>

      {note && <p className="rounded-lg bg-pitch-50 p-3 text-sm text-pitch-800">✓ {note}</p>}
      <FormError code={error} />
    </div>
  );
}
