const isProduction = import.meta.env?.PROD === true;

if ('serviceWorker' in navigator) {
  if (isProduction) {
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
      .then((registration) => {
        if (registration) return registration.unregister();
        return false;
      })
      .catch((err) => {
        console.warn('SW cleanup failed: ', err);
      });
  }
}
