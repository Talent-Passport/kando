import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Grid,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  Textarea,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { ArrowLeft, ClockCounterClockwise } from "@phosphor-icons/react";
import { getPromptCatalog, getPromptVersions, publishPrompt } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";
import { checkPlaceholders } from "../../../utils/promptPlaceholders";
import PlaceholderCheck from "./PlaceholderCheck";
import PublishModal from "./PublishModal";
import ReasoningField from "./ReasoningField";
import VersionModal from "./VersionModal";
import { reasoningLabel } from "./reasoningEffort";
import { formatCharCount, formatDateTime } from "../format";
import "./promptAdmin.css";

function requestErrorMessage(error, fallback) {
  if (error?.response?.status === 401) {
    return "Sua sessão expirou. Entre de novo para continuar.";
  }
  return extractErrorMessage(error) || fallback;
}

// /admin/prompts/:key: edit the active version (its text and reasoning level),
// browse the history, and publish or restore through PublishModal. Every
// publication is a new version.
export default function PromptEditor() {
  const { key } = useParams();
  const [spec, setSpec] = useState(null);
  const [versions, setVersions] = useState([]);
  const [draft, setDraft] = useState("");
  const [draftEffort, setDraftEffort] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [pending, setPending] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState(null);

  const active = versions.find((version) => version.is_active) || null;
  const activeText = active?.prompt_detail ?? "";
  const activeEffort = active?.reasoning_effort ?? "";
  const expected = useMemo(() => spec?.placeholders ?? [], [spec]);
  const draftCheck = useMemo(() => checkPlaceholders(draft, expected), [draft, expected]);
  const pendingCheck = useMemo(
    () => checkPlaceholders(pending?.text ?? "", expected),
    [pending, expected],
  );
  const isDirty = draft !== activeText || draftEffort !== activeEffort;

  const resetDraft = useCallback((version) => {
    setDraft(version?.prompt_detail ?? "");
    setDraftEffort(version?.reasoning_effort ?? "");
  }, []);

  // Loads the catalog entry and the versions; returns the active version.
  const load = useCallback(async () => {
    const [catalogResponse, versionsResponse] = await Promise.all([
      getPromptCatalog(),
      getPromptVersions(key),
    ]);
    const rows = versionsResponse.data || [];
    setSpec((catalogResponse.data || []).find((item) => item.key === key) || null);
    setVersions(rows);
    return rows.find((row) => row.is_active) || null;
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setNotice(null);
    load()
      .then((version) => {
        if (!cancelled) resetDraft(version);
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(requestErrorMessage(error, "Não foi possível carregar o prompt."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, resetDraft]);

  // Warn before closing or reloading the tab with unpublished edits.
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const openPublish = (next) => {
    setPublishError(null);
    setPending(next);
  };

  const handleRestore = (version) => {
    setViewing(null);
    openPublish({
      text: version.prompt_detail,
      effort: version.reasoning_effort ?? "",
      title: `Restaurar a v${version.version} como nova versão`,
      discardsDraft: isDirty,
    });
  };

  const handleConfirmPublish = async () => {
    setPublishing(true);
    setPublishError(null);
    try {
      const response = await publishPrompt(key, {
        text: pending.text,
        reasoningEffort: pending.effort,
      });
      const published = response.data;
      resetDraft(await load());
      setNotice(
        active && published.version === active.version
          ? { color: "blue", message: `Nada mudou em relação à versão ativa (v${published.version}).` }
          : { color: "green", message: `Versão v${published.version} publicada e ativa.` },
      );
      setPending(null);
    } catch (error) {
      setPublishError(requestErrorMessage(error, "Tente de novo em alguns instantes."));
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <Group justify="center" py="xl">
        <Loader color="indigo" />
      </Group>
    );
  }

  const backLink = (
    <Anchor component={Link} to="/admin/prompts" size="sm" c="indigo.8">
      <Group gap={4}>
        <ArrowLeft size={14} />
        Prompts
      </Group>
    </Anchor>
  );

  if (loadError) {
    return (
      <Stack gap="md" maw={1100}>
        {backLink}
        <Alert color="red" title="Erro">
          {loadError}
        </Alert>
      </Stack>
    );
  }

  if (!spec && versions.length === 0) {
    return (
      <Stack gap="md" maw={1100}>
        {backLink}
        <Alert color="gray" title="Prompt não encontrado">
          Não existe prompt com a chave {key}.
        </Alert>
      </Stack>
    );
  }

  return (
    <Stack gap="lg" maw={1400}>
      <Stack gap={4}>
        {backLink}
        <Group gap="sm" align="baseline">
          <Title order={2}>{spec?.label || key}</Title>
          <Text size="sm" c="dimmed" ff="monospace">
            {key}
          </Text>
        </Group>
        {spec?.description && <Text c="dimmed">{spec.description}</Text>}
      </Stack>

      {notice && (
        <Alert color={notice.color} withCloseButton onClose={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, lg: 8 }}>
          <Paper withBorder radius="md" p="md">
            <Stack gap="md">
              <Group justify="space-between">
                <Text fw={600}>
                  {active ? `Editando a partir da v${active.version}` : "Primeira versão"}
                </Text>
                <Text size="sm" c="dimmed">
                  {formatCharCount(draft)}
                  {isDirty && " · alterado"}
                </Text>
              </Group>
              <ReasoningField value={draftEffort} onChange={setDraftEffort} />
              <Textarea
                aria-label="Texto do prompt"
                value={draft}
                onChange={(event) => setDraft(event.currentTarget.value)}
                autosize
                minRows={18}
                maxRows={34}
                spellCheck={false}
                styles={{
                  input: {
                    fontFamily: "var(--mantine-font-family-monospace)",
                    fontSize: 13,
                    lineHeight: 1.5,
                  },
                }}
              />
              <PlaceholderCheck check={draftCheck} />
              <Group justify="flex-end" className="prompt-editor__actions">
                <Button
                  variant="default"
                  onClick={() => resetDraft(active)}
                  disabled={!isDirty}
                >
                  Descartar alterações
                </Button>
                <Button
                  color="indigo"
                  onClick={() =>
                    openPublish({
                      text: draft,
                      effort: draftEffort,
                      title: active ? "Publicar nova versão" : "Publicar a primeira versão",
                      discardsDraft: false,
                    })
                  }
                  disabled={!isDirty || !draft.trim() || draftCheck.missing.length > 0}
                >
                  Revisar e publicar
                </Button>
              </Group>
            </Stack>
          </Paper>
        </Grid.Col>

        <Grid.Col span={{ base: 12, lg: 4 }}>
          <Paper withBorder radius="md" p="md">
            <Stack gap="sm">
              <Group gap="xs">
                <ClockCounterClockwise size={18} />
                <Text fw={600}>Histórico</Text>
              </Group>
              {versions.length === 0 ? (
                <Text size="sm" c="dimmed">
                  Nenhuma versão publicada ainda.
                </Text>
              ) : (
                <Stack gap={4}>
                  {versions.map((version) => (
                    <UnstyledButton
                      key={version.id}
                      onClick={() => setViewing(version)}
                      className="prompt-history__item"
                      p="xs"
                    >
                      <Group justify="space-between" wrap="nowrap">
                        <Group gap="xs" wrap="nowrap">
                          <Text fw={600}>v{version.version}</Text>
                          {version.is_active && (
                            <Badge color="indigo" size="sm" tt="none">
                              ativa
                            </Badge>
                          )}
                        </Group>
                        <Text size="xs" c="dimmed">
                          {formatDateTime(version.created_at)}
                        </Text>
                      </Group>
                      {version.reasoning_effort && (
                        <Text size="xs" c="dimmed">
                          Raciocínio: {reasoningLabel(version.reasoning_effort)}
                        </Text>
                      )}
                    </UnstyledButton>
                  ))}
                </Stack>
              )}
            </Stack>
          </Paper>
        </Grid.Col>
      </Grid>

      <VersionModal
        version={viewing}
        activeText={activeText}
        activeEffort={activeEffort}
        onRestore={handleRestore}
        onClose={() => setViewing(null)}
      />
      <PublishModal
        opened={Boolean(pending)}
        title={pending?.title}
        activeText={activeText}
        nextText={pending?.text ?? ""}
        activeEffort={activeEffort}
        nextEffort={pending?.effort ?? ""}
        check={pendingCheck}
        discardsDraft={pending?.discardsDraft}
        publishing={publishing}
        error={publishError}
        onConfirm={handleConfirmPublish}
        onClose={() => {
          if (!publishing) setPending(null);
        }}
      />
    </Stack>
  );
}
