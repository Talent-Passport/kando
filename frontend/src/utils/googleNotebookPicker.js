import { loadGoogleIdentityServices } from "./googleIdentity";
import { findNotebookCover } from "./notebookCover";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const PICKER_SCRIPT_ID = "google-picker-api";
const MAX_NOTEBOOK_BYTES = 8 * 1024 * 1024;
let pickerPromise;

function loadPickerLibrary() {
  if (window.google?.picker) return Promise.resolve();
  if (pickerPromise) return pickerPromise;

  pickerPromise = new Promise((resolve, reject) => {
    let script = document.getElementById(PICKER_SCRIPT_ID);
    const createdHere = !script;
    let timeout;

    const fail = () => {
      window.clearTimeout(timeout);
      if (createdHere && script) script.remove();
      reject(new Error("Não foi possível carregar o seletor do Google Drive."));
    };
    const loadPicker = () => {
      if (!window.gapi?.load) return fail();
      window.gapi.load("picker", {
        callback: () => {
          window.clearTimeout(timeout);
          if (window.google?.picker) resolve();
          else fail();
        },
        onerror: fail,
        timeout: 8000,
        ontimeout: fail,
      });
    };

    timeout = window.setTimeout(fail, 8000);
    if (window.gapi?.load) {
      loadPicker();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.id = PICKER_SCRIPT_ID;
        script.src = "https://apis.google.com/js/api.js";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", loadPicker, { once: true });
      script.addEventListener("error", fail, { once: true });
    }
  }).catch((error) => {
    pickerPromise = undefined;
    throw error;
  });

  return pickerPromise;
}

export function hasGoogleNotebookPickerConfig() {
  return Boolean(
    import.meta.env.VITE_GOOGLE_CLIENT_ID &&
    import.meta.env.VITE_GOOGLE_PICKER_API_KEY &&
    import.meta.env.VITE_GOOGLE_CLOUD_PROJECT_NUMBER,
  );
}

/** Preload the existing Google identity library and the Drive file picker. */
export async function prepareGoogleNotebookPicker() {
  if (!hasGoogleNotebookPickerConfig()) {
    throw new Error("A seleção pelo Google Drive ainda não está configurada.");
  }
  await Promise.all([loadGoogleIdentityServices(), loadPickerLibrary()]);
  if (!window.google?.accounts?.oauth2) {
    throw new Error("A autorização do Google Drive está indisponível.");
  }
}

function requestAccessToken() {
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error("Não foi possível autorizar o acesso ao notebook."));
        } else {
          resolve(response.access_token);
        }
      },
      error_callback: () => reject(new Error("A autorização do Google Drive foi cancelada.")),
    });
    // Called directly from the user's click so the Google popup is permitted.
    client.requestAccessToken();
  });
}

function selectFile(accessToken) {
  return new Promise((resolve) => {
    const pickerApi = window.google.picker;
    const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS)
      .setMode(pickerApi.DocsViewMode.LIST)
      .setIncludeFolders(true);
    const picker = new pickerApi.PickerBuilder()
      .addView(view)
      .setAppId(import.meta.env.VITE_GOOGLE_CLOUD_PROJECT_NUMBER)
      .setDeveloperKey(import.meta.env.VITE_GOOGLE_PICKER_API_KEY)
      .setOAuthToken(accessToken)
      .setOrigin(window.location.origin)
      .setCallback((data) => {
        if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
        } else if (data.action === pickerApi.Action.PICKED) {
          resolve(data.docs?.[0] || null);
        }
      })
      .build();
    picker.setVisible(true);
  });
}

async function readNotebook(response) {
  if (!response.ok) throw new Error("Não foi possível ler o notebook no Google Drive.");
  const declaredSize = Number(response.headers.get("content-length"));
  if (declaredSize > MAX_NOTEBOOK_BYTES) {
    throw new Error("O notebook deve ter no máximo 8 MB.");
  }
  if (!response.body) throw new Error("Não foi possível ler o notebook no Google Drive.");

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_NOTEBOOK_BYTES) {
        await reader.cancel();
        throw new Error("O notebook deve ter no máximo 8 MB.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("O arquivo selecionado não é um notebook válido.");
  }
}

/** Select one Drive file and read its saved image without executing it. */
export async function pickGoogleNotebook() {
  const accessToken = await requestAccessToken();
  const file = await selectFile(accessToken);
  if (!file) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(file.id || "") || !/\.ipynb$/i.test(file.name || "")) {
    throw new Error("Selecione um arquivo de notebook .ipynb no Google Drive.");
  }
  const headers = { Authorization: `Bearer ${accessToken}` };
  if (file.resourceKey && /^[a-zA-Z0-9_-]+$/.test(file.resourceKey)) {
    headers["X-Goog-Drive-Resource-Keys"] = `${file.id}/${file.resourceKey}`;
  }
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    { headers, cache: "no-store" },
  );
  const notebook = await readNotebook(response);
  return {
    fileId: file.id,
    notebookUrl: `https://colab.research.google.com/drive/${file.id}`,
    coverImage: findNotebookCover(notebook),
  };
}
