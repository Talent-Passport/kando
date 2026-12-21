const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client?hl=pt-BR";
const SCRIPT_ID = "google-identity-services";

let googleScriptPromise;

export function loadGoogleIdentityServices() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    let script = document.getElementById(SCRIPT_ID);
    const createdHere = !script;
    if (!script) {
      script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = GOOGLE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const timeout = window.setTimeout(() => {
      cleanup();
      if (createdHere) script.remove();
      googleScriptPromise = undefined;
      reject(new Error("Google Identity Services timed out"));
    }, 8000);

    function cleanup() {
      window.clearTimeout(timeout);
      script.removeEventListener("load", handleLoad);
      script.removeEventListener("error", handleError);
    }

    function handleLoad() {
      cleanup();
      if (window.google?.accounts?.id) resolve(window.google);
      else {
        googleScriptPromise = undefined;
        reject(new Error("Google Identity Services unavailable"));
      }
    }

    function handleError() {
      cleanup();
      if (createdHere) script.remove();
      googleScriptPromise = undefined;
      reject(new Error("Google Identity Services failed to load"));
    }

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
  });

  return googleScriptPromise;
}
