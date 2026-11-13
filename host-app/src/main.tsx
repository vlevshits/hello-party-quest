import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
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
    <ToastProvider>
      <App />
    </ToastProvider>
  </React.StrictMode>,
);
