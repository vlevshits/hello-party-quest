import { Language } from "../hooks/useI18n";

const RU_PLURAL_ADJECTIVES = [
  "Лунные", "Сиреневые", "Быстрые", "Золотые", "Огненные",
  "Космические", "Изумрудные", "Снежные", "Солнечные", "Призрачные",
  "Янтарные", "Грозовые", "Серебряные", "Магические", "Алые",
  "Ночные", "Штормовые", "Лесные", "Храбрые", "Алмазные",
  "Неоновые", "Тайные", "Небесные", "Морские", "Морозные", "Дикие",
  "Звездные", "Радужные", "Кристальные", "Северные", "Веселые", "Атомные",
  "Сапфировые", "Рубиновые", "Теневые"
];

const RU_PLURAL_ANIMALS = [
  "лисы", "медведи", "волки", "соколы", "львы",
  "тигры", "дельфины", "барсы", "олени", "драконы",
  "еноты", "ястребы", "орлы", "пингвины", "грифы",
  "слоны", "киты", "филины", "барсуки", "койоты",
  "пантеры", "рыси", "зубры", "осоеды", "шмели",
  "бобры", "гепарды", "павлины", "хамелеоны", "носороги",
  "кенгуру", "пеликаны", "сурикаты", "корсаки"
];

const EN_ADJECTIVES = [
  "Lunar", "Lilac", "Swift", "Golden", "Fiery",
  "Cosmic", "Emerald", "Snowy", "Solar", "Phantom",
  "Amber", "Stormy", "Silver", "Magical", "Crimson",
  "Night", "Thunder", "Forest", "Brave", "Diamond",
  "Neon", "Secret", "Celestial", "Oceanic", "Frosty", "Wild",
  "Starlight", "Rainbow", "Crystal", "Northern", "Atomic", "Sapphire",
  "Ruby", "Shadow"
];

const EN_PLURAL_ANIMALS = [
  "Foxes", "Bears", "Wolves", "Falcons", "Lions",
  "Tigers", "Dolphins", "Leopards", "Deers", "Dragons",
  "Raccoons", "Hawks", "Eagles", "Penguins", "Vultures",
  "Elephants", "Whales", "Owls", "Badgers", "Coyotes",
  "Panthers", "Lynxes", "Bisons", "Cheetahs", "Peacocks",
  "Chameleons", "Rhinos", "Kangaroos", "Pelicans", "Meerkats"
];

/**
 * Generate a random team name (Plural Adjective + Plural Animal) ensuring unique adjectives across active teams.
 */
export function generateRandomTeamName(
  lang: Language = "ru",
  existingNames: Iterable<string> = []
): string {
  const isRu = lang === "ru";

  const adjectives = isRu ? RU_PLURAL_ADJECTIVES : EN_ADJECTIVES;
  const animals = isRu ? RU_PLURAL_ANIMALS : EN_PLURAL_ANIMALS;

  const usedAdjectives = new Set<string>();
  const usedAnimals = new Set<string>();

  for (const name of existingNames) {
    const parts = name.split(" ");
    if (parts.length >= 2 && parts[0]) {
      usedAdjectives.add(parts[0]);
      usedAnimals.add(parts.slice(1).join(" "));
    }
  }

  // Prefer adjectives and animals not yet used
  const availableAdjectives = adjectives.filter((a) => !usedAdjectives.has(a));
  const availableAnimals = animals.filter((a) => !usedAnimals.has(a));

  const selectedAdjList = availableAdjectives.length > 0 ? availableAdjectives : adjectives;
  const selectedAnimalList = availableAnimals.length > 0 ? availableAnimals : animals;

  const adj = selectedAdjList[Math.floor(Math.random() * selectedAdjList.length)];
  const animal = selectedAnimalList[Math.floor(Math.random() * selectedAnimalList.length)];

  return `${adj} ${animal}`;
}

export const generateRandomButtonName = generateRandomTeamName;
