import { useEffect, useRef, useState } from "react";
import "./GoogleSignInButton.css";

const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client?hl=pt-BR";
const SCRIPT_ID = "google-identity-services";

let googleScriptPromise;
let initializedClientId;
let activeCredentialHandler;

function loadGoogleIdentityServices() {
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

function initializeGoogle(google, clientId) {
  if (initializedClientId === clientId) return;

  google.accounts.id.initialize({
    client_id: clientId,
    callback: (response) => activeCredentialHandler?.(response),
    ux_mode: "popup",
    auto_select: false,
  });
  initializedClientId = clientId;
}

export default function GoogleSignInButton({ onCredential, disabled = false }) {
  const buttonRef = useRef(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) {
      setLoadFailed(true);
      return undefined;
    }

    let cancelled = false;
    activeCredentialHandler = onCredential;
    setLoadFailed(false);

    loadGoogleIdentityServices()
      .then((google) => {
        if (cancelled || !buttonRef.current) return;
        initializeGoogle(google, clientId);
        buttonRef.current.replaceChildren();
        google.accounts.id.renderButton(buttonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          locale: "pt-BR",
          width: Math.min(buttonRef.current.clientWidth || 320, 400),
        });
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });

    return () => {
      cancelled = true;
      if (activeCredentialHandler === onCredential) activeCredentialHandler = undefined;
    };
  }, [attempt, clientId, onCredential]);

  return (
    <div className={`google-signin ${disabled ? "google-signin--disabled" : ""}`}>
      <div ref={buttonRef} className="google-signin__button" aria-hidden={disabled} />
      {loadFailed && (
        <div className="google-signin__fallback" role="status">
          <span>O login com Google não está disponível. Use e-mail e senha.</span>
          {clientId && (
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>
              Tentar novamente
            </button>
          )}
        </div>
      )}
    </div>
  );
}
