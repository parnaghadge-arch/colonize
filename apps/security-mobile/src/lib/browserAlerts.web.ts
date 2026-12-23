export function supportsAlerts() { return typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext; }
export async function requestAlerts() {
  if (!supportsAlerts()) return 'Browser alerts require HTTPS and a supported browser.';
  const result = await Notification.requestPermission();
  return result === 'granted' ? 'Browser alerts enabled while the app is open.' : 'Browser alerts are not enabled. Check browser settings.';
}
export function notifyWhileAway() {
  if (supportsAlerts() && Notification.permission === 'granted' && document.hidden) {
    // No private message content on the lock screen. No background push is configured.
    try { new Notification('Colonize', { body: 'You have a new update. Open the app to view it.' }); } catch { /* Some mobile browsers do not support the constructor. */ }
  }
}
