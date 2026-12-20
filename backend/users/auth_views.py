"""Google sign-in and email-based password recovery endpoints."""

import logging
from functools import partial
from json import JSONDecodeError
from uuid import UUID

from django.conf import settings
from django.contrib.auth.forms import PasswordResetForm
from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.cache import never_cache
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2.id_token import verify_oauth2_token
from jwt.exceptions import PyJWTError
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .auth_email import auth_frontend_url, email_verification_tokens, send_email_verification
from .models import User
from .serializers import (
    EmailLinkRequestSerializer,
    EmailVerificationConfirmSerializer,
    GoogleLoginSerializer,
    PasswordResetConfirmSerializer,
)
from .views import login_response

logger = logging.getLogger(__name__)

INVALID_GOOGLE_CREDENTIAL = "Não foi possível entrar com o Google. Tente novamente."
GOOGLE_UNAVAILABLE = "O login com Google está indisponível no momento. Tente mais tarde."
INVALID_RESET_LINK = "Este link é inválido ou expirou. Solicite um novo link."
RESET_REQUEST_ACCEPTED = (
    "Se o endereço informado estiver associado a uma conta, "
    "você receberá um link para redefinir sua senha."
)
RESET_EMAIL_COOLDOWN_SECONDS = 60
INVALID_VERIFICATION = (
    "Não foi possível confirmar seu e-mail. Confira a senha ou peça um novo link."
)
VERIFICATION_REQUEST_ACCEPTED = "Se houver um cadastro pendente, você receberá um link por e-mail."


def _find_or_create_google_user(subject, email, name):
    """Resolve by Google subject and refuse to take over a matching local email."""
    if user := User.objects.filter(google_sub=subject).first():
        return user

    other_accounts = User.objects.filter(email__iexact=email).exclude(google_sub=subject)
    if other_accounts.exists():
        return None

    try:
        user, _ = User.objects.get_or_create(
            google_sub=subject,
            defaults={
                "email": User.objects.normalize_email(email),
                "full_name": name,
                "password": make_password(None),
            },
        )
    except IntegrityError:
        # get_or_create handles races for the subject. The email can also be taken.
        if other_accounts.exists():
            return None
        raise
    return user


@method_decorator(never_cache, name="dispatch")
class PublicAuthView(APIView):
    """JSON endpoints that do not use a preexisting session or Bearer token."""

    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = [JSONParser]
    throttle_classes = [ScopedRateThrottle]


class GoogleLoginView(PublicAuthView):
    """Exchange a verified Google ID token for Kando JWTs."""

    throttle_scope = "google-login"

    def post(self, request):
        """Sign in an active Google user or register a new account."""
        if not settings.GOOGLE_CLIENT_ID:
            return Response(
                {"detail": GOOGLE_UNAVAILABLE},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = GoogleLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            claims = verify_oauth2_token(
                serializer.validated_data["credential"],
                partial(GoogleRequest(), timeout=5),
                audience=settings.GOOGLE_CLIENT_ID,
            )
            subject = claims.get("sub")
            email = claims.get("email")
            if (
                claims.get("email_verified") is not True
                or not isinstance(subject, str)
                or not 0 < len(subject) <= 255
                or not isinstance(email, str)
                or len(email) > 254
            ):
                raise ValueError(INVALID_GOOGLE_CREDENTIAL)
            validate_email(email)
        except (TransportError, JSONDecodeError) as error:
            logger.warning("Google token verification unavailable (%s)", type(error).__name__)
            return Response(
                {"detail": GOOGLE_UNAVAILABLE},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except (
            GoogleAuthError,
            DjangoValidationError,
            PyJWTError,
            KeyError,
            TypeError,
            ValueError,
            RecursionError,
        ):
            return Response(
                {"detail": INVALID_GOOGLE_CREDENTIAL}, status=status.HTTP_401_UNAUTHORIZED
            )

        email = email.lower()
        name = claims.get("name", "")
        name = name.strip() if isinstance(name, str) else ""
        user = _find_or_create_google_user(subject, email, (name or email.split("@")[0])[:255])
        if user is None:
            return Response(
                {
                    "code": "google_email_conflict",
                    "detail": "Já existe uma conta com esse e-mail. Entre pelo método que você já usa.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        if not user.is_active:
            return Response(
                {"detail": INVALID_GOOGLE_CREDENTIAL}, status=status.HTTP_401_UNAUTHORIZED
            )
        return login_response(user)


class EmailVerificationRequestView(PublicAuthView):
    """Resend confirmation to a pending signup without disclosing account status."""

    throttle_scope = "email-verification-request"

    def post(self, request):
        """Accept a request for any syntactically valid email address."""
        serializer = EmailLinkRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        frontend_url = auth_frontend_url()
        if frontend_url is None:
            return Response(
                {"detail": "Não foi possível solicitar um link agora. Tente mais tarde."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        for user in PasswordResetForm().get_users(serializer.validated_data["email"]):
            if user.email_verification_pending:
                send_email_verification(user, frontend_url)

        return Response({"detail": VERIFICATION_REQUEST_ACCEPTED})


class EmailVerificationConfirmView(PublicAuthView):
    """Confirm mailbox ownership and knowledge of the original signup password."""

    throttle_scope = "email-verification-confirm"

    @transaction.atomic
    def post(self, request):
        """Consume a valid confirmation token without automatically creating a session."""
        serializer = EmailVerificationConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user_id = UUID(urlsafe_base64_decode(data["uid"]).decode("ascii"))
        except ValueError as error:
            raise ValidationError({"detail": INVALID_VERIFICATION}) from error

        user = (
            User.objects.select_for_update()
            .filter(pk=user_id, is_active=True, email_verification_pending=True)
            .first()
        )
        if (
            user is None
            or not email_verification_tokens.check_token(user, data["token"])
            or not user.check_password(data["password"])
        ):
            raise ValidationError({"detail": INVALID_VERIFICATION})

        user.email_verification_pending = False
        user.save(update_fields=["email_verification_pending", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetRequestView(PublicAuthView):
    """Send reset links to eligible users without disclosing them in the response."""

    throttle_scope = "password-reset-request"

    def post(self, request):
        """Accept a reset request for any syntactically valid email."""
        serializer = EmailLinkRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        frontend_url = auth_frontend_url()
        if frontend_url is None:
            return Response(
                {"detail": "Não foi possível solicitar um link agora. Tente mais tarde."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        for user in PasswordResetForm().get_users(serializer.validated_data["email"]):
            if not cache.add(f"password-reset-email:{user.pk}", True, RESET_EMAIL_COOLDOWN_SECONDS):
                continue
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_url = f"{frontend_url}/reset-password/{uid}/{token}"
            try:
                email = EmailMultiAlternatives(
                    subject="Redefina sua senha no Talent Passport",
                    body=f"Olá, {user.full_name}!\n\n"
                    "Recebemos uma solicitação para redefinir a senha da sua conta no "
                    "Talent Passport.\n\n"
                    f"Para criar uma nova senha, acesse o link abaixo:\n{reset_url}\n\n"
                    "Por segurança, este link é válido por uma hora.\n\n"
                    "Se você não fez essa solicitação, pode ignorar este e-mail. "
                    "Sua senha continuará a mesma.\n\n"
                    "Até mais,\nEquipe Kando",
                    to=[user.email],
                )
                html = render_to_string(
                    "users/emails/password_reset.html",
                    {"name": user.full_name, "reset_url": reset_url},
                )
                email.attach_alternative(html, "text/html")
                email.send()
            except Exception as error:  # pylint: disable=broad-exception-caught
                # Mail backend failures must not reveal which addresses have accounts.
                logger.error("Password reset email delivery failed (%s)", type(error).__name__)

        return Response({"detail": RESET_REQUEST_ACCEPTED})


class PasswordResetConfirmView(PublicAuthView):
    """Set a new local password using a valid, unexpired reset link."""

    throttle_scope = "password-reset-confirm"

    @transaction.atomic
    def post(self, request):
        """Validate and consume the token while holding a lock on the account."""
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user_id = UUID(urlsafe_base64_decode(data["uid"]).decode("ascii"))
        except ValueError as error:
            raise ValidationError({"detail": INVALID_RESET_LINK}) from error

        user = User.objects.select_for_update().filter(pk=user_id, is_active=True).first()
        if (
            user is None
            or not user.has_usable_password()
            or not default_token_generator.check_token(user, data["token"])
        ):
            raise ValidationError({"detail": INVALID_RESET_LINK})

        try:
            validate_password(data["password"], user=user)
        except DjangoValidationError as error:
            raise ValidationError({"password": error.messages}) from error

        if user.email_verification_pending and user.check_password(data["password"]):
            raise ValidationError(
                {"password": ["Escolha uma senha diferente da usada no cadastro."]}
            )

        user.set_password(data["password"])
        # Mailbox proof plus a new password can safely recover a pending signup.
        user.email_verification_pending = False
        user.save(update_fields=["password", "email_verification_pending", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)
