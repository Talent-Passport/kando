import { ChatCenteredText } from "@phosphor-icons/react";
import PromptList from "./prompts/PromptList";
import PromptEditor from "./prompts/PromptEditor";

// Sections of the admin panel. AppRoutes builds the /admin/<path> routes,
// AdminLayout the side menu, and AdminHome the cards from this list, so a new
// section only needs its page component(s) and one entry here.
//
// Each entry: path (URL segment under /admin), label, description, icon
// (a Phosphor icon component), Component (the section's index page) and
// optional children ([{ path, Component }], nested under the section path).
export const adminSections = [
  {
    path: "prompts",
    label: "Prompts",
    description:
      "Textos enviados à IA em cada etapa do fluxo. Edite, compare e restaure versões.",
    icon: ChatCenteredText,
    Component: PromptList,
    children: [{ path: ":key", Component: PromptEditor }],
  },
];
