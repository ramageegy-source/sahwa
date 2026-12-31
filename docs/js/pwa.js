// Service Worker: تسجيل، إشعار نسخة جديدة، وتحديث قسري لا يمس البيانات.
import { toast } from './ui/toast.js';

export const VERSION = '1a.1';
let registration = null;
let reloading = false;

export async function startPwa() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
  if (registration.waiting && hadController) offerUpdate();
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate();
    });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}

const activate = () => registration.waiting?.postMessage('activate');
const offerUpdate = () => toast('فيه نسخة جديدة', { action: 'تحديث', onAction: activate, sticky: true });

/** يحمّل الملفات من الشبكة أولًا، ولا يستبدل الكاش إلا بعد نجاح التحميل كله */
export async function forceRefresh() {
  if (!registration?.active) throw new Error('وضع العمل دون اتصال غير مفعّل بعد. أعد فتح التطبيق مرة واحدة.');
  try {
    await registration.update();
  } catch {
    throw new Error('لا يوجد اتصال. لم يتغير شيء والتطبيق يعمل كما هو.');
  }
  const incoming = registration.installing ?? registration.waiting;
  if (incoming) {
    if (incoming.state === 'installing') {
      await new Promise((resolve) => incoming.addEventListener('statechange', resolve, { once: true }));
    }
    if (registration.waiting) return activate();
  }
  const ok = await new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => resolve(e.data);
    setTimeout(() => resolve(false), 60_000);
    registration.active.postMessage('refresh', [port2]);
  });
  if (!ok) throw new Error('تعذر التحميل. لم يتغير شيء والتطبيق يعمل كما هو.');
  location.reload();
}
