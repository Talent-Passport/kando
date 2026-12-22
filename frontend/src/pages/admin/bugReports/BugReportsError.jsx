import { Alert, Code, Text } from "@mantine/core";

// Error box shared by the bug report pages. A 403 gets its own explanation:
// being staff is not enough, the account also needs the Django permission.
export default function BugReportsError({ error, forbidden }) {
  if (forbidden) {
    return (
      <Alert color="orange" title="Sua conta não tem acesso aos reportes">
        <Text size="sm">
          Ser administrador não basta: a conta também precisa da permissão{" "}
          <Code>bug_reports | bug report | Can view bug report</Code>. Peça para quem cuida do
          backend liberar essa permissão na sua conta.
        </Text>
      </Alert>
    );
  }
  return (
    <Alert color="red" title="Erro">
      {error}
    </Alert>
  );
}
