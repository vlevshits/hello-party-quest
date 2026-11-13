import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { I18nProvider } from "./contexts/I18nContext";
import { ToastProvider } from "./contexts/ToastContext";
import { isProjectorView } from "./lib/appView";
import { AppView } from "./types/enums";
import "./index.css";

if (isProjectorView()) {
  document.documentElement.classList.add("projector-view");
  document.documentElement.setAttribute("data-view", AppView.Projector);
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <I18nProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </I18nProvider>
  </React.StrictMode>,
);
