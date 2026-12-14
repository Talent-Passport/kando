import { Link, Navigate } from "react-router-dom";
import { Button, Center, Paper, Stack, Text, Title } from "@mantine/core";
import useAuth from "../../hooks/useAuth";
import useCurrentUser from "../../hooks/useCurrentUser";
import LoadingSpinner from "../ui/LoadingSpinner";
import { extractErrorMessage } from "../../utils/errors";

function AccessNotice({ title, message, linkTo, linkLabel }) {
  return (
    <Center mih="100svh" p="md" w="100%">
      <Paper withBorder radius="md" p="xl" maw={440}>
        <Stack gap="sm" align="center">
          <Title order={3}>{title}</Title>
          <Text c="dimmed" fw={400}>
            {message}
          </Text>
          <Button component={Link} to={linkTo} color="indigo">
            {linkLabel}
          </Button>
        </Stack>
      </Paper>
    </Center>
  );
}

// Route guard for /admin. The backend checks is_staff on every admin call;
// this only keeps non-staff users away from a panel they can't use.
// Props: children (the admin layout).
export default function AdminRoute({ children }) {
  const { isAuthenticated } = useAuth();
  const { isStaff, loading, error } = useCurrentUser();

  if (!isAuthenticated) return <Navigate to="/login" replace />;

  if (loading) {
    return (
      <Center mih="100svh" w="100%">
        <LoadingSpinner />
      </Center>
    );
  }

  if (error?.response?.status === 401) {
    return (
      <AccessNotice
        title="Sua sessão expirou"
        message="Entre de novo para acessar o painel de administração."
        linkTo="/login"
        linkLabel="Ir para o login"
      />
    );
  }

  if (error) {
    return (
      <AccessNotice
        title="Não foi possível verificar seu acesso"
        message={extractErrorMessage(error) || "Tente de novo em alguns instantes."}
        linkTo="/dashboard"
        linkLabel="Voltar ao app"
      />
    );
  }

  if (!isStaff) {
    return (
      <AccessNotice
        title="Área restrita a administradores"
        message="Sua conta não tem acesso ao painel de administração."
        linkTo="/dashboard"
        linkLabel="Voltar ao app"
      />
    );
  }

  return children;
}
