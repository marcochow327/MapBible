const isDevelopment = import.meta.env?.DEV === true;
const developmentReloadKey = 'mapbible-development-sw-cleanup';

window.MAPBIBLE_OFFLINE_PREVIEW_REQUIRED = isDevelopment;

if ('serviceWorker' in navigator) {
  if (!isDevelopment) {
    navigator.serviceWorker
      .register('/service-worker.js', { scope: '/' })
      .then((registration) => {
        console.log('SW registered: ', registration);
      })
      .catch((err) => {
        console.warn('SW registration failed: ', err);
      });
  } else {
    navigator.serviceWorker
      .getRegistration('/')
      .then(async (registration) => {
        if (registration) await registration.unregister();
        if (!navigator.serviceWorker.controller) {
          sessionStorage.removeItem(developmentReloadKey);
          return;
        }
        if (sessionStorage.getItem(developmentReloadKey)) return;
        sessionStorage.setItem(developmentReloadKey, '1');
        window.location.reload();
      })
      .catch((err) => {
        console.warn('SW cleanup failed: ', err);
      });
  }
}
