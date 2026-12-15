import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AuthFlowLayout from "../components/auth/AuthFlowLayout";
import useRetryAfter from "../hooks/useRetryAfter";
import { confirmPasswordReset } from "../services/api";
import {
  extractErrorMessage,
  extractFieldErrors,
  isServiceUnavailable,
  SERVICE_UNAVAILABLE,
  TOO_MANY_ATTEMPTS,
} from "../utils/errors";

export default function ResetPassword() {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordErrors, setPasswordErrors] = useState([]);
  const [confirmationError, setConfirmationError] = useState("");
  const [error, setError] = useState("");
  const [linkRejected, setLinkRejected] = useState(false);
  const [pending, setPending] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const { secondsRemaining, startRetryAfter } = useRetryAfter();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPasswordErrors([]);
    setConfirmationError("");
    setError("");
    setLinkRejected(false);
    setRetryable(false);

    if (!password) {
      setPasswordErrors(["Digite uma nova senha."]);
      return;
    }
    if (password !== confirmation) {
      setConfirmationError("As senhas não coincidem.");
      return;
    }

    setPending(true);
    try {
      await confirmPasswordReset({ uid, token, password });
      navigate("/login", {
        replace: true,
        state: { notice: "Senha redefinida. Entre com sua nova senha." },
      });
    } catch (requestError) {
      const fieldErrors = extractFieldErrors(requestError, "password");
      if (fieldErrors.length) setPasswordErrors(fieldErrors);
      else if (requestError.response?.status === 429) {
        startRetryAfter(requestError);
        setError(TOO_MANY_ATTEMPTS);
      } else if (isServiceUnavailable(requestError)) {
        setError(SERVICE_UNAVAILABLE);
        setRetryable(true);
      } else {
        setError(
          extractErrorMessage(requestError) ||
            "Este link é inválido ou expirou. Solicite um novo link.",
        );
        setLinkRejected(true);
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthFlowLayout
      title="Escolher nova senha"
      intro="Digite e confirme a nova senha da sua conta."
    >
      <form className="auth-flow__form" onSubmit={handleSubmit} noValidate>
        <div className="auth-flow__field">
          <label htmlFor="new-password">Nova senha</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            aria-invalid={passwordErrors.length > 0}
            onChange={(event) => setPassword(event.target.value)}
          />
          {passwordErrors.map((message) => (
            <p className="auth-flow__error" key={message}>{message}</p>
          ))}
        </div>
        <div className="auth-flow__field">
          <label htmlFor="confirm-password">Confirmar nova senha</label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmation}
            aria-invalid={Boolean(confirmationError)}
            onChange={(event) => setConfirmation(event.target.value)}
          />
          {confirmationError && <p className="auth-flow__error">{confirmationError}</p>}
        </div>
        {error && <p className="auth-flow__error" role="alert">{error}</p>}
        {secondsRemaining > 0 && (
          <p className="auth-flow__hint">Tente novamente em {secondsRemaining}s.</p>
        )}
        <button
          className="auth-flow__button"
          disabled={pending || secondsRemaining > 0}
        >
          {pending ? "Salvando…" : retryable ? "Tentar novamente" : "Redefinir senha"}
        </button>
      </form>
      <div className="auth-flow__links">
        {linkRejected && <Link to="/forgot-password">Solicitar novo link</Link>}
        <Link to="/login">Voltar para entrar</Link>
      </div>
    </AuthFlowLayout>
  );
}
