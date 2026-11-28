import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { I18nProvider } from "./contexts/I18nContext";
import { ThemeProvider, applyInitialTheme } from "./contexts/ThemeContext";
import { ToastProvider } from "./contexts/ToastContext";
import { isProjectorView } from "./lib/appView";
import { AppView } from "./types/enums";
import "./index.css";

applyInitialTheme();

if (isProjectorView()) {
  document.documentElement.classList.add("projector-view");
  document.documentElement.setAttribute("data-view", AppView.Projector);
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
