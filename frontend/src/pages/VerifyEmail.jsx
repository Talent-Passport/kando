import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AuthFlowLayout from "../components/auth/AuthFlowLayout";
import useRetryAfter from "../hooks/useRetryAfter";
import {
  confirmEmailVerification,
  requestEmailVerification,
} from "../services/api";
import {
  extractErrorMessage,
  extractFieldErrors,
  isServiceUnavailable,
  SERVICE_UNAVAILABLE,
  TOO_MANY_ATTEMPTS,
} from "../utils/errors";

export default function VerifyEmail() {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [email, setEmail] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [retryable, setRetryable] = useState(false);
  const { secondsRemaining, startRetryAfter } = useRetryAfter();

  const handleConfirm = async (event) => {
    event.preventDefault();
    setPasswordError("");
    setError("");
    setResendMessage("");
    setRetryable(false);
    if (!password) {
      setPasswordError("Digite a senha usada no cadastro.");
      return;
    }

    setPending(true);
    try {
      await confirmEmailVerification({ uid, token, password });
      navigate("/login", {
        replace: true,
        state: { notice: "E-mail confirmado. Entre para continuar." },
      });
    } catch (requestError) {
      const fieldError = extractFieldErrors(requestError, "password")[0];
      if (fieldError) setPasswordError(fieldError);
      else if (requestError.response?.status === 429) {
        startRetryAfter(requestError);
        setError(TOO_MANY_ATTEMPTS);
      } else if (isServiceUnavailable(requestError)) {
        setError(SERVICE_UNAVAILABLE);
        setRetryable(true);
        return;
      } else {
        setError(
          extractErrorMessage(requestError) ||
            "Não foi possível confirmar seu e-mail. Confira a senha ou peça um novo link.",
        );
      }
      setShowResend(true);
    } finally {
      setPending(false);
    }
  };

  const handleResend = async (event) => {
    event.preventDefault();
    setError("");
    setResendMessage("");
    if (!email) {
      setResendMessage("Digite seu e-mail para solicitar outro link.");
      return;
    }

    setPending(true);
    try {
      const response = await requestEmailVerification(email);
      setResendMessage(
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
    <AuthFlowLayout
      title="Confirmar e-mail"
      intro="Para concluir o cadastro, informe a senha que você escolheu."
    >
      <form className="auth-flow__form" onSubmit={handleConfirm} noValidate>
        <div className="auth-flow__field">
          <label htmlFor="verification-password">Senha do cadastro</label>
          <input
            id="verification-password"
            type="password"
            autoComplete="current-password"
            value={password}
            aria-invalid={Boolean(passwordError)}
            onChange={(event) => setPassword(event.target.value)}
          />
          {passwordError && <p className="auth-flow__error">{passwordError}</p>}
        </div>
        {error && <p className="auth-flow__error" role="alert">{error}</p>}
        {secondsRemaining > 0 && (
          <p className="auth-flow__hint">Tente novamente em {secondsRemaining}s.</p>
        )}
        <button
          className="auth-flow__button"
          disabled={pending || secondsRemaining > 0}
        >
          {pending ? "Confirmando…" : retryable ? "Tentar novamente" : "Confirmar e-mail"}
        </button>
      </form>

      {showResend && (
        <form className="auth-flow__form" onSubmit={handleResend} noValidate>
          <div className="auth-flow__field">
            <label htmlFor="verification-email">Solicitar novo link</label>
            <input
              id="verification-email"
              type="email"
              autoComplete="email"
              placeholder="Seu e-mail"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {resendMessage && <p className="auth-flow__hint" role="status">{resendMessage}</p>}
          <button
            className="auth-flow__button"
            disabled={pending || secondsRemaining > 0}
          >
            {pending ? "Solicitando…" : "Solicitar novo link"}
          </button>
        </form>
      )}

      <div className="auth-flow__links">
        {!showResend && (
          <button
            type="button"
            className="auth-flow__link-button"
            onClick={() => setShowResend(true)}
          >
            Solicitar novo link
          </button>
        )}
        <Link to="/login">Voltar para entrar</Link>
      </div>
    </AuthFlowLayout>
  );
}
