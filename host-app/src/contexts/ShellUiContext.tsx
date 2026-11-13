import React, { createContext, useContext, useMemo, useState } from "react";
import { useEventCallback } from "@/hooks/infra/useEventCallback";
import { ModalId } from "@/types/enums";

export interface ShellUiStateValue {
  isSidebarOpen: boolean;
  openModal: ModalId | null;
}

export interface ShellUiActionsValue {
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  openModal: (modal: ModalId) => void;
  closeModal: () => void;
}

const ShellUiStateContext = createContext<ShellUiStateValue | null>(null);
const ShellUiActionsContext = createContext<ShellUiActionsValue | null>(null);

export function ShellUiProvider({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [activeModal, setActiveModal] = useState<ModalId | null>(null);

  const toggleSidebar = useEventCallback(() => {
    setIsSidebarOpen((prev) => !prev);
  });

  const setSidebarOpen = useEventCallback((open: boolean) => {
    setIsSidebarOpen(open);
  });

  const openModal = useEventCallback((modal: ModalId) => {
    setActiveModal(modal);
  });

  const closeModal = useEventCallback(() => {
    setActiveModal(null);
  });

  const stateValue = useMemo<ShellUiStateValue>(
    () => ({
      isSidebarOpen,
      openModal: activeModal,
    }),
    [isSidebarOpen, activeModal]
  );

  const actionsValue = useMemo<ShellUiActionsValue>(
    () => ({
      toggleSidebar,
      setSidebarOpen,
      openModal,
      closeModal,
    }),
    [toggleSidebar, setSidebarOpen, openModal, closeModal]
  );

  return (
    <ShellUiStateContext.Provider value={stateValue}>
      <ShellUiActionsContext.Provider value={actionsValue}>
        {children}
      </ShellUiActionsContext.Provider>
    </ShellUiStateContext.Provider>
  );
}

export function useShellUiState(): ShellUiStateValue {
  const ctx = useContext(ShellUiStateContext);
  if (!ctx) {
    throw new Error("useShellUiState must be used within a ShellUiProvider");
  }
  return ctx;
}

export function useShellUiActions(): ShellUiActionsValue {
  const ctx = useContext(ShellUiActionsContext);
  if (!ctx) {
    throw new Error("useShellUiActions must be used within a ShellUiProvider");
  }
  return ctx;
}
