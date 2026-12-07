"use client";

import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import { Video, Mic, MonitorPlay, Square, Scissors, FileAudio, Film, Camera, Radio, RefreshCw } from "lucide-react";
import type { PdfTool } from "@/lib/pdfTools";
import { ToolChrome, ToolDropZone } from "./ToolChrome";
import { ActionPanel } from "./ActionPanel";
import type { ProcessedOutput } from "@/hooks/useToolProcessor";

function encodeWavFromAudioBuffer(buffer: AudioBuffer, bits: 16 | 24 = 16): Blob {
  const numCh = buffer.numberOfChannels;
  const rate = buffer.sampleRate;
  const len = buffer.length;
  const bytesPerSample = bits / 8;
  const dataSize = len * numCh * bytesPerSample;
  const out = new ArrayBuffer(44 + dataSize);
  const v = new DataView(out);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  v.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * numCh * bytesPerSample, true);
  v.setUint16(32, numCh * bytesPerSample, true);
  v.setUint16(34, bits, true);
  writeStr(36, "data");
  v.setUint32(40, dataSize, true);

  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      if (bits === 16) {
        v.setInt16(off, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      } else {
        const val = Math.round(sample < 0 ? sample * 0x800000 : sample * 0x7fffff);
        v.setUint8(off, val & 0xff);
        v.setUint8(off + 1, (val >> 8) & 0xff);
        v.setUint8(off + 2, (val >> 16) & 0xff);
      }
      off += bytesPerSample;
    }
  }
  return new Blob([out], { type: "audio/wav" });
}

export function MediaCaptureUI({ tool }: { tool: PdfTool }) {
  const engine = tool.engineSlug || tool.slug;
  const recMode = (tool.preset?.mode as string) || "screen";
  const videoTabInit = (tool.preset?.tab as string) || "gif";
  const audioTabInit = (tool.preset?.tab as string) || "trim";

  const [output, setOutput] = useState<ProcessedOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Recorder Studio
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [includeMic, setIncludeMic] = useState(true);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  // Video Studio
  const [videoTab, setVideoTab] = useState(videoTabInit);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<{ w: number; h: number; dur: number } | null>(null);
  const [gifStart, setGifStart] = useState(0);
  const [gifEnd, setGifEnd] = useState(5);
  const [gifFps, setGifFps] = useState(10);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [muteAudio, setMuteAudio] = useState(false);
  const [speedRate, setSpeedRate] = useState(1);
  const [frameCount, setFrameCount] = useState(6);
  const vidElRef = useRef<HTMLVideoElement>(null);

  // Audio Studio
  const [audioTab, setAudioTab] = useState(audioTabInit);
  const [audioFiles, setAudioFiles] = useState<File[]>([]);
  const [audioBuf, setAudioBuf] = useState<AudioBuffer | null>(null);
  const [trimA, setTrimA] = useState(0);
  const [trimB, setTrimB] = useState(10);
  const [gainPct, setGainPct] = useState(100);
  const [fadeSec, setFadeSec] = useState(0.5);
  const [fxSpeed, setFxSpeed] = useState(1);
  const [doNormalize, setDoNormalize] = useState(false);
  const [doReverse, setDoReverse] = useState(false);
  const [doMono, setDoMono] = useState(false);
  const [stripSilence, setStripSilence] = useState(false);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  // Tone Studio
  const [toneMode, setToneMode] = useState<"tone" | "noise" | "binaural" | "metronome">("tone");
  const [toneHz, setToneHz] = useState(440);
  const [binauralOffset, setBinauralOffset] = useState(10);
  const [bpm, setBpm] = useState(120);
  const [playingTone, setPlayingTone] = useState(false);
  const toneCtxRef = useRef<AudioContext | null>(null);
  const metroTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (metroTimerRef.current) clearInterval(metroTimerRef.current);
      toneCtxRef.current?.close().catch(() => {});
    };
  }, [videoUrl]);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  // RECORDER HANDLERS
  const startRecording = async () => {
    setError(null);
    setRecSeconds(0);
    try {
      let mainStream: MediaStream;
      if (recMode === "screen") {
        mainStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        if (includeMic) {
          try {
            const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            const ctx = new AudioContext();
            const dest = ctx.createMediaStreamDestination();
            if (mainStream.getAudioTracks().length) ctx.createMediaStreamSource(new MediaStream(mainStream.getAudioTracks())).connect(dest);
            ctx.createMediaStreamSource(mic).connect(dest);
            mainStream = new MediaStream([...mainStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
          } catch {}
        }
      } else if (recMode === "webcam") {
        mainStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: includeMic });
      } else {
        mainStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      streamRef.current = mainStream;
      if (previewVideoRef.current && recMode !== "voice") {
        previewVideoRef.current.srcObject = mainStream;
        previewVideoRef.current.play().catch(() => {});
      }

      const chunks: Blob[] = [];
      const mr = new MediaRecorder(mainStream);
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      mr.onstop = () => {
        const mime = mr.mimeType || (recMode === "voice" ? "audio/webm" : "video/webm");
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunks, { type: mime });
        streamRef.current?.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setOutput({
          blob,
          filename: `${recMode}-recording-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`,
          mimeType: mime,
          inputBytes: blob.size,
          outputBytes: blob.size,
        });
      };
      mediaRecRef.current = mr;
      mr.start(500);
      setRecording(true);
    } catch (e) {
      setError((e as Error).message || "Permission denied or capture device unavailable.");
    }
  };

  const stopRecording = () => {
    mediaRecRef.current?.stop();
  };

  const snapWebcamPhoto = () => {
    const v = previewVideoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((blob) => {
      if (blob) {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setOutput({ blob, filename: "webcam-photo.png", mimeType: "image/png", inputBytes: blob.size, outputBytes: blob.size });
      }
      c.width = 0;
      c.height = 0;
    }, "image/png");
  };

  // VIDEO STUDIO HANDLERS
  const onPickVideo = (f: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const u = URL.createObjectURL(f);
    setVideoFile(f);
    setVideoUrl(u);
    setOutput(null);
    setError(null);
  };

  const runVideoToGif = async () => {
    const v = vidElRef.current;
    if (!v || !videoFile) return;
    setBusy(true);
    setError(null);
    try {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
      const dur = Math.max(0.5, Math.min(12, gifEnd - gifStart));
      const step = 1 / gifFps;
      const w = Math.min(480, v.videoWidth || 480);
      const h = Math.round(((v.videoHeight || 360) * w) / (v.videoWidth || 480));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      const gif = GIFEncoder();

      for (let t = gifStart; t <= gifStart + dur; t += step) {
        v.currentTime = t;
        await new Promise<void>((res) => { v.onseeked = () => res(); });
        ctx.drawImage(v, 0, 0, w, h);
        const rgba = ctx.getImageData(0, 0, w, h).data;
        const pal = quantize(rgba, 256);
        const idx = applyPalette(rgba, pal);
        gif.writeFrame(idx, w, h, { palette: pal, delay: Math.round(step * 1000) });
      }
      c.width = 0;
      c.height = 0;
      gif.finish();
      const bytes = gif.bytes();
      const blob = new Blob([bytes as BlobPart], { type: "image/gif" });
      setOutput({ blob, filename: `${videoFile.name.replace(/\.\w+$/, "")}.gif`, mimeType: "image/gif", inputBytes: videoFile.size, outputBytes: blob.size });
    } catch (e) {
      setError((e as Error).message || "Failed to generate GIF from video.");
    } finally {
      setBusy(false);
    }
  };

  const extractVideoFramesZip = async () => {
    const v = vidElRef.current;
    if (!v || !videoFile) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      const dur = v.duration || 5;
      const n = Math.max(1, Math.min(24, frameCount));
      const c = document.createElement("canvas");
      c.width = v.videoWidth || 1280;
      c.height = v.videoHeight || 720;
      const ctx = c.getContext("2d")!;

      for (let i = 0; i < n; i++) {
        v.currentTime = (dur * i) / Math.max(1, n - 1);
        await new Promise<void>((res) => { v.onseeked = () => res(); });
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const b = await new Promise<Blob>((res) => c.toBlob((bl) => res(bl!), "image/png"));
        zip.file(`frame-${String(i + 1).padStart(2, "0")}.png`, b);
      }
      c.width = 0;
      c.height = 0;
      const blob = await zip.generateAsync({ type: "blob" });
      setOutput({ blob, filename: `video-frames-${n}.zip`, mimeType: "application/zip", inputBytes: videoFile.size, outputBytes: blob.size });
    } finally {
      setBusy(false);
    }
  };

  const runVideoReencode = async () => {
    const v = vidElRef.current;
    if (!v || !videoFile) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const capFn = (v as any).captureStream || (v as any).mozCaptureStream;
    if (!capFn) {
      setError("This browser does not support video captureStream re-encoding. Try Chrome or Edge desktop.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      v.muted = muteAudio;
      v.playbackRate = speedRate;
      v.currentTime = trimStart;
      await new Promise<void>((res) => { v.onseeked = () => res(); });
      const stream: MediaStream = capFn.call(v);
      if (muteAudio) stream.getAudioTracks().forEach((t) => stream.removeTrack(t));
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream, { videoBitsPerSecond: 1_200_000 });
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      const done = new Promise<Blob>((res) => { mr.onstop = () => res(new Blob(chunks, { type: "video/webm" })); });
      mr.start(250);
      await v.play();

      await new Promise<void>((res) => {
        const check = () => {
          if (v.currentTime >= trimEnd || v.ended) {
            v.pause();
            res();
          } else {
            requestAnimationFrame(check);
          }
        };
        requestAnimationFrame(check);
      });
      mr.stop();
      const blob = await done;
      setOutput({ blob, filename: `trimmed-${videoFile.name.replace(/\.\w+$/, "")}.webm`, mimeType: "video/webm", inputBytes: videoFile.size, outputBytes: blob.size });
    } catch (e) {
      setError((e as Error).message || "Re-encoding failed.");
    } finally {
      setBusy(false);
    }
  };

  // AUDIO STUDIO HANDLERS
  const onPickAudioFiles = async (incoming: File[]) => {
    setError(null);
    setOutput(null);
    setAudioFiles(incoming);
    setBusy(true);
    try {
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(await incoming[0].arrayBuffer());
      await ctx.close();
      setAudioBuf(decoded);
      setTrimA(0);
      setTrimB(Number(decoded.duration.toFixed(2)));
    } catch {
      setError("Could not decode audio track from this file.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const c = waveCanvasRef.current;
    if (!c || !audioBuf) return;
    const ctx = c.getContext("2d")!;
    const w = c.width, h = c.height;
    ctx.fillStyle = "#0f1015";
    ctx.fillRect(0, 0, w, h);
    const data = audioBuf.getChannelData(0);
    const step = Math.ceil(data.length / w);
    ctx.fillStyle = "#34d399";
    for (let x = 0; x < w; x++) {
      let min = 1, max = -1;
      for (let j = 0; j < step; j++) {
        const d = data[x * step + j] || 0;
        if (d < min) min = d;
        if (d > max) max = d;
      }
      ctx.fillRect(x, ((1 + min) * h) / 2, 1, Math.max(1, ((max - min) * h) / 2));
    }
  }, [audioBuf]);

  const runAudioProcess = async () => {
    if (audioFiles.length === 0 || !audioBuf) return;
    setBusy(true);
    setError(null);
    try {
      const ctx = new AudioContext();
      if (audioTab === "join" && audioFiles.length > 1) {
        const buffers = await Promise.all(audioFiles.map(async (f) => ctx.decodeAudioData(await f.arrayBuffer())));
        const rate = buffers[0].sampleRate;
        const ch = Math.max(...buffers.map((b) => b.numberOfChannels));
        const totalLen = buffers.reduce((s, b) => s + b.length, 0);
        const outBuf = ctx.createBuffer(ch, totalLen, rate);
        let offset = 0;
        for (const b of buffers) {
          for (let c = 0; c < ch; c++) {
            const src = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
            outBuf.getChannelData(c).set(src, offset);
          }
          offset += b.length;
        }
        await ctx.close();
        const blob = encodeWavFromAudioBuffer(outBuf, 16);
        setOutput({ blob, filename: "joined-audio.wav", mimeType: "audio/wav", inputBytes: audioFiles.reduce((s, f) => s + f.size, 0), outputBytes: blob.size });
        return;
      }

      const rate = audioBuf.sampleRate;
      const startSample = Math.max(0, Math.floor(trimA * rate));
      const endSample = Math.min(audioBuf.length, Math.floor(trimB * rate));
      const sliceLen = Math.max(1, endSample - startSample);
      const numCh = doMono ? 1 : audioBuf.numberOfChannels;
      const rawSlices: Float32Array[] = [];

      for (let ch = 0; ch < numCh; ch++) {
        const src = audioBuf.getChannelData(ch);
        let arr = new Float32Array(sliceLen);
        if (doMono && audioBuf.numberOfChannels > 1) {
          const ch0 = audioBuf.getChannelData(0), ch1 = audioBuf.getChannelData(1);
          for (let i = 0; i < sliceLen; i++) arr[i] = 0.5 * (ch0[startSample + i] + ch1[startSample + i]);
        } else {
          arr.set(src.slice(startSample, endSample));
        }
        if (doReverse) arr.reverse();
        if (stripSilence) {
          const thresh = 0.015;
          let first = 0, last = arr.length - 1;
          while (first < last && Math.abs(arr[first]) < thresh) first++;
          while (last > first && Math.abs(arr[last]) < thresh) last--;
          arr = arr.slice(first, last + 1);
        }
        rawSlices.push(arr);
      }

      const finalLen = rawSlices[0].length;
      const resampledLen = Math.max(1, Math.round(finalLen / fxSpeed));
      const outBuf = ctx.createBuffer(numCh, resampledLen, rate);
      let peak = 0.0001;
      for (let ch = 0; ch < numCh; ch++) {
        const dst = outBuf.getChannelData(ch);
        const src = rawSlices[ch];
        for (let i = 0; i < resampledLen; i++) {
          const val = src[Math.min(src.length - 1, Math.floor(i * fxSpeed))] * (gainPct / 100);
          dst[i] = val;
          if (Math.abs(val) > peak) peak = Math.abs(val);
        }
        const fadeSamples = Math.min(Math.floor(resampledLen / 3), Math.floor(fadeSec * rate));
        for (let i = 0; i < fadeSamples; i++) {
          dst[i] *= i / fadeSamples;
          dst[resampledLen - 1 - i] *= i / fadeSamples;
        }
      }
      if (doNormalize && peak > 0) {
        const mult = 0.95 / peak;
        for (let ch = 0; ch < numCh; ch++) {
          const dst = outBuf.getChannelData(ch);
          for (let i = 0; i < dst.length; i++) dst[i] *= mult;
        }
      }
      await ctx.close();
      const blob = encodeWavFromAudioBuffer(outBuf, 16);
      setOutput({ blob, filename: `${audioFiles[0].name.replace(/\.\w+$/, "")}.wav`, mimeType: "audio/wav", inputBytes: audioFiles[0].size, outputBytes: blob.size });
    } finally {
      setBusy(false);
    }
  };

  // TONE STUDIO HANDLER
  const toggleTone = () => {
    if (playingTone) {
      if (metroTimerRef.current) clearInterval(metroTimerRef.current);
      toneCtxRef.current?.close().catch(() => {});
      toneCtxRef.current = null;
      setPlayingTone(false);
      return;
    }
    const ctx = new AudioContext();
    toneCtxRef.current = ctx;
    if (toneMode === "tone") {
      const osc = ctx.createOscillator();
      osc.frequency.value = toneHz;
      const g = ctx.createGain();
      g.gain.value = 0.15;
      osc.connect(g).connect(ctx.destination);
      osc.start();
    } else if (toneMode === "binaural") {
      const merger = ctx.createChannelMerger(2);
      const oL = ctx.createOscillator(); oL.frequency.value = toneHz;
      const oR = ctx.createOscillator(); oR.frequency.value = toneHz + binauralOffset;
      const g = ctx.createGain(); g.gain.value = 0.12;
      oL.connect(merger, 0, 0);
      oR.connect(merger, 0, 1);
      merger.connect(g).connect(ctx.destination);
      oL.start(); oR.start();
    } else if (toneMode === "noise") {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        data[i] = last * 1.8;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(ctx.destination);
      src.start();
    } else {
      const click = () => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = 1000;
        g.gain.setValueAtTime(0.3, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
        o.connect(g).connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + 0.07);
      };
      click();
      metroTimerRef.current = setInterval(click, Math.round(60000 / Math.max(30, bpm)));
    }
    setPlayingTone(true);
  };

  return (
    <ToolChrome tool={tool}>
      <div className="card-brutalist p-6 space-y-6">
        {output ? (
          <ActionPanel output={output} onReset={() => { setOutput(null); setVideoFile(null); setAudioFiles([]); setAudioBuf(null); }} />
        ) : engine === "recorder-studio" ? (
          <div className="space-y-5">
            {error && <p className="text-sm text-rose-600 font-semibold">{error}</p>}
            <div className="flex flex-wrap gap-3 items-center">
              {!recording ? (
                <button onClick={startRecording} className="btn-brutalist">
                  {recMode === "voice" ? <Mic className="w-4 h-4" /> : recMode === "webcam" ? <Video className="w-4 h-4" /> : <MonitorPlay className="w-4 h-4" />}
                  Start {recMode === "screen" ? "Screen Recording" : recMode === "webcam" ? "Camera Recording" : "Voice Recording"}
                </button>
              ) : (
                <>
                  <button onClick={stopRecording} className="px-5 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm flex items-center gap-2">
                    <Square className="w-4 h-4 fill-white" /> Stop ({Math.floor(recSeconds / 60)}:{String(recSeconds % 60).padStart(2, "0")})
                  </button>
                  {recMode === "webcam" && (
                    <button onClick={snapWebcamPhoto} className="btn-brutalist"><Camera className="w-4 h-4" /> Snap Photo PNG</button>
                  )}
                </>
              )}
              {recMode !== "voice" && !recording && (
                <label className="text-xs font-semibold flex items-center gap-2">
                  <input type="checkbox" checked={includeMic} onChange={(e) => setIncludeMic(e.target.checked)} /> Include Microphone Audio
                </label>
              )}
            </div>
            {recMode !== "voice" && (
              <video ref={previewVideoRef} muted playsInline className="w-full max-w-2xl rounded-2xl border border-hairline bg-[#0f1015] max-h-96" />
            )}
          </div>
        ) : engine === "video-studio" ? (
          !videoFile ? (
            <ToolDropZone accept="video/*" label="Drop MP4 / WebM video here" sublabel="Converted & inspected locally in-browser" onFile={onPickVideo} />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-hairline pb-3">
                <div className="flex gap-2">
                  {(["gif", "frames", "trim"] as const).map((t) => (
                    <button key={t} onClick={() => setVideoTab(t)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase ${videoTab === t ? "bg-ink text-white" : "bg-white border"}`}>{t}</button>
                  ))}
                </div>
                <button onClick={() => setVideoFile(null)} className="btn-brutalist-ghost text-xs py-1.5 px-3"><RefreshCw className="w-3.5 h-3.5" /> Another Video</button>
              </div>
              {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
              <video
                ref={vidElRef}
                src={videoUrl || undefined}
                controls
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setVideoMeta({ w: v.videoWidth, h: v.videoHeight, dur: v.duration });
                  setGifEnd(Math.min(5, Number(v.duration.toFixed(1))));
                  setTrimEnd(Number(v.duration.toFixed(1)));
                }}
                className="w-full max-w-2xl rounded-2xl bg-black max-h-80"
              />
              {videoMeta && <p className="text-xs text-on-surface-variant">{videoMeta.w}×{videoMeta.h} px · {videoMeta.dur.toFixed(1)}s</p>}

              {videoTab === "gif" && (
                <div className="space-y-4">
                  <div className="grid sm:grid-cols-3 gap-3 max-w-xl">
                    <label className="text-xs font-bold">Start (s) <input type="number" step="0.5" min="0" value={gifStart} onChange={(e) => setGifStart(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                    <label className="text-xs font-bold">End (s) <input type="number" step="0.5" min="0.5" value={gifEnd} onChange={(e) => setGifEnd(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                    <label className="text-xs font-bold">FPS <input type="number" min="2" max="15" value={gifFps} onChange={(e) => setGifFps(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                  </div>
                  <button disabled={busy} onClick={runVideoToGif} className="btn-brutalist"><Film className="w-4 h-4" /> {busy ? "Rendering GIF…" : "Convert Clip to GIF"}</button>
                </div>
              )}
              {videoTab === "frames" && (
                <div className="space-y-4">
                  <label className="text-xs font-bold block max-w-xs">Number of Frames (1–24) <input type="number" min="1" max="24" value={frameCount} onChange={(e) => setFrameCount(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                  <button disabled={busy} onClick={extractVideoFramesZip} className="btn-brutalist"><Camera className="w-4 h-4" /> {busy ? "Extracting Frames…" : "Extract Frames → ZIP"}</button>
                </div>
              )}
              {videoTab === "trim" && (
                <div className="space-y-4">
                  <div className="grid sm:grid-cols-3 gap-3 max-w-xl">
                    <label className="text-xs font-bold">Start (s) <input type="number" step="0.5" min="0" value={trimStart} onChange={(e) => setTrimStart(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                    <label className="text-xs font-bold">End (s) <input type="number" step="0.5" min="0.5" value={trimEnd} onChange={(e) => setTrimEnd(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                    <label className="text-xs font-bold">Speed ({speedRate}×) <input type="range" min="0.5" max="2" step="0.25" value={speedRate} onChange={(e) => setSpeedRate(Number(e.target.value))} className="w-full mt-2" /></label>
                  </div>
                  <label className="text-xs font-semibold flex items-center gap-2"><input type="checkbox" checked={muteAudio} onChange={(e) => setMuteAudio(e.target.checked)} /> Mute Audio Track</label>
                  <button disabled={busy} onClick={runVideoReencode} className="btn-brutalist"><Scissors className="w-4 h-4" /> {busy ? "Recording Trim in Realtime…" : "Trim & Compress to WebM"}</button>
                </div>
              )}
            </div>
          )
        ) : engine === "audio-studio" ? (
          audioFiles.length === 0 ? (
            <ToolDropZone multiple accept="audio/*,video/*" label="Drop audio or video file(s)" sublabel="Decodes locally via Web Audio API → exports lossless WAV" onFilesSelected={onPickAudioFiles} />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-hairline pb-3">
                <div className="flex gap-2">
                  {(["trim", "convert", "join", "fx"] as const).map((t) => (
                    <button key={t} onClick={() => setAudioTab(t)} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase ${audioTab === t ? "bg-ink text-white" : "bg-white border"}`}>{t}</button>
                  ))}
                </div>
                <button onClick={() => { setAudioFiles([]); setAudioBuf(null); }} className="btn-brutalist-ghost text-xs py-1.5 px-3">Change Audio</button>
              </div>
              {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
              {audioBuf && (
                <>
                  <p className="text-xs font-semibold">{audioFiles[0].name} · {audioBuf.duration.toFixed(2)}s · {audioBuf.sampleRate} Hz · {audioBuf.numberOfChannels}ch</p>
                  <canvas ref={waveCanvasRef} width={760} height={100} className="w-full h-24 rounded-xl border border-hairline" />
                  <div className="grid sm:grid-cols-4 gap-3">
                    <label className="text-xs font-bold">Start (s) <input type="number" step="0.1" min="0" value={trimA} onChange={(e) => setTrimA(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                    <label className="text-xs font-bold">End (s) <input type="number" step="0.1" max={audioBuf.duration} value={trimB} onChange={(e) => setTrimB(Number(e.target.value))} className="w-full h-9 px-2 bg-white border rounded-lg mt-1" /></label>
                    <label className="text-xs font-bold">Volume ({gainPct}%) <input type="range" min="10" max="200" value={gainPct} onChange={(e) => setGainPct(Number(e.target.value))} className="w-full mt-2" /></label>
                    <label className="text-xs font-bold">Speed ({fxSpeed}×) <input type="range" min="0.5" max="2" step="0.1" value={fxSpeed} onChange={(e) => setFxSpeed(Number(e.target.value))} className="w-full mt-2" /></label>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-semibold">
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={doNormalize} onChange={(e) => setDoNormalize(e.target.checked)} /> Normalize</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={stripSilence} onChange={(e) => setStripSilence(e.target.checked)} /> Trim Leading/Trailing Silence</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={doReverse} onChange={(e) => setDoReverse(e.target.checked)} /> Reverse</label>
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={doMono} onChange={(e) => setDoMono(e.target.checked)} /> Mix to Mono</label>
                    <label className="flex items-center gap-1.5">Fade (s) <input type="number" step="0.1" min="0" max="5" value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} className="w-14 h-7 px-1 border rounded" /></label>
                  </div>
                </>
              )}
              <button disabled={busy} onClick={runAudioProcess} className="btn-brutalist"><FileAudio className="w-4 h-4" /> {busy ? "Processing…" : "Export Lossless WAV & Share"}</button>
            </div>
          )
        ) : (
          /* TONE / NOISE / METRONOME */
          <div className="space-y-5 max-w-lg">
            <div className="flex gap-2">
              {(["tone", "noise", "binaural", "metronome"] as const).map((m) => (
                <button key={m} onClick={() => { if (playingTone) toggleTone(); setToneMode(m); }} className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize ${toneMode === m ? "bg-ink text-white" : "bg-white border"}`}>{m}</button>
              ))}
            </div>
            {(toneMode === "tone" || toneMode === "binaural") && (
              <label className="text-xs font-bold block">Frequency ({toneHz} Hz) <input type="range" min="100" max="2000" value={toneHz} onChange={(e) => setToneHz(Number(e.target.value))} className="w-full accent-[#111]" /></label>
            )}
            {toneMode === "binaural" && (
              <label className="text-xs font-bold block">Beat Offset ({binauralOffset} Hz) <input type="range" min="1" max="40" value={binauralOffset} onChange={(e) => setBinauralOffset(Number(e.target.value))} className="w-full accent-[#111]" /></label>
            )}
            {toneMode === "metronome" && (
              <label className="text-xs font-bold block">Tempo ({bpm} BPM) <input type="range" min="40" max="220" value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="w-full accent-[#111]" /></label>
            )}
            <button onClick={toggleTone} className="btn-brutalist"><Radio className="w-4 h-4" /> {playingTone ? "Stop Audio" : "Play Generator"}</button>
          </div>
        )}
      </div>
    </ToolChrome>
  );
}
