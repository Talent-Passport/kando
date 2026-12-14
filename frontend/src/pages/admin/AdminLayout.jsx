import { Link, Outlet, useLocation } from "react-router-dom";
import { AppShell, Burger, Button, Group, NavLink, Text, UnstyledButton } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { ArrowLeft, House } from "@phosphor-icons/react";
import logo from "../../assets/logo-indigo.svg";
import { adminSections } from "./adminSections";
import "./AdminLayout.css";

// Shell of the admin panel: top bar, side menu built from adminSections, and
// the current section in <Outlet />.
export default function AdminLayout() {
  const { pathname } = useLocation();
  const [menuOpened, { toggle: toggleMenu, close: closeMenu }] = useDisclosure();

  return (
    <AppShell
      className="admin-shell"
      header={{ height: 56 }}
      navbar={{ width: 248, breakpoint: "sm", collapsed: { mobile: !menuOpened } }}
      padding="lg"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger
              opened={menuOpened}
              onClick={toggleMenu}
              hiddenFrom="sm"
              size="sm"
              aria-label={menuOpened ? "Fechar menu do painel" : "Abrir menu do painel"}
            />
            <UnstyledButton component={Link} to="/admin" onClick={closeMenu}>
              <Group gap={8} wrap="nowrap">
                <img src={logo} alt="" width={28} height={28} />
                <Text fw={700} c="indigo.9">
                  Kando · Admin
                </Text>
              </Group>
            </UnstyledButton>
          </Group>
          <Button
            component={Link}
            to="/dashboard"
            variant="subtle"
            color="indigo"
            leftSection={<ArrowLeft size={16} />}
          >
            Voltar ao app
          </Button>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm" aria-label="Seções do painel">
        <NavLink
          component={Link}
          to="/admin"
          label="Início"
          leftSection={<House size={18} />}
          active={pathname === "/admin" || pathname === "/admin/"}
          color="indigo"
          onClick={closeMenu}
        />
        {adminSections.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            component={Link}
            to={`/admin/${path}`}
            label={label}
            leftSection={<Icon size={18} />}
            active={pathname.startsWith(`/admin/${path}`)}
            color="indigo"
            onClick={closeMenu}
          />
        ))}
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
