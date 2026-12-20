import { useState } from "react";
import { Link } from "react-router-dom";
import { requestEmailVerification } from "../../services/api";
import useRetryAfter from "../../hooks/useRetryAfter";
import {
  extractErrorMessage,
  isServiceUnavailable,
  SERVICE_UNAVAILABLE,
  TOO_MANY_ATTEMPTS,
} from "../../utils/errors";

export default function EmailVerificationNotice({ email, onBack }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { secondsRemaining, startRetryAfter } = useRetryAfter();

  const handleResend = async () => {
    setPending(true);
    setMessage("");
    setError("");

    try {
      const response = await requestEmailVerification(email);
      setMessage(
        response.data?.detail ||
          "Se houver um cadastro pendente, você receberá um link por e-mail.",
      );
    } catch (requestError) {
      if (requestError.response?.status === 429) {
        startRetryAfter(requestError);
        setError(TOO_MANY_ATTEMPTS);
      } else if (isServiceUnavailable(requestError)) {
        setError(SERVICE_UNAVAILABLE);
      } else {
        setError(
          extractErrorMessage(requestError) ||
            "Não foi possível solicitar um link agora. Tente novamente.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="join__verification" role="status">
      <h2>Confira seu e-mail</h2>
      <p>
        Enviamos um link de confirmação para <strong>{email}</strong>. Abra o link e
        informe a senha usada no cadastro.
      </p>
      <p>Não encontrou? Confira também as pastas de spam ou promoções.</p>
      {message && <p className="join__notice join__notice--success">{message}</p>}
      {error && <p className="join__notice join__notice--error">{error}</p>}
      {secondsRemaining > 0 && (
        <p className="join__retry-time">Tente novamente em {secondsRemaining}s.</p>
      )}
      <button
        type="button"
        className="join__button"
        disabled={pending || secondsRemaining > 0}
        onClick={handleResend}
      >
        {pending ? "Reenviando…" : "Reenviar link"}
      </button>
      <div className="join__verification-links">
        {onBack && (
          <button type="button" className="join__text-button" onClick={onBack}>
            Usar outro e-mail
          </button>
        )}
        <Link to="/login">Voltar para entrar</Link>
      </div>
    </div>
  );
}
