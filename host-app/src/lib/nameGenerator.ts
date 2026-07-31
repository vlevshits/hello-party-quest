import { NamingMode } from "../types/enums";
import { Language } from "../hooks/useI18n";
import { ButtonBox } from "../modes/types";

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

const RU_SINGULAR_ADJECTIVES = [
  "Лунный", "Сиреневый", "Быстрый", "Золотой", "Огненный",
  "Космический", "Изумрудный", "Снежный", "Солнечный", "Призрачный",
  "Янтарный", "Грозовой", "Серебряный", "Магический", "Алый",
  "Ночной", "Штормовой", "Лесной", "Храбрый", "Алмазный",
  "Неоновый", "Тайный", "Небесный", "Морской", "Морозный", "Дикий",
  "Звездный", "Радужный", "Кристальный", "Северный", "Веселый", "Атомный",
  "Сапфировый", "Рубиновый", "Теневой"
];

const RU_SINGULAR_ANIMALS = [
  "лис", "медведь", "волк", "сокол", "лев",
  "тигр", "дельфин", "барс", "олень", "дракон",
  "енот", "ястреб", "орел", "пингвин", "гриф",
  "слон", "кит", "филин", "барсук", "койот",
  "пантер", "рысь", "зубр", "осоед", "шмель",
  "бобр", "гепард", "павлин", "хамелеон", "носорог",
  "кенгуру", "пеликан", "сурикат", "корсак"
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

const EN_SINGULAR_ANIMALS = [
  "Fox", "Bear", "Wolf", "Falcon", "Lion",
  "Tiger", "Dolphin", "Leopard", "Deer", "Dragon",
  "Raccoon", "Hawk", "Eagle", "Penguin", "Vulture",
  "Elephant", "Whale", "Owl", "Badger", "Coyote",
  "Panther", "Lynx", "Bison", "Cheetah", "Peacock",
  "Chameleon", "Rhino", "Kangaroo", "Pelican", "Meerkat"
];

/**
 * Generate a random button name (Adjective + Animal) ensuring unique adjectives across active buttons.
 */
export function generateRandomButtonName(
  mode: NamingMode,
  lang: Language = "ru",
  existingNames: Iterable<string> = []
): string {
  const isRu = lang === "ru";
  const isTeam = mode === NamingMode.Team;

  let adjectives: string[];
  let animals: string[];

  if (isRu) {
    adjectives = isTeam ? RU_PLURAL_ADJECTIVES : RU_SINGULAR_ADJECTIVES;
    animals = isTeam ? RU_PLURAL_ANIMALS : RU_SINGULAR_ANIMALS;
  } else {
    adjectives = EN_ADJECTIVES;
    animals = isTeam ? EN_PLURAL_ANIMALS : EN_SINGULAR_ANIMALS;
  }

  const usedAdjectives = new Set<string>();
  const usedAnimals = new Set<string>();

  for (const name of existingNames) {
    const parts = name.split(" ");
    if (parts.length >= 2) {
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

/**
 * Regenerate names for all button boxes in the array ensuring every button gets a unique adjective.
 */
export function regenerateAllButtonNames(
  boxes: ButtonBox[],
  mode: NamingMode,
  lang: Language = "ru"
): ButtonBox[] {
  const usedNames: string[] = [];

  return boxes.map((box) => {
    const newName = generateRandomButtonName(mode, lang, usedNames);
    usedNames.push(newName);
    return {
      ...box,
      name: newName
    };
  });
}
