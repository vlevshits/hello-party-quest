import { AppView } from "@/types/enums";

export function getAppView(search: string = typeof window !== "undefined" ? window.location.search : ""): AppView {
  const params = new URLSearchParams(search);
  return params.get("view") === AppView.Projector ? AppView.Projector : AppView.Operator;
}

export function isProjectorView(search?: string): boolean {
  return getAppView(search) === AppView.Projector;
}

