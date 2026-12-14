import { Link } from "react-router-dom";
import { Button, Card, Group, SimpleGrid, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { adminSections } from "./adminSections";

// Landing page of the admin panel: one card per section.
export default function AdminHome() {
  return (
    <Stack gap="lg" maw={1100}>
      <Stack gap={4}>
        <Title order={2}>Painel de administração</Title>
        <Text c="dimmed">Ferramentas internas do Kando. Escolha uma seção.</Text>
      </Stack>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {adminSections.map(({ path, label, description, icon: Icon }) => (
          <Card key={path} withBorder radius="md" padding="lg">
            <Stack gap="sm" h="100%">
              <Group gap="sm">
                <ThemeIcon variant="light" color="indigo" size="lg" radius="md">
                  <Icon size={20} />
                </ThemeIcon>
                <Text fw={600}>{label}</Text>
              </Group>
              <Text size="sm" c="dimmed" style={{ flexGrow: 1 }}>
                {description}
              </Text>
              <Button component={Link} to={`/admin/${path}`} variant="light" color="indigo">
                Abrir
              </Button>
            </Stack>
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
