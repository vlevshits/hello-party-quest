import { TeamRosterTemplate } from "../types/team";

export const DEFAULT_ROSTER_TEMPLATES: TeamRosterTemplate[] = [
  {
    id: "template-standard-4",
    name: "Стандартный квиз (4 команды)",
    createdAt: 1700000000000,
    teams: [
      { id: "team-blue", name: "Синие Тигры", color: "#38bdf8", icon: "🐅" },
      { id: "team-violet", name: "Фиолетовые Лисы", color: "#a855f7", icon: "🦊" },
      { id: "team-emerald", name: "Изумрудные Драконы", color: "#10b981", icon: "🐉" },
      { id: "team-amber", name: "Золотые Соколы", color: "#f59e0b", icon: "🦅" },
    ],
  },
  {
    id: "template-duel-2",
    name: "Дуэль (2 команды)",
    createdAt: 1700000001000,
    teams: [
      { id: "team-red", name: "Красные Волки", color: "#ef4444", icon: "🐺" },
      { id: "team-cyan", name: "Синие Медведи", color: "#06b6d4", icon: "🐻" },
    ],
  },
  {
    id: "template-party-8",
    name: "Корпоратив (8 команд)",
    createdAt: 1700000002000,
    teams: [
      { id: "team-1", name: "Неоновые Барсы", color: "#38bdf8", icon: "🐆" },
      { id: "team-2", name: "Алые Пантеры", color: "#ef4444", icon: "🐆" },
      { id: "team-3", name: "Изумрудные Рыси", color: "#10b981", icon: "🐱" },
      { id: "team-4", name: "Янтарные Львы", color: "#f59e0b", icon: "🦁" },
      { id: "team-5", name: "Сиреневые Зубры", color: "#a855f7", icon: "🦬" },
      { id: "team-6", name: "Розовые Еноты", color: "#ec4899", icon: "🦝" },
      { id: "team-7", name: "Бирюзовые Дельфины", color: "#14b8a6", icon: "🐬" },
      { id: "team-8", name: "Солнечные Орлы", color: "#eab308", icon: "🦅" },
    ],
  },
  {
    id: "template-kids-4",
    name: "Детский праздник (4 команды)",
    createdAt: 1700000003000,
    teams: [
      { id: "team-k1", name: "Веселые Пингвины", color: "#3b82f6", icon: "🐧" },
      { id: "team-k2", name: "Храбрые Сурикаты", color: "#f97316", icon: "🦫" },
      { id: "team-k3", name: "Звездные Котята", color: "#8b5cf6", icon: "🐱" },
      { id: "team-k4", name: "Радужные Панды", color: "#10b981", icon: "🐼" },
    ],
  },
];

export const PRESET_TEAM_COLORS: string[] = [
  "#38bdf8", // Sky Blue
  "#a855f7", // Purple
  "#10b981", // Emerald Green
  "#f59e0b", // Amber Orange
  "#ef4444", // Red
  "#ec4899", // Pink
  "#06b6d4", // Cyan
  "#84cc16", // Lime
  "#eab308", // Yellow
  "#6366f1", // Indigo
  "#14b8a6", // Teal
  "#f97316", // Bright Orange
];
