import { useCallback, useEffect, useState } from "react";
import PropTypes from "prop-types";
import Backdrop from "@mui/material/Backdrop";
import Box from "@mui/material/Box";
import Fade from "@mui/material/Fade";
import Modal from "@mui/material/Modal";
import CloseIcon from "@mui/icons-material/Close";
import { useDropzone } from "react-dropzone";
import { toast } from "react-hot-toast";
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
  const [titleError, setTitleError] = useState(false);

  const onDrop = useCallback((acceptedFiles) => {
    if (acceptedFiles.length > 0) {
      setImage(acceptedFiles[0]);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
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
    setTitleError(false);
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  function handleRemoveImage() {
    setImage(null);
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!title.trim()) {
      setTitleError(true);
      return;
    }

    // TODO: integrar com o endpoint de bug report no backend quando existir.
    // Por enquanto o envio é apenas simulado no frontend.
    toast.success("Reporte enviado! Obrigado pelo feedback.");
    resetForm();
    onClose();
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
          <form className="bug-report" onSubmit={handleSubmit} noValidate>
            <button
              type="button"
              className="bug-report__close-button"
              onClick={handleClose}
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
              className={`bug-report__input ${titleError ? "bug-report__input--error" : ""}`}
              placeholder="Resuma o problema em poucas palavras"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (e.target.value.trim()) setTitleError(false);
              }}
            />
            {titleError && (
              <p className="bug-report__error">O título é obrigatório.</p>
            )}

            <label className="bug-report__label" htmlFor="bug-report-description-input">
              Descrição
            </label>
            <textarea
              id="bug-report-description-input"
              className="bug-report__textarea"
              placeholder="Descreva o que aconteceu, o que você esperava e como reproduzir o erro"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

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
                  onClick={handleRemoveImage}
                >
                  Remover imagem
                </button>
              </div>
            )}

            <button type="submit" className="bug-report__submit-button">
              Enviar
            </button>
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
