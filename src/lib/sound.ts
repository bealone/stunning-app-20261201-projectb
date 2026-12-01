// أدوات تشغيل أصوات التنبيه — بدون ملفات خارجية (Web Audio API)
// صوت رنين متكرر للمندوب عند وصول طلب، وصوت عالٍ للعميل عند وصول المندوب.

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume();
  }
  return audioCtx;
}

// نغمة واحدة بتردد ومدة معيّنة
function tone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  volume = 0.3,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

// رنين متكرر (يرن حتى يتم إيقافه) — للمندوب عند وصول طلب جديد
export function startRinging(): () => void {
  const ctx = getCtx();
  if (!ctx) return () => {};

  let stopped = false;
  let timer: number | null = null;

  const ringOnce = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    // نغمتان متتاليتان (رنين هاتف)
    tone(ctx, 880, now, 0.35, 0.35);
    tone(ctx, 880, now + 0.5, 0.35, 0.35);
    tone(ctx, 660, now, 0.35, 0.25);
    tone(ctx, 660, now + 0.5, 0.35, 0.25);
  };

  ringOnce();
  timer = window.setInterval(ringOnce, 1600);

  return () => {
    stopped = true;
    if (timer !== null) window.clearInterval(timer);
  };
}

// صوت تنبيه واحد قصير — للعميل عند تغيّر الحالة
export function playChime() {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  tone(ctx, 523.25, now, 0.2, 0.3); // C5
  tone(ctx, 659.25, now + 0.15, 0.25, 0.3); // E5
  tone(ctx, 783.99, now + 0.3, 0.35, 0.3); // G5
}

// صوت عالٍ ومتكرر — للعميل عند وصول المندوب (يرن حتى يتوقف)
export function startLoudAlert(): () => void {
  const ctx = getCtx();
  if (!ctx) return () => {};

  let stopped = false;
  let timer: number | null = null;

  const alertOnce = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    // نغمة عالية متكررة بسرعة (تنبيه قوي)
    tone(ctx, 1200, now, 0.25, 0.5);
    tone(ctx, 1200, now + 0.3, 0.25, 0.5);
    tone(ctx, 1500, now + 0.6, 0.3, 0.5);
  };

  alertOnce();
  timer = window.setInterval(alertOnce, 1000);

  return () => {
    stopped = true;
    if (timer !== null) window.clearInterval(timer);
  };
}
