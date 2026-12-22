import { Bug, ChartBar, ChatCenteredText, Users } from "@phosphor-icons/react";
import PromptList from "./prompts/PromptList";
import PromptEditor from "./prompts/PromptEditor";
import UserList from "./users/UserList";
import UserDetail from "./users/UserDetail";
import FlowDetail from "./users/FlowDetail";
import AnalysisList from "./analyses/AnalysisList";
import BugReportList from "./bugReports/BugReportList";
import BugReportDetail from "./bugReports/BugReportDetail";

// Sections of the admin panel. AppRoutes builds the /admin/<path> routes,
// AdminLayout the side menu, and AdminHome the cards from this list, so a new
// section only needs its page component(s) and one entry here.
//
// Each entry: path (URL segment under /admin), label, description, icon
// (a Phosphor icon component), Component (the section's index page) and
// optional children ([{ path, Component }], nested under the section path).
export const adminSections = [
  {
    path: "users",
    label: "Usuários",
    description:
      "O que cada pessoa enviou e recebeu em cada etapa, do currículo à trilha, e onde parou.",
    icon: Users,
    Component: UserList,
    children: [
      { path: ":userId", Component: UserDetail },
      { path: ":userId/:resumeId/:jobId", Component: FlowDetail },
    ],
  },
  {
    path: "prompts",
    label: "Prompts",
    description:
      "Textos e nível de raciocínio da IA em cada etapa do fluxo. Edite, compare e restaure versões.",
    icon: ChatCenteredText,
    Component: PromptList,
    children: [{ path: ":key", Component: PromptEditor }],
  },
  {
    path: "analyses",
    label: "Análises",
    description: "Relatórios e estudos produzidos pela equipe.",
    icon: ChartBar,
    Component: AnalysisList,
  },
  {
    path: "bug-reports",
    label: "Reportes de erro",
    description:
      "O que as pessoas enviaram pelo botão de reportar erro, com a imagem quando houver.",
    icon: Bug,
    Component: BugReportList,
    children: [{ path: ":reportId", Component: BugReportDetail }],
  },
];
