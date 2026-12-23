type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let pending: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function setupPwa() {
  const link = document.createElement('link');
  link.rel = 'manifest'; link.href = '/manifest.webmanifest'; document.head.appendChild(link);
  const apple = document.createElement('link');
  apple.rel = 'apple-touch-icon'; apple.href = '/icon-192.png'; document.head.appendChild(apple);
  for (const [name, content] of [['theme-color', '#1f6feb'], ['apple-mobile-web-app-capable', 'yes'], ['apple-mobile-web-app-status-bar-style', 'default']]) {
    const meta = document.createElement('meta'); meta.name = name; meta.content = content; document.head.appendChild(meta);
  }
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (viewport) viewport.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
  window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); pending = event as InstallEvent; notify(); });
  window.addEventListener('appinstalled', () => { pending = null; notify(); });
  if ('serviceWorker' in navigator && window.isSecureContext) void navigator.serviceWorker.register('/sw.js').catch(() => {});
}
export function canPromptInstall() { return Boolean(pending); }
export function onInstallChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export async function promptInstall() {
  const event = pending;
  if (!event) return;
  pending = null; notify();
  await event.prompt(); await event.userChoice;
}
export function isInstalled() { return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone); }
