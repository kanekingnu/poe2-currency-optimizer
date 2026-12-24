/**
 * 通貨取引所で、その通貨を 1 個受け取るのにかかるゴールド。渡す側にはかからない。
 * 出典: https://poe2db.tw/Currency_Exchange （2026-12-23 時点、パッチ 1.0）
 * ゲームの更新で変わりうる。載っていない通貨は「不明」として扱い、推測しない。
 */
const GOLD_PER_UNIT: Record<string, number> = {
  "Orb of Augmentation": 20,
  "Greater Orb of Augmentation": 60,
  "Perfect Orb of Augmentation": 180,
  "Orb of Transmutation": 50,
  "Greater Orb of Transmutation": 150,
  "Perfect Orb of Transmutation": 450,
  "Regal Orb": 120,
  "Greater Regal Orb": 360,
  "Perfect Regal Orb": 1000,
  "Exalted Orb": 120,
  "Greater Exalted Orb": 360,
  "Perfect Exalted Orb": 1000,
  "Chaos Orb": 160,
  "Greater Chaos Orb": 500,
  "Perfect Chaos Orb": 1500,
  "Vaal Orb": 160,
  "Orb of Alchemy": 200,
  "Divine Orb": 800,
  "Orb of Chance": 1000,
  "Orb of Annulment": 1000,
  "Artificer's Orb": 1000,
  "Fracturing Orb": 1000,
  "Hinekora's Lock": 6000,
  "Mirror of Kalandra": 25000,
  "Cryptic Key": 2500,
  "Lesser Jeweller's Orb": 200,
  "Greater Jeweller's Orb": 600,
  "Perfect Jeweller's Orb": 1000,
  "Armourer's Scrap": 250,
  "Blacksmith's Whetstone": 500,
  "Arcanist's Etcher": 500,
  "Glassblower's Bauble": 750,
  "Gemcutter's Prism": 1000,
  "Scroll of Wisdom": 1,
  "Omen of Abyssal Echoes": 1000,
  "Omen of the Sovereign": 1000,
  "Omen of the Liege": 1000,
  "Omen of the Blackblooded": 1000,
  "Omen of Putrefaction": 1000,
  "Omen of Light": 1000,
  "Omen of Sinistral Necromancy": 1000,
  "Omen of Dextral Necromancy": 1000,
  "Omen of Sinistral Alchemy": 120,
  "Omen of Dextral Alchemy": 120,
  "Omen of Sinistral Coronation": 120,
  "Omen of Dextral Coronation": 120,
  "Omen of Homogenising Coronation": 120,
  "Omen of Refreshment": 120,
  "Omen of Resurgence": 120,
  "Omen of Corruption": 450,
  "Omen of Amelioration": 450,
  "Omen of Sinistral Exaltation": 450,
  "Omen of Dextral Exaltation": 450,
  "Omen of Homogenising Exaltation": 600,
  "Omen of Catalysing Exaltation": 600,
  "Omen of Greater Annulment": 920,
  "Omen of Whittling": 800,
  "Omen of Sinistral Erasure": 1000,
  "Omen of Dextral Erasure": 1000,
  "Omen of Chaotic Rarity": 450,
  "Omen of Chaotic Quantity": 450,
  "Omen of Chaotic Monsters": 450,
  "Omen of Chaotic Effectiveness": 450,
  "Omen of Sinistral Annulment": 1000,
  "Omen of Dextral Annulment": 1000,
  "Omen of Chance": 1000,
  "Omen of the Ancients": 250,
  "Omen of Dextral Crystallisation": 800,
  "Omen of Sinistral Crystallisation": 800,
  "Omen of Greater Exaltation": 120,
  "Omen of the Blessed": 800,
  "Omen of Sanctification": 1000,
  "Omen of Gambling": 120,
  "Omen of Bartering": 120,
  "Omen of Answered Prayers": 500,
  "Omen of the Hunt": 500,
  "Omen of Reinforcements": 500,
  "Omen of Secret Compartments": 500,
  "Vaal Armourer's Infuser": 250,
  "Vaal Blacksmith's Infuser": 250,
  "Vaal Arcanist's Infuser": 250,
  "Vaal Catalysing Infuser": 250,
  "Ancient Infuser": 250,
  "Preserved Jawbone": 540,
  "Ancient Jawbone": 1500,
  "Preserved Rib": 540,
  "Ancient Rib": 1500,
  "Preserved Collarbone": 540,
  "Ancient Collarbone": 1500,
  "Preserved Cranium": 540,
  "Preserved Vertebrae": 540,
};

export function goldPerUnit(name: string): number | null {
  return Object.hasOwn(GOLD_PER_UNIT, name) ? GOLD_PER_UNIT[name]! : null;
}

/** 順に受け取る通貨と個数から、合計のゴールドを求める。1 つでも不明なら null。 */
export function totalGold(received: { name: string; amount: number }[]): number | null {
  let total = 0;
  for (const { name, amount } of received) {
    const fee = goldPerUnit(name);
    if (fee === null) return null;
    total += fee * amount;
  }
  return total;
}
