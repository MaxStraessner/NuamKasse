// Each worklet frame covers 50 ms. Average native samples to 16 kHz, mono, signed PCM.
function pcmFrame(input: Float32Array) {
  const output = new Int16Array(800);
  let start = 0;
  for (let i = 0; i < output.length; i++) {
    const end = Math.round(((i + 1) * input.length) / output.length);
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    output[i] = Math.round(32767 * Math.max(-1, Math.min(1, sum / (end - start))));
    start = end;
  }
  return output;
}

export async function captureVoice(
  signal: AbortSignal,
  onReady: (stop: () => void) => void,
  onLevel: (level: number) => void,
): Promise<Blob> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
    throw new Error("Bitte App über HTTPS in Safari oder Chrome öffnen. · กรุณาเปิดผ่าน HTTPS");
  }
  const context = new AudioContext();
  let stream: MediaStream | undefined;
  let timer: number | undefined;
  function release() {
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== "closed") void context.close();
  }
  signal.addEventListener("abort", release, { once: true });
  try {
    const running = context.resume().catch(() => undefined);
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true, autoGainControl: true },
    });
    signal.throwIfAborted();
    await Promise.all([running, context.audioWorklet.addModule("/voice-capture.js")]);
    signal.throwIfAborted();
    const source = context.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(context, "voice-capture");
    return await new Promise<Blob>((resolve, reject) => {
      const frames: Int16Array[] = [];
      let voiced = 0;
      let silent = 0;
      function finish() {
        if (voiced < 3 || frames.length < 5) {
          reject(new Error("Keine Sprache erkannt. · ไม่ได้ยินเสียงพูด"));
          return;
        }
        resolve(new Blob(frames, { type: "application/octet-stream" }));
      }
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      node.onprocessorerror = () => reject(new Error("Aufnahme fehlgeschlagen. · บันทึกเสียงไม่สำเร็จ"));
      node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        frames.push(pcmFrame(data));
        const rms = Math.sqrt(data.reduce((sum, sample) => sum + sample * sample, 0) / data.length);
        onLevel(Math.min(1, rms * 14));
        if (rms > 0.005) {
          voiced++;
          silent = 0;
        } else {
          silent++;
        }
        // Leave room for a breath between the category and the amount (50 ms per frame).
        if ((voiced >= 5 && silent >= 42) || frames.length >= 280) finish();
      };
      source.connect(node).connect(context.destination);
      timer = window.setTimeout(finish, 14000);
      onReady(finish);
    });
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", release);
    release();
  }
}
