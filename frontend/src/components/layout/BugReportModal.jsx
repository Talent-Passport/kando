import { useCallback, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import Backdrop from "@mui/material/Backdrop";
import Box from "@mui/material/Box";
import Fade from "@mui/material/Fade";
import Modal from "@mui/material/Modal";
import CloseIcon from "@mui/icons-material/Close";
import { useDropzone } from "react-dropzone";
import { toast } from "react-hot-toast";
import { createBugReport } from "../../services/api";
import { extractFieldErrors, TOO_MANY_ATTEMPTS, SERVICE_UNAVAILABLE, isServiceUnavailable } from "../../utils/errors";
import "./BugReportModal.css";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  boxSizing: "border-box",
  width: { xs: "calc(100% - 32px)", sm: 420 },
  maxHeight: "calc(100dvh - 32px)",
  overflowY: "auto",
  bgcolor: "background.paper",
  border: "none",
  boxShadow: 24,
  borderRadius: "10px",
  p: { xs: 2, sm: 3 },
};

export default function BugReportModal({ open, onClose }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [contactEmail, setContactEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const onDrop = useCallback((acceptedFiles) => {
    if (acceptedFiles.length > 0) {
      setImage(acceptedFiles[0]);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    disabled: submitting,
    accept: { "image/png": [".png"], "image/jpeg": [".jpg", ".jpeg"], "image/webp": [".webp"] },
    maxFiles: 1,
    multiple: false,
    maxSize: 5 * 1024 * 1024,
    onDropRejected: (rejections) => {
      const reason = rejections[0]?.errors?.[0]?.code;
      if (reason === "file-too-large") {
        toast.error("A imagem excede o tamanho máximo de 5MB");
      } else {
        toast.error("Formato de imagem inválido");
      }
    },
  });

  useEffect(() => {
    if (!image) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(image);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function resetForm() {
    setTitle("");
    setDescription("");
    setImage(null);
    setContactEmail("");
    setFieldErrors({});
    setError("");
    setSessionExpired(false);
  }

  function handleClose() {
    if (submittingRef.current) return;
    resetForm();
    onClose();
  }

  function handleRemoveImage() {
    setImage(null);
  }

  async function handleSubmit(e, anonymous = false) {
    e.preventDefault();
    if (submittingRef.current) return;
    setError("");
    setFieldErrors({});
    if (!title.trim()) {
      setFieldErrors({ title: "O título é obrigatório." });
      return;
    }

    const data = new FormData();
    data.append("title", title.trim());
    data.append("description", description);
    data.append("contact_email", contactEmail.trim());
    if (image) data.append("screenshot", image);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await createBugReport(data, { anonymous });
      toast.success("Reporte enviado! Obrigado pelo feedback.");
      resetForm();
      onClose();
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        setSessionExpired(true);
        setError("Sua sessão expirou. Entre novamente ou envie o reporte anonimamente.");
      } else if (requestError.response?.status === 429) {
        setError(TOO_MANY_ATTEMPTS);
      } else if (isServiceUnavailable(requestError)) {
        setError(SERVICE_UNAVAILABLE);
      } else if (requestError.response?.status === 400) {
        const errors = {};
        for (const field of ["title", "description", "contact_email", "screenshot"]) {
          const message = extractFieldErrors(requestError, field)[0];
          if (message) errors[field] = message;
        }
        setFieldErrors(errors);
        if (!Object.keys(errors).length) setError("Confira os dados e tente novamente.");
      } else {
        setError("Não foi possível enviar o reporte. Tente novamente.");
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeAfterTransition
      slots={{ backdrop: Backdrop }}
      slotProps={{ backdrop: { timeout: 300 } }}
      aria-labelledby="bug-report-modal-title"
    >
      <Fade in={open}>
        <Box sx={style}>
          <form className="bug-report" onSubmit={(e) => handleSubmit(e)} noValidate>
            <button
              type="button"
              className="bug-report__close-button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Fechar"
            >
              <CloseIcon sx={{ width: "20px" }} />
            </button>

            <h2 id="bug-report-modal-title" className="bug-report__title">
              Reportar um erro
            </h2>

            <label className="bug-report__label" htmlFor="bug-report-title-input">
              Título
            </label>
            <input
              id="bug-report-title-input"
              type="text"
              className={`bug-report__input ${fieldErrors.title ? "bug-report__input--error" : ""}`}
              maxLength={200}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.title)}
              placeholder="Resuma o problema em poucas palavras"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((current) => ({ ...current, title: "" }));
              }}
            />
            {fieldErrors.title && (
              <p className="bug-report__error" role="alert">{fieldErrors.title}</p>
            )}

            <label className="bug-report__label" htmlFor="bug-report-description-input">
              Descrição
            </label>
            <textarea
              id="bug-report-description-input"
              className="bug-report__textarea"
              placeholder="Descreva o que aconteceu, o que você esperava e como reproduzir o erro"
              rows={4}
              maxLength={5000}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.description)}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            {fieldErrors.description && <p className="bug-report__error" role="alert">{fieldErrors.description}</p>}

            <label className="bug-report__label" htmlFor="bug-report-contact-email">E-mail para contato (opcional)</label>
            <input id="bug-report-contact-email" type="email" className="bug-report__input"
              maxLength={254} disabled={submitting} value={contactEmail}
              aria-invalid={Boolean(fieldErrors.contact_email)}
              onChange={(e) => setContactEmail(e.target.value)} />
            {fieldErrors.contact_email && <p className="bug-report__error" role="alert">{fieldErrors.contact_email}</p>}

            <span className="bug-report__label">Imagem (opcional)</span>
            {!image ? (
              <div
                {...getRootProps({
                  className: `bug-report__dropzone ${isDragActive ? "bug-report__dropzone--on-drag" : ""}`,
                })}
              >
                <input {...getInputProps()} />
                <p className="bug-report__dropzone-text">
                  Arraste uma imagem ou clique aqui para selecioná-la
                </p>
              </div>
            ) : (
              <div className="bug-report__preview">
                <img
                  className="bug-report__preview-image"
                  src={imagePreview}
                  alt="Pré-visualização do anexo"
                />
                <button
                  type="button"
                  className="bug-report__preview-remove"
                  disabled={submitting}
                  onClick={handleRemoveImage}
                >
                  Remover imagem
                </button>
              </div>
            )}

            {fieldErrors.screenshot && <p className="bug-report__error" role="alert">{fieldErrors.screenshot}</p>}
            {error && <p className="bug-report__error" role="alert">{error}</p>}
            <button type="submit" className="bug-report__submit-button" disabled={submitting}>
              {submitting ? "Enviando..." : "Enviar"}
            </button>
            {sessionExpired && (
              <button type="button" className="bug-report__submit-button" disabled={submitting}
                onClick={(e) => handleSubmit(e, true)}>
                Enviar anonimamente
              </button>
            )}
          </form>
        </Box>
      </Fade>
    </Modal>
  );
}

BugReportModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
};
