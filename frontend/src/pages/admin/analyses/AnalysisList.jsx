import { useEffect, useState } from "react";
import {
  Alert,
  Anchor,
  AspectRatio,
  Button,
  Card,
  Center,
  Group,
  Image,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { ArrowSquareOut, ChartBar, MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { createAnalysis, getAnalyses, updateAnalysis } from "../../../services/adminService";
import { extractErrorMessage } from "../../../utils/errors";
import {
  hasGoogleNotebookPickerConfig,
  pickGoogleNotebook,
  prepareGoogleNotebookPicker,
} from "../../../utils/googleNotebookPicker";

const emptyForm = { title: "", description: "", notebook_url: "", image_url: "", cover_image: "" };

function driveNotebookId(link) {
  try {
    const url = new URL(link);
    if (url.hostname === "colab.research.google.com") {
      return url.pathname.match(/^\/drive\/([\w-]+)/)?.[1];
    }
    if (url.hostname === "drive.google.com") {
      return url.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get("id");
    }
  } catch {
    // Links can be incomplete while the user is typing.
  }
  return undefined;
}

function AnalysisCard({ item, onEdit }) {
  const [imageError, setImageError] = useState(false);

  return (
    <Card withBorder radius="md" padding="lg" h="100%">
      <Card.Section>
        <AspectRatio ratio={16 / 9}>
          {(item.cover_image || item.image_url) && !imageError ? (
            <Image
              src={item.cover_image || item.image_url}
              alt=""
              fit="cover"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
            />
          ) : (
            <Center bg="indigo.0">
              <ThemeIcon variant="light" color="indigo" size={56} radius="md">
                <ChartBar size={28} />
              </ThemeIcon>
            </Center>
          )}
        </AspectRatio>
      </Card.Section>
      <Stack gap="sm" mt="md" style={{ flexGrow: 1 }}>
        <Text fw={600} size="lg">{item.title}</Text>
        {item.description && (
          <Text size="sm" c="dimmed" lineClamp={3}>{item.description}</Text>
        )}
        <Group justify="space-between" align="center" mt="auto" pt="sm">
          {item.notebook_url ? (
            <Anchor
              href={item.notebook_url}
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              c="indigo.8"
              aria-label={`Abrir notebook de ${item.title}`}
            >
              <Group gap={4}>
                Abrir notebook <ArrowSquareOut size={15} />
              </Group>
            </Anchor>
          ) : (
            <Text size="sm" c="dimmed">Notebook não informado</Text>
          )}
          <Button variant="subtle" color="indigo" size="xs" onClick={() => onEdit(item)}>
            Editar
          </Button>
        </Group>
      </Stack>
    </Card>
  );
}

// /admin/analyses: maintain analysis cards and their notebook references.
export default function AnalysisList() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [pickerReady, setPickerReady] = useState(false);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickerMessage, setPickerMessage] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    getAnalyses()
      .then((response) => {
        if (!cancelled) setItems(response.data || []);
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(extractErrorMessage(error) || "Não foi possível carregar as análises.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!modalOpen || !hasGoogleNotebookPickerConfig()) return undefined;
    let cancelled = false;
    setPickerLoading(true);
    prepareGoogleNotebookPicker()
      .then(() => { if (!cancelled) setPickerReady(true); })
      .catch(() => {
        if (!cancelled) setPickerMessage({ color: "red", text: "Não foi possível carregar o Google Drive." });
      })
      .finally(() => { if (!cancelled) setPickerLoading(false); });
    return () => { cancelled = true; };
  }, [modalOpen]);

  const query = search.trim().toLocaleLowerCase("pt-BR");
  const filtered = items.filter((item) =>
    `${item.title} ${item.description}`.toLocaleLowerCase("pt-BR").includes(query),
  );

  const openForm = (item = null) => {
    setEditing(item);
    setForm(item ? {
      title: item.title,
      description: item.description,
      notebook_url: item.notebook_url,
      image_url: item.image_url,
      cover_image: item.cover_image || "",
    } : emptyForm);
    setSaveError(null);
    setPickerMessage(null);
    setModalOpen(true);
  };

  const handlePickNotebook = async () => {
    setPicking(true);
    setPickerMessage(null);
    try {
      const result = await pickGoogleNotebook();
      if (!result) return;
      setForm((current) => {
        const sameNotebook = driveNotebookId(current.notebook_url) === result.fileId;
        return {
          ...current,
          notebook_url: sameNotebook ? current.notebook_url : result.notebookUrl,
          image_url: sameNotebook ? current.image_url : "",
          cover_image: result.coverImage || "",
        };
      });
      setPickerMessage(result.coverImage
        ? { color: "green", text: "Imagem do notebook selecionada para a capa." }
        : { color: "yellow", text: "Nenhuma imagem PNG ou JPEG de até 1 MB foi encontrada nos resultados salvos." });
    } catch (error) {
      setPickerMessage({ color: "red", text: error.message || "Não foi possível ler o notebook." });
    } finally {
      setPicking(false);
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      notebook_url: form.notebook_url.trim(),
      image_url: form.image_url.trim(),
      cover_image: form.cover_image,
    };
    try {
      if (editing) {
        await updateAnalysis(editing.id, payload);
      } else {
        await createAnalysis(payload);
      }
      setSearch("");
      setModalOpen(false);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setSaveError(extractErrorMessage(error) || "Não foi possível salvar a análise.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack gap="lg" maw={1100}>
      <Group justify="space-between" align="flex-start">
        <Stack gap={4}>
          <Title order={2} c="dark.9">Análises</Title>
          <Text c="dimmed">Relatórios e estudos produzidos pela equipe.</Text>
        </Stack>
        <Button color="indigo" leftSection={<Plus size={16} />} onClick={() => openForm()}>
          Adicionar análise
        </Button>
      </Group>

      <TextInput
        aria-label="Buscar análise"
        placeholder="Buscar análise..."
        leftSection={<MagnifyingGlass size={16} />}
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
        maw={400}
      />

      {loadError && (
        <Alert color="red" title="Erro">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{loadError}</Text>
            <Button variant="light" color="red" size="xs" onClick={() => setReloadKey((key) => key + 1)}>
              Tentar novamente
            </Button>
          </Stack>
        </Alert>
      )}

      {loading ? (
        <Group justify="center" py="xl"><Loader color="indigo" /></Group>
      ) : !loadError && (
        filtered.length ? (
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            {filtered.map((item) => (
              <AnalysisCard key={`${item.id}:${item.updated_at}`} item={item} onEdit={openForm} />
            ))}
          </SimpleGrid>
        ) : (
          <Text c="dimmed" size="sm" py="md">
            {query ? "Nenhuma análise encontrada." : "Nenhuma análise cadastrada."}
          </Text>
        )
      )}

      <Modal
        opened={modalOpen}
        onClose={() => { if (!saving && !picking) setModalOpen(false); }}
        title={editing ? "Editar análise" : "Adicionar análise"}
        centered
      >
        <form onSubmit={handleSave}>
          <Stack gap="md">
            {saveError && <Alert color="red" title="Erro">{saveError}</Alert>}
            {pickerMessage && <Alert color={pickerMessage.color}>{pickerMessage.text}</Alert>}
            <TextInput
              label="Nome da análise"
              required
              maxLength={200}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.currentTarget.value })}
            />
            <Textarea
              label="Descrição"
              autosize
              minRows={2}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.currentTarget.value })}
            />
            <TextInput
              label="Link do notebook"
              description="Opcional. Use um link HTTPS para abrir o notebook."
              placeholder="https://colab.research.google.com/..."
              type="url"
              maxLength={2048}
              value={form.notebook_url}
              onChange={(event) => {
                const notebookUrl = event.currentTarget.value;
                setForm((current) => {
                  const previousId = driveNotebookId(current.notebook_url);
                  return {
                    ...current,
                    notebook_url: notebookUrl,
                    cover_image: previousId && previousId === driveNotebookId(notebookUrl) ? current.cover_image : "",
                  };
                });
              }}
            />
            <Button
              variant="light"
              color="indigo"
              onClick={handlePickNotebook}
              loading={picking || pickerLoading}
              disabled={!pickerReady || saving}
            >
              Selecionar notebook no Google Drive
            </Button>
            <Text size="xs" c="dimmed">
              O Google permite ao Kando acessar e editar os arquivos selecionados; o Kando
              usa esse acesso apenas para ler a capa. A imagem salva fica visível para administradores.
            </Text>
            {!hasGoogleNotebookPickerConfig() && (
              <Text size="xs" c="dimmed">A seleção pelo Google Drive ainda não está configurada.</Text>
            )}
            {form.cover_image && (
              <Image src={form.cover_image} alt="Capa extraída do notebook" mah={180} fit="contain" />
            )}
            <TextInput
              label="Link da imagem de capa"
              description="Opcional. Use um link HTTPS direto para a imagem."
              placeholder="https://exemplo.com/imagem.png"
              type="url"
              maxLength={2048}
              value={form.image_url}
              onChange={(event) => setForm({ ...form, image_url: event.currentTarget.value, cover_image: "" })}
            />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setModalOpen(false)} disabled={saving || picking}>Cancelar</Button>
              <Button type="submit" color="indigo" loading={saving} disabled={!form.title.trim() || picking}>
                Salvar
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
