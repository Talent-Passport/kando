import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createUser, login, loginWithGoogle } from "../../services/api";
import useRetryAfter from "../../hooks/useRetryAfter";
import { completeSignIn } from "../../utils/auth";
import {
  extractErrorMessage,
  extractFieldErrors,
  isServiceUnavailable,
  SERVICE_UNAVAILABLE,
  TOO_MANY_ATTEMPTS,
} from "../../utils/errors";
import GoogleSignInButton from "../auth/GoogleSignInButton";
import EmailVerificationNotice from "../auth/EmailVerificationNotice";
import PopoverSignup from "../ui/PopoverSignup";
import LoadingOverlay from "../ui/LoadingOverlay";
import "./JoinForm.css";

const AUTH_ERROR_TRANSLATIONS = {
  "user com este email já existe.": "Este email já está cadastrado.",
};

const PASSWORD_REQUIREMENTS = [
  { test: /.{8,}/, message: "Senha deve conter no mínimo 8 caracteres." },
  { test: /[A-Z]/, message: "A senha deve conter pelo menos uma letra maiúscula." },
  { test: /[a-z]/, message: "A senha deve conter pelo menos uma letra minúscula." },
  { test: /\d/, message: "A senha deve conter pelo menos um número." },
  {
    test: /[^A-Za-z0-9]/,
    message: "A senha deve conter pelo menos um caractere especial.",
  },
];

function signupPasswordErrors(value) {
  return PASSWORD_REQUIREMENTS.filter(({ test }) => !test.test(value)).map(
    ({ message }) => message,
  );
}

function translateAuthError(message) {
  return AUTH_ERROR_TRANSLATIONS[message?.toLowerCase()] || message;
}

function ErrorMessages({ messages }) {
  if (!messages?.length) return null;
  return (
    <div className="join__field-errors" role="alert">
      {messages.map((message) => (
        <p className="join__field-error" key={message}>
          {message}
        </p>
      ))}
    </div>
  );
}

export default function JoinForm({
  pathTo,
  accountText,
  linkText,
  buttonText,
  formType,
  notice = "",
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState("");
  const [googleError, setGoogleError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [retryable, setRetryable] = useState(false);
  const navigate = useNavigate();
  const { secondsRemaining, startRetryAfter } = useRetryAfter();

  const fullNameInputRef = useRef(null);
  const [fullNameAnchorEl, setFullNameAnchorEl] = useState(null);
  const [fullNamePopoverOpen, setFullNamePopoverOpen] = useState(true);

  useEffect(() => {
    if (formType === "signup") setFullNameAnchorEl(fullNameInputRef.current);
  }, [formType]);

  const validate = () => {
    const errors = {};
    if (formType === "signup" && fullName.trim().length < 3) {
      errors.fullName = [
        fullName.trim() ? "Nome inválido" : "Nome completo é obrigatório",
      ];
    }
    if (!email) errors.email = ["E-mail é obrigatório"];
    else if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      errors.email = ["E-mail inválido"];
    }
    if (!password) errors.password = ["Senha é obrigatória"];
    else if (formType === "signup") errors.password = signupPasswordErrors(password);
    else if (password.length > 100) {
      errors.password = ["Senha inválida. Máximo de 100 caracteres"];
    }

    setFieldErrors(errors);
    return Object.values(errors).every((messages) => messages.length === 0);
  };

  const applyRequestError = (requestError) => {
    if (requestError.response?.status === 429) {
      startRetryAfter(requestError);
      setGeneralError(TOO_MANY_ATTEMPTS);
      return;
    }

    if (isServiceUnavailable(requestError)) {
      setGeneralError(SERVICE_UNAVAILABLE);
      setRetryable(true);
      return;
    }

    const serverErrors = {};
    for (const field of ["email", "password", "full_name"]) {
      const messages = extractFieldErrors(requestError, field).map(translateAuthError);
      if (messages.length) {
        serverErrors[field === "full_name" ? "fullName" : field] = messages;
      }
    }
    if (Object.keys(serverErrors).length) {
      setFieldErrors(serverErrors);
      return;
    }

    setGeneralError(
      translateAuthError(extractErrorMessage(requestError)) ||
        "Não foi possível entrar agora. Tente novamente.",
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setGeneralError("");
    setRetryable(false);
    if (!validate()) return;

    setLoading(true);
    try {
      if (formType === "login") {
        const response = await login({ email, password });
        completeSignIn(response, navigate);
      } else {
        await createUser({ email, password, full_name: fullName.trim() });
        setVerificationEmail(email);
      }
    } catch (requestError) {
      if (
        formType === "login" &&
        requestError.response?.status === 403 &&
        requestError.response?.data?.code === "email_verification_required"
      ) {
        setVerificationEmail(email);
      } else {
        applyRequestError(requestError);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = useCallback(
    async (googleResponse) => {
      if (!googleResponse?.credential) return;
      setGoogleError("");
      setGeneralError("");
      setLoading(true);

      try {
        const response = await loginWithGoogle(googleResponse.credential);
        completeSignIn(response, navigate);
      } catch (requestError) {
        const status = requestError.response?.status;
        const code = requestError.response?.data?.code;
        if (status === 429) {
          startRetryAfter(requestError);
          setGoogleError(TOO_MANY_ATTEMPTS);
        } else if (status === 409 && code === "google_email_conflict") {
          setGoogleError(
            "Já existe uma conta com esse e-mail. Entre pelo método que você já usa.",
          );
        } else if (isServiceUnavailable(requestError)) {
          setGoogleError(
            "O login com Google está indisponível no momento. Clique no botão para tentar novamente ou entre com e-mail e senha.",
          );
        } else if (status === 400 || status === 401) {
          setGoogleError("Não foi possível entrar com o Google. Tente novamente.");
        } else {
          setGoogleError("Não foi possível entrar agora. Tente novamente.");
        }
      } finally {
        setLoading(false);
      }
    },
    [navigate, startRetryAfter],
  );

  if (verificationEmail) {
    return (
      <EmailVerificationNotice
        email={verificationEmail}
        onBack={() => setVerificationEmail("")}
      />
    );
  }

  const disabled = loading || secondsRemaining > 0;

  return (
    <>
      <form className="join__fields" onSubmit={handleSubmit} noValidate>
        {notice && <p className="join__notice join__notice--success">{notice}</p>}
        <GoogleSignInButton onCredential={handleGoogleCredential} disabled={disabled} />
        {googleError && <p className="join__notice join__notice--error">{googleError}</p>}
        <div className="join__divider"><span>ou continue com e-mail</span></div>

        {formType === "signup" && (
          <div className="join__input-group">
            <div className="join__field">
              <PopoverSignup
                anchorEl={fullNameAnchorEl}
                open={fullNamePopoverOpen && Boolean(fullNameAnchorEl)}
                onClose={() => setFullNamePopoverOpen(false)}
              />
              <input
                ref={fullNameInputRef}
                type="text"
                className={`join__field-input ${fieldErrors.fullName?.length ? "join__field-input--error" : ""}`}
                placeholder="Nome completo"
                autoComplete="name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                onFocus={() => setFullNamePopoverOpen(false)}
              />
            </div>
            <ErrorMessages messages={fieldErrors.fullName} />
          </div>
        )}

        <div className="join__input-group">
          <div className="join__field">
            <input
              type="email"
              className={`join__field-input ${fieldErrors.email?.length ? "join__field-input--error" : ""}`}
              placeholder="E-mail"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <ErrorMessages messages={fieldErrors.email} />
        </div>

        <div className="join__input-group">
          <div className="join__field">
            <input
              type="password"
              className={`join__field-input-password ${fieldErrors.password?.length ? "join__field-input--error" : ""}`}
              placeholder="Senha"
              autoComplete={formType === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <ErrorMessages messages={fieldErrors.password} />
          {formType === "login" && (
            <Link className="join__forgot-link" to="/forgot-password">
              Esqueci minha senha
            </Link>
          )}
        </div>

        {generalError && <p className="join__notice join__notice--error">{generalError}</p>}
        {secondsRemaining > 0 && (
          <p className="join__retry-time">Tente novamente em {secondsRemaining}s.</p>
        )}
        <button className="join__button" disabled={disabled}>
          {loading ? "Aguarde…" : retryable ? "Tentar novamente" : buttonText}
        </button>
        <div className="join__create-account">
          <p className="join__account">{accountText}</p>
          <Link className="join__account-link" to={pathTo}>
            {linkText}
          </Link>
        </div>
      </form>
      {loading && <LoadingOverlay />}
    </>
  );
}
