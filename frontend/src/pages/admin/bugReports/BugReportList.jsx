import { Link, useNavigate } from "react-router-dom";
import { Anchor, Group, Loader, Paper, Stack, Table, Text, Title } from "@mantine/core";
import { ImageSquare } from "@phosphor-icons/react";
import { formatDateTime } from "../format";
import BugReportsError from "./BugReportsError";
import { useBugReports } from "./useBugReports";
import "./bugReports.css";

// /admin/bug-reports: one row per report sent by the "reportar erro" button.
export default function BugReportList() {
  const navigate = useNavigate();
  const { reports, loading, error, forbidden } = useBugReports();

  return (
    <Stack gap="lg" maw={1100}>
      <Stack gap={4}>
        <Title order={2}>Reportes de erro</Title>
        <Text c="dimmed">
          O que as pessoas enviaram pelo botão de reportar erro, do mais novo para o mais antigo.
          Só leitura.
        </Text>
      </Stack>

      {loading && (
        <Group justify="center" py="xl">
          <Loader color="indigo" />
        </Group>
      )}

      {!loading && error && <BugReportsError error={error} forbidden={forbidden} />}

      {!loading && !error && (
        <Paper withBorder radius="md">
          <Table.ScrollContainer minWidth={720}>
            <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Reporte</Table.Th>
                  <Table.Th>Enviado por</Table.Th>
                  <Table.Th>Imagem</Table.Th>
                  <Table.Th>Data</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {reports.map((report) => (
                  <Table.Tr
                    key={report.id}
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(`/admin/bug-reports/${report.id}`)}
                  >
                    <Table.Td>
                      <Anchor
                        component={Link}
                        to={`/admin/bug-reports/${report.id}`}
                        fw={600}
                        c="indigo.9"
                        className="bug-report__wrap"
                        onClick={(event) => event.stopPropagation()}
                      >
                        {report.title}
                      </Anchor>
                      {report.description && (
                        <Text size="xs" c="dimmed" lineClamp={1} className="bug-report__wrap">
                          {report.description}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {report.reporter ? (
                        <>
                          <Text size="sm">{report.reporter.full_name || report.reporter.email}</Text>
                          <Text size="xs" c="dimmed">
                            {report.reporter.email}
                          </Text>
                        </>
                      ) : (
                        <Text size="sm" c="dimmed">
                          Anônimo
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      {report.has_screenshot ? (
                        <ImageSquare size={20} aria-label="Tem imagem" />
                      ) : (
                        <Text size="sm" c="dimmed">
                          —
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>{formatDateTime(report.created_at)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {reports.length === 0 && (
            <Text c="dimmed" ta="center" py="lg">
              Nenhum reporte enviado até agora.
            </Text>
          )}
        </Paper>
      )}
    </Stack>
  );
}
