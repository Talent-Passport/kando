import { BrowserRouter } from "react-router-dom";
import { MantineProvider } from "@mantine/core";
import { Toaster } from "react-hot-toast";
import AppRoutes from "./routes/AppRoutes";
import BugReportButton from "./components/layout/BugReportButton";

function App() {
  return (
    <MantineProvider>
      <BrowserRouter>
        <AppRoutes />
        <BugReportButton />
        <Toaster
          position="top-right"
          containerStyle={{ top: 64, left: 12, right: 12, zIndex: 11000 }}
          toastOptions={{
            style: {
              maxWidth: "min(420px, calc(100vw - 24px))",
              overflowWrap: "anywhere",
              whiteSpace: "pre-line",
            },
          }}
        />
      </BrowserRouter>
    </MantineProvider>
  );
}

export default App;
