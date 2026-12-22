import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Alert, Anchor, Button, Group, Loader, Paper, Stack, Text, Title } from "@mantine/core";
import { ArrowLeft, ArrowSquareOut } from "@phosphor-icons/react";
import { getBugReportScreenshot } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";
import { formatDateTime } from "../format";
import BugReportsError from "./BugReportsError";
import { useBugReports } from "./useBugReports";
import "./bugReports.css";

function Field({ label, children }) {
  return (
    <Stack gap={2}>
      <Text size="sm" fw={600}>
        {label}
      </Text>
      {children}
    </Stack>
  );
}

// The image lives in a private bucket: the backend signs a link valid for
// 5 minutes, asked for only when this page opens. No Referer is sent, so the
// signed link never reaches another site.
function Screenshot({ reportId }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ key: null, url: null, error: null });
  const [failedUrl, setFailedUrl] = useState(null);
  const key = `${reportId}:${attempt}`;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let next;
      try {
        const response = await getBugReportScreenshot(reportId);
        next = { url: response.data.url, error: null };
      } catch (err) {
        next = {
          url: null,
          error: extractErrorMessage(err) || "Não foi possível carregar a imagem.",
        };
      }
      if (!cancelled) setState({ ...next, key: `${reportId}:${attempt}` });
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reportId, attempt]);

  if (state.key !== key) {
    return (
      <Group py="md">
        <Loader color="indigo" size="sm" />
      </Group>
    );
  }

  const failed = state.error || failedUrl === state.url;
  if (failed) {
    return (
      <Alert color="red" title="A imagem não carregou">
        <Stack gap="xs" align="flex-start">
          <Text size="sm">
            {state.error || "O link pode ter expirado ou o armazenamento não respondeu."}
          </Text>
          <Button size="xs" variant="white" color="red" onClick={() => setAttempt((n) => n + 1)}>
            Tentar de novo
          </Button>
        </Stack>
      </Alert>
    );
  }

  return (
    <Stack gap="xs" align="flex-start">
      <a href={state.url} target="_blank" rel="noopener noreferrer">
        <img
          src={state.url}
          alt="Imagem enviada com o reporte"
          referrerPolicy="no-referrer"
          className="bug-report__screenshot"
          onError={() => setFailedUrl(state.url)}
        />
      </a>
      <Group gap="xs">
        <Anchor
          href={state.url}
          target="_blank"
          rel="noopener noreferrer"
          size="sm"
          c="indigo.8"
        >
          <Group gap={4}>
            Abrir em tamanho real
            <ArrowSquareOut size={14} />
          </Group>
        </Anchor>
        <Text size="xs" c="dimmed">
          O link vale 5 minutos. Depois disso, recarregue a página.
        </Text>
      </Group>
    </Stack>
  );
}

// /admin/bug-reports/:reportId: everything one report carries, image included.
// The report comes from the list, like the prompt editor reads the catalog.
export default function BugReportDetail() {
  const { reportId } = useParams();
  const { reports, loading, error, forbidden } = useBugReports();
  const report = reports.find((item) => item.id === reportId) || null;

  return (
    <Stack gap="lg" maw={900}>
      <Anchor component={Link} to="/admin/bug-reports" size="sm" c="indigo.8">
        <Group gap={4}>
          <ArrowLeft size={14} />
          Reportes de erro
        </Group>
      </Anchor>

      {loading && (
        <Group justify="center" py="xl">
          <Loader color="indigo" />
        </Group>
      )}

      {!loading && error && <BugReportsError error={error} forbidden={forbidden} />}

      {!loading && !error && !report && (
        <Alert color="gray" title="Reporte não encontrado">
          Confira se o endereço está completo.
        </Alert>
      )}

      {report && (
        <>
          <Stack gap={4}>
            <Title order={2} className="bug-report__wrap">
              {report.title}
            </Title>
            <Text c="dimmed">Enviado em {formatDateTime(report.created_at)}</Text>
          </Stack>

          <Paper withBorder radius="md" p="md">
            <Stack gap="md">
              <Field label="Enviado por">
                {report.reporter ? (
                  <Text size="sm">
                    <Anchor
                      component={Link}
                      to={`/admin/users/${report.reporter.id}`}
                      c="indigo.9"
                      fw={600}
                    >
                      {report.reporter.full_name || report.reporter.email}
                    </Anchor>{" "}
                    <Text span size="sm" c="dimmed">
                      {report.reporter.email}
                    </Text>
                  </Text>
                ) : (
                  <Text size="sm" c="dimmed">
                    Anônimo
                  </Text>
                )}
              </Field>
              <Field label="E-mail para contato">
                {report.contact_email ? (
                  <Anchor href={`mailto:${report.contact_email}`} size="sm" c="indigo.9">
                    {report.contact_email}
                  </Anchor>
                ) : (
                  <Text size="sm" c="dimmed">
                    Não informado
                  </Text>
                )}
              </Field>
              <Field label="Descrição">
                {report.description ? (
                  <Text size="sm" className="bug-report__prose">
                    {report.description}
                  </Text>
                ) : (
                  <Text size="sm" c="dimmed">
                    Sem descrição.
                  </Text>
                )}
              </Field>
            </Stack>
          </Paper>

          <Stack gap="xs">
            <Title order={3}>Imagem</Title>
            {report.has_screenshot ? (
              <Screenshot reportId={report.id} />
            ) : (
              <Text size="sm" c="dimmed">
                Este reporte foi enviado sem imagem.
              </Text>
            )}
          </Stack>
        </>
      )}
    </Stack>
  );
}
