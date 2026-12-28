let razorpayScriptPromise;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-razorpay-checkout]');
    const script = existing || document.createElement('script');
    const finish = (ready) => {
      if (!ready) {
        script.remove();
        razorpayScriptPromise = null;
      }
      resolve(ready);
    };

    script.addEventListener('load', () => finish(Boolean(window.Razorpay)), { once: true });
    script.addEventListener('error', () => finish(false), { once: true });
    if (!existing) {
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.dataset.razorpayCheckout = 'true';
      document.body.appendChild(script);
    }
  });

  return razorpayScriptPromise;
}
