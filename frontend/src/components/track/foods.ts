/**
 * Foods for the nutrition tracker, per 100 g as eaten (ruti as atta, soya chunks dry).
 * Values: USDA FoodData Central (public domain); `source` names the exact entry. Where a local fish or
 * vegetable has no entry, the closest one is used (rui = carp, hilsa = shad, pangas = catfish).
 * null = not measured, which is not the same as zero. Serving sizes are our own household estimates.
 */
export const NUTRIENT_ORDER = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'iron', 'zinc', 'calcium', 'vita', 'folate', 'vitc'] as const
export type NutrientId = (typeof NUTRIENT_ORDER)[number]
export type FoodGroup = 'meal' | 'grain' | 'dal' | 'animal' | 'veg' | 'fruit' | 'snack'
export type Avoid = 'soy' | 'peanut' | 'milk' | 'egg' | 'fish' | 'meat'

export interface Food {
  id: string
  en: string
  bn: string
  emoji: string
  group: FoodGroup
  /** Grams in one serving. */
  grams: number
  unit_en: string
  unit_bn: string
  avoid: Avoid | ''
  /** In NUTRIENT_ORDER. */
  per100: Array<number | null>
  source: string
}

export const FOODS: Food[] = [
  { id: 'rice', en: "Rice", bn: "ভাত", emoji: '🍚', group: 'grain', grams: 250, unit_en: 'plate', unit_bn: 'প্লেট', avoid: '', per100: [130, 2.38, 28.6, 0.21, null, 0.2, 0.42, 3, 0, 2, 0], source: "Rice, white, medium-grain, cooked, unenriched (USDA SR Legacy 168930)" },
  { id: 'ruti', en: "Ruti (atta)", bn: "রুটি (আটা)", emoji: '🫓', group: 'grain', grams: 40, unit_en: 'ruti', unit_bn: 'টি', avoid: '', per100: [340, 13.2, 72, 2.5, 10.7, 3.6, 2.6, 34, 0, 44, 0], source: "Wheat flour, whole-grain (Includes foods for USDA's Food Distribution Program) (USDA SR Legacy 168893)" },
  { id: 'paratha', en: "Paratha", bn: "পরোটা", emoji: '🫓', group: 'grain', grams: 80, unit_en: 'paratha', unit_bn: 'টি', avoid: '', per100: [326, 6.36, 45.4, 13.2, 9.6, 1.61, 0.82, 25, 2, 10, 0], source: "Bread, paratha, whole wheat, commercially prepared, frozen (USDA SR Legacy 174076)" },
  { id: 'bread', en: "White bread", bn: "পাউরুটি", emoji: '🍞', group: 'grain', grams: 30, unit_en: 'slice', unit_bn: 'স্লাইস', avoid: '', per100: [275, 9.1, 55.7, 1.2, 2.2, 1.4, 0.84, 86, 0, 24, 0], source: "Bread, pita, white, unenriched (USDA SR Legacy 172816)" },
  { id: 'noodles', en: "Noodles", bn: "নুডলস", emoji: '🍜', group: 'grain', grams: 200, unit_en: 'bowl', unit_bn: 'বাটি', avoid: 'egg', per100: [138, 4.54, 25.2, 2.07, 1.2, 0.6, 0.65, 12, 6, 7, 0], source: "Noodles, egg, unenriched, cooked, without added salt (USDA SR Legacy 168926)" },
  { id: 'puffed_rice', en: "Muri", bn: "মুড়ি", emoji: '🍚', group: 'grain', grams: 25, unit_en: 'bowl', unit_bn: 'বাটি', avoid: '', per100: [371, 6.9, 83.6, 1, 1.1, 0.48, 1.31, 5, null, null, null], source: "Rice, puffed, white (Foundation Foods)" },
  { id: 'potato', en: "Potato", bn: "আলু", emoji: '🥔', group: 'veg', grams: 100, unit_en: 'medium', unit_bn: 'টি', avoid: '', per100: [86, 1.71, 20, 0.1, 1.8, 0.31, 0.27, 8, 0, 9, 7.4], source: "Potatoes, boiled without skin (USDA SR Legacy)" },
  { id: 'lentils', en: "Red lentil dal, thick", bn: "ঘন মসুর ডাল", emoji: '🍲', group: 'dal', grams: 150, unit_en: 'bowl', unit_bn: 'বাটি', avoid: '', per100: [116, 9.02, 20.1, 0.38, 7.9, 3.33, 1.27, 19, 0, 181, 1.5], source: "Lentils, mature seeds, cooked, boiled, without salt (USDA SR Legacy 172421)" },
  { id: 'mung', en: "Moong dal, thick", bn: "ঘন মুগ ডাল", emoji: '🍲', group: 'dal', grams: 150, unit_en: 'bowl', unit_bn: 'বাটি', avoid: '', per100: [105, 7.02, 19.2, 0.38, 7.6, 1.4, 0.84, 27, 1, 159, 1], source: "Mung beans, mature seeds, cooked, boiled, without salt (USDA SR Legacy 174257)" },
  { id: 'mashkalai', en: "Mashkalai dal, thick", bn: "ঘন মাষকলাই ডাল", emoji: '🍲', group: 'dal', grams: 150, unit_en: 'bowl', unit_bn: 'বাটি', avoid: '', per100: [105, 7.54, 18.3, 0.55, 6.4, 1.75, 0.83, 53, 2, 94, 1], source: "Mungo beans, mature seeds, cooked, boiled, without salt (USDA SR Legacy 172427)" },
  { id: 'chickpeas', en: "Chola (chickpeas)", bn: "ছোলা", emoji: '🫘', group: 'dal', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [164, 8.86, 27.4, 2.59, 7.6, 2.89, 1.53, 49, 1, 172, 1.3], source: "Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt (USDA SR Legacy 173757)" },
  { id: 'soybean', en: "Soybeans, boiled", bn: "সেদ্ধ সয়াবিন", emoji: '🫘', group: 'dal', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: 'soy', per100: [172, 18.2, 8.36, 8.97, 6, 5.14, 1.15, 102, 0, 54, 1.7], source: "Soybeans, mature cooked, boiled, without salt (USDA SR Legacy 174271)" },
  { id: 'soya_chunks', en: "Soya chunks (dry weight)", bn: "সয়াবিন বড়ি (শুকনো ওজন)", emoji: '🟤', group: 'dal', grams: 25, unit_en: 'handful', unit_bn: 'মুঠো', avoid: 'soy', per100: [327, 51.5, 33.9, 1.22, 17.5, 9.24, 2.46, 241, 2, 305, 0], source: "Soy flour, defatted (USDA SR Legacy 174275)" },
  { id: 'peas', en: "Green peas", bn: "মটরশুঁটি", emoji: '🫛', group: 'dal', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [84, 5.36, 15.63, 0.22, 5.5, 1.54, 1.19, 27, 40, 63, 14.2], source: "Peas, green, boiled (USDA SR Legacy)" },
  { id: 'peanut', en: "Peanuts", bn: "চিনাবাদাম", emoji: '🥜', group: 'dal', grams: 25, unit_en: 'handful', unit_bn: 'মুঠো', avoid: 'peanut', per100: [587, 24.4, 21.3, 49.7, 8.4, 1.58, 2.77, 58, 0, 97, 0], source: "Peanuts, all types, dry-roasted, without salt (USDA SR Legacy 173806)" },
  { id: 'egg', en: "Egg, boiled", bn: "সেদ্ধ ডিম", emoji: '🥚', group: 'animal', grams: 50, unit_en: 'egg', unit_bn: 'টি', avoid: 'egg', per100: [155, 12.6, 1.12, 10.6, 0, 1.19, 1.05, 50, 149, 44, 0], source: "Egg, whole, cooked, hard-boiled (USDA SR Legacy 173424)" },
  { id: 'egg_fried', en: "Egg, fried", bn: "ভাজা ডিম", emoji: '🍳', group: 'animal', grams: 50, unit_en: 'egg', unit_bn: 'টি', avoid: 'egg', per100: [196, 13.6, 0.83, 14.8, 0, 1.89, 1.39, 62, 219, 51, 0], source: "Egg, whole, cooked, fried (USDA SR Legacy 173423)" },
  { id: 'rui', en: "Rui fish", bn: "রুই মাছ", emoji: '🐟', group: 'animal', grams: 60, unit_en: 'piece', unit_bn: 'টুকরা', avoid: 'fish', per100: [162, 22.86, 0, 7.17, 0, 1.59, 1.89, 52, 9, 17, 1.7], source: "Fish, carp, cooked, dry heat (USDA SR Legacy)" },
  { id: 'pangas', en: "Pangas fish", bn: "পাঙ্গাস মাছ", emoji: '🐟', group: 'animal', grams: 60, unit_en: 'piece', unit_bn: 'টুকরা', avoid: 'fish', per100: [144, 18.44, 0, 7.19, 0, 0.28, 0.58, 9, 1, 12, 0], source: "Fish, catfish, channel, farmed, cooked (USDA SR Legacy)" },
  { id: 'tilapia', en: "Tilapia", bn: "তেলাপিয়া", emoji: '🐟', group: 'animal', grams: 60, unit_en: 'piece', unit_bn: 'টুকরা', avoid: 'fish', per100: [128, 26.15, 0, 2.65, 0, 0.69, 0.41, 14, 0, 6, 0], source: "Fish, tilapia, cooked (USDA SR Legacy)" },
  { id: 'hilsa', en: "Hilsa", bn: "ইলিশ", emoji: '🐟', group: 'animal', grams: 60, unit_en: 'piece', unit_bn: 'টুকরা', avoid: 'fish', per100: [252, 21.71, 0, 17.65, 0, 1.24, 0.47, 60, 36, 17, 0], source: "Fish, shad, american, cooked (USDA SR Legacy)" },
  { id: 'shrimp', en: "Shrimp", bn: "চিংড়ি", emoji: '🦐', group: 'animal', grams: 50, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: 'fish', per100: [99, 23.98, 0.2, 0.28, 0, 0.51, 1.64, 71, null, null, null], source: "Crustaceans, shrimp, cooked (USDA SR Legacy)" },
  { id: 'chicken', en: "Chicken", bn: "মুরগি", emoji: '🍗', group: 'animal', grams: 60, unit_en: 'piece', unit_bn: 'টুকরা', avoid: 'meat', per100: [177, 27.3, 0, 6.71, 0, 1.17, 1.99, 14, 15, 6, 0], source: "Chicken, broilers or fryers, meat only, cooked, stewed (USDA SR Legacy 171451)" },
  { id: 'beef', en: "Beef", bn: "গরুর মাংস", emoji: '🥩', group: 'animal', grams: 60, unit_en: '2 pieces', unit_bn: '২ টুকরা', avoid: 'meat', per100: [233, 28.2, 0, 12.5, 0, 2.79, 6.27, 15, 4, 7, 0], source: "Beef, composite of trimmed retail cuts, separable lean and fat, trimmed to 0\" fat, choice, cooked (USDA SR Legacy 170206)" },
  { id: 'lal_shak', en: "Lal shak", bn: "লাল শাক", emoji: '🥬', group: 'veg', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [21, 2.11, 4.11, 0.18, null, 2.26, 0.88, 209, 139, 57, 41.1], source: "Amaranth leaves, cooked, boiled, drained, with salt (USDA SR Legacy 168492)" },
  { id: 'palong_shak', en: "Palong shak (spinach)", bn: "পালং শাক", emoji: '🥬', group: 'veg', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [23, 2.97, 3.75, 0.26, 2.4, 3.57, 0.76, 136, 524, 146, 9.8], source: "Spinach, cooked, boiled, drained, with salt (USDA SR Legacy 170531)" },
  { id: 'pui_shak', en: "Pui shak", bn: "পুঁই শাক", emoji: '🥬', group: 'veg', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [19, 1.8, 3.4, 0.3, null, 1.2, 0.43, 109, 400, 140, 102], source: "Vinespinach (basella), raw (USDA SR Legacy)" },
  { id: 'kolmi_shak', en: "Kolmi shak", bn: "কলমি শাক", emoji: '🥬', group: 'veg', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [20, 2.08, 3.7, 0.24, 1.9, 1.32, 0.16, 54, 260, 35, 16], source: "Water convolvulus, boiled (USDA SR Legacy)" },
  { id: 'pumpkin', en: "Sweet pumpkin", bn: "মিষ্টি কুমড়া", emoji: '🎃', group: 'veg', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [18, 0.72, 4.31, 0.07, 1.1, 0.57, 0.23, 15, 288, 9, 4.7], source: "Pumpkin, cooked, boiled, drained, with salt (USDA SR Legacy 170526)" },
  { id: 'carrot', en: "Carrot", bn: "গাজর", emoji: '🥕', group: 'veg', grams: 60, unit_en: 'carrot', unit_bn: 'টি', avoid: '', per100: [35, 0.76, 8.22, 0.18, 3, 0.34, 0.2, 30, 852, 14, 3.6], source: "Carrots, cooked, boiled, drained, without salt (USDA SR Legacy 170394)" },
  { id: 'okra', en: "Dherosh (okra)", bn: "ঢেঁড়স", emoji: '🥒', group: 'veg', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [22, 1.88, 4.51, 0.21, 2.5, 0.28, 0.43, 77, 14, 46, 16.3], source: "Okra, boiled (USDA SR Legacy)" },
  { id: 'eggplant', en: "Begun (eggplant)", bn: "বেগুন", emoji: '🍆', group: 'veg', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [33, 0.83, 8.14, 0.23, 2.5, 0.25, 0.12, 6, 2, 14, 1.3], source: "Eggplant, cooked, boiled, drained, with salt (USDA SR Legacy 169352)" },
  { id: 'bottle_gourd', en: "Lau (bottle gourd)", bn: "লাউ", emoji: '🥒', group: 'veg', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [15, 0.6, 3.69, 0.02, 1.2, 0.25, 0.7, 24, null, 4, 8.5], source: "Gourd, white-flowered, boiled (USDA SR Legacy)" },
  { id: 'bitter_gourd', en: "Korola (bitter gourd)", bn: "করলা", emoji: '🥒', group: 'veg', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [19, 0.84, 4.32, 0.18, 2, 0.38, 0.77, 9, 6, 51, 33], source: "Balsam-pear pods, boiled (USDA SR Legacy)" },
  { id: 'cabbage', en: "Cabbage", bn: "বাঁধাকপি", emoji: '🥬', group: 'veg', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [23, 1.27, 5.51, 0.06, 1.9, 0.17, 0.2, 48, 4, 30, 37.5], source: "Cabbage, cooked, boiled, drained, without salt (USDA SR Legacy 169976)" },
  { id: 'cauliflower', en: "Cauliflower", bn: "ফুলকপি", emoji: '🥦', group: 'veg', grams: 80, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: '', per100: [23, 1.84, 4.11, 0.45, 2.3, 0.32, 0.17, 16, 1, 44, 44.3], source: "Cauliflower, cooked, boiled, drained, without salt (USDA SR Legacy 170397)" },
  { id: 'tomato', en: "Tomato", bn: "টমেটো", emoji: '🍅', group: 'veg', grams: 80, unit_en: 'tomato', unit_bn: 'টি', avoid: '', per100: [18, 0.88, 3.89, 0.2, 1.2, 0.27, 0.17, 10, 42, 15, 13.7], source: "Tomatoes, red, ripe, raw (USDA SR Legacy)" },
  { id: 'cucumber', en: "Cucumber", bn: "শসা", emoji: '🥒', group: 'veg', grams: 100, unit_en: 'half', unit_bn: 'অর্ধেক', avoid: '', per100: [15, 0.65, 3.63, 0.11, 0.5, 0.29, 0.19, 15, 6, 8, 2.9], source: "Cucumber, with peel, raw (USDA SR Legacy)" },
  { id: 'onion', en: "Onion", bn: "পেঁয়াজ", emoji: '🧅', group: 'veg', grams: 30, unit_en: 'small', unit_bn: 'ছোট', avoid: '', per100: [40, 1.1, 9.34, 0.1, 1.7, 0.21, 0.17, 23, 0, 19, 7.4], source: "Onions, raw (USDA SR Legacy)" },
  { id: 'banana', en: "Banana", bn: "কলা", emoji: '🍌', group: 'fruit', grams: 90, unit_en: 'banana', unit_bn: 'টি', avoid: '', per100: [89, 1.09, 22.84, 0.33, 2.6, 0.26, 0.15, 5, 3, 20, 8.7], source: "Bananas, raw (USDA SR Legacy)" },
  { id: 'guava', en: "Guava", bn: "পেয়ারা", emoji: '🍐', group: 'fruit', grams: 100, unit_en: 'guava', unit_bn: 'টি', avoid: '', per100: [68, 2.55, 14.32, 0.95, 5.4, 0.26, 0.23, 18, 31, 49, 228.3], source: "Guavas, common, raw (USDA SR Legacy)" },
  { id: 'mango', en: "Mango", bn: "আম", emoji: '🥭', group: 'fruit', grams: 150, unit_en: 'mango', unit_bn: 'টি', avoid: '', per100: [60, 0.82, 14.98, 0.38, 1.6, 0.16, 0.09, 11, 54, 43, 36.4], source: "Mangos, raw (USDA SR Legacy)" },
  { id: 'papaya', en: "Papaya, ripe", bn: "পাকা পেঁপে", emoji: '🍈', group: 'fruit', grams: 150, unit_en: 'bowl', unit_bn: 'বাটি', avoid: '', per100: [43, 0.47, 10.82, 0.26, 1.7, 0.25, 0.08, 20, 47, 37, 60.9], source: "Papayas, raw (USDA SR Legacy)" },
  { id: 'jackfruit', en: "Jackfruit", bn: "কাঁঠাল", emoji: '🍈', group: 'fruit', grams: 120, unit_en: 'bowl', unit_bn: 'বাটি', avoid: '', per100: [95, 1.72, 23.25, 0.64, 1.5, 0.23, 0.13, 24, 5, 24, 13.7], source: "Jackfruit, raw (USDA SR Legacy)" },
  { id: 'orange', en: "Orange", bn: "কমলা", emoji: '🍊', group: 'fruit', grams: 120, unit_en: 'orange', unit_bn: 'টি', avoid: '', per100: [47, 0.94, 11.75, 0.12, 2.4, 0.1, 0.07, 40, 11, 30, 53.2], source: "Oranges, raw (USDA SR Legacy)" },
  { id: 'dates', en: "Dates", bn: "খেজুর", emoji: '🌴', group: 'fruit', grams: 24, unit_en: '3 dates', unit_bn: '৩টি', avoid: '', per100: [282, 2.45, 75.03, 0.39, 8, 1.02, 0.29, 39, 0, 19, 0.4], source: "Dates, deglet noor (USDA SR Legacy)" },
  { id: 'milk', en: "Milk", bn: "দুধ", emoji: '🥛', group: 'snack', grams: 200, unit_en: 'glass', unit_bn: 'গ্লাস', avoid: 'milk', per100: [61, 3.15, 4.78, 3.27, 0, 0.03, 0.37, 113, 46, 5, 0], source: "Milk, whole, 3.25% fat, unfortified (USDA SR Legacy)" },
  { id: 'yogurt', en: "Yogurt, plain", bn: "টক দই", emoji: '🥣', group: 'snack', grams: 100, unit_en: 'small bowl', unit_bn: 'ছোট বাটি', avoid: 'milk', per100: [61, 3.47, 4.66, 3.25, 0, 0.05, 0.59, 121, 27, 7, 0.5], source: "Yogurt, plain, whole milk (USDA SR Legacy)" },
  { id: 'biscuit', en: "Biscuits", bn: "বিস্কুট", emoji: '🍪', group: 'snack', grams: 20, unit_en: '2 biscuits', unit_bn: '২টি', avoid: 'milk', per100: [467, 6.1, 68.9, 18.8, 0.8, 0.29, 0.38, 29, 160, 6, 0], source: "Cookies, butter, commercially prepared, unenriched (USDA SR Legacy 172819)" },
  { id: 'sugar', en: "Sugar", bn: "চিনি", emoji: '🍬', group: 'snack', grams: 5, unit_en: 'teaspoon', unit_bn: 'চা চামচ', avoid: '', per100: [393, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0], source: "Sugars, granulated (USDA SR Legacy)" },
  { id: 'oil', en: "Cooking oil", bn: "রান্নার তেল", emoji: '🫗', group: 'snack', grams: 5, unit_en: 'teaspoon', unit_bn: 'চা চামচ', avoid: '', per100: [900, 0, 0, 100, 0, 0.05, 0.01, 0, 0, 0, 0], source: "Oil, industrial, soy, low linolenic (USDA SR Legacy 171438)" },
]

export interface Meal {
  id: string
  en: string
  bn: string
  emoji: string
  unit_en: string
  unit_bn: string
  /** Food id and grams (as in FOODS) in one serving: our own typical home portions. */
  parts: Array<[string, number]>
}

/** Common dishes, including every dish the weekly menu can suggest. */
export const MEALS: Meal[] = [
  { id: 'm_dal_bhat', en: 'Rice with thin dal', bn: 'ডাল-ভাত', emoji: '🍛', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['lentils', 60], ['oil', 5]] },
  { id: 'm_khichuri', en: 'Dal khichuri', bn: 'ডাল খিচুড়ি', emoji: '🍲', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 180], ['lentils', 90], ['onion', 10], ['oil', 8]] },
  { id: 'm_soya_khichuri', en: 'Soya khichuri', bn: 'সয়া খিচুড়ি', emoji: '🍲', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 180], ['lentils', 60], ['soya_chunks', 8], ['onion', 10], ['oil', 8]] },
  { id: 'm_moog_khichuri', en: 'Moong dal khichuri', bn: 'মুগ ডালের খিচুড়ি', emoji: '🍲', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 180], ['mung', 90], ['onion', 10], ['oil', 8]] },
  { id: 'm_mixed_khichuri', en: 'Mixed dal khichuri', bn: 'পাঁচমিশালি ডালের খিচুড়ি', emoji: '🍲', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 180], ['lentils', 30], ['mung', 30], ['chickpeas', 30], ['onion', 10], ['oil', 8]] },
  { id: 'm_veg_khichuri', en: 'Vegetable khichuri', bn: 'সবজি খিচুড়ি', emoji: '🍲', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 160], ['lentils', 70], ['pumpkin', 40], ['potato', 30], ['peas', 15], ['oil', 8]] },
  { id: 'm_dal_ruti', en: 'Dal with 2 ruti', bn: 'ডাল ও ২টি রুটি', emoji: '🫓', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['ruti', 80], ['lentils', 100], ['oil', 5]] },
  { id: 'm_chola_ruti', en: 'Chola (ghugni) with 2 ruti', bn: 'ছোলা (ঘুগনি) ও ২টি রুটি', emoji: '🫓', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['ruti', 80], ['chickpeas', 100], ['onion', 15], ['oil', 5]] },
  { id: 'm_keema_ruti', en: 'Soya keema with 2 ruti', bn: 'সয়া কিমা ও ২টি রুটি', emoji: '🫓', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['ruti', 80], ['soya_chunks', 25], ['onion', 20], ['oil', 8]] },
  { id: 'm_soya_keema', en: 'Soya keema', bn: 'সয়া কিমা', emoji: '🥘', unit_en: 'small bowl', unit_bn: 'ছোট বাটি', parts: [['soya_chunks', 25], ['onion', 20], ['oil', 8]] },
  { id: 'm_cholar_dal_bhat', en: 'Cholar dal with rice', bn: 'ছোলার ডাল ও ভাত', emoji: '🍛', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['chickpeas', 80], ['oil', 5]] },
  { id: 'm_mashkalai_bhat', en: 'Mashkalai dal with rice', bn: 'মাষকলাই ডাল ও ভাত', emoji: '🍛', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['mashkalai', 90], ['oil', 5]] },
  { id: 'm_fish_bhat', en: 'Rice with fish curry', bn: 'মাছ-ভাত', emoji: '🐟', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['rui', 60], ['potato', 40], ['onion', 15], ['oil', 8]] },
  { id: 'm_egg_bhat', en: 'Rice with egg curry', bn: 'ডিমের ঝোল ও ভাত', emoji: '🥚', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['egg', 50], ['potato', 40], ['onion', 15], ['oil', 8]] },
  { id: 'm_chicken_bhat', en: 'Rice with chicken curry', bn: 'মুরগির ঝোল ও ভাত', emoji: '🍗', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['chicken', 60], ['potato', 40], ['onion', 20], ['oil', 10]] },
  { id: 'm_beef_bhat', en: 'Rice with beef curry', bn: 'গরুর মাংস ও ভাত', emoji: '🥩', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['rice', 250], ['beef', 60], ['onion', 20], ['oil', 10]] },
  { id: 'm_paratha_egg', en: 'Paratha with fried egg', bn: 'পরোটা ও ডিম ভাজি', emoji: '🍳', unit_en: 'plate', unit_bn: 'প্লেট', parts: [['paratha', 80], ['egg_fried', 50]] },
  { id: 'm_thin_dal', en: 'Thin dal', bn: 'পাতলা ডাল', emoji: '🍲', unit_en: 'bowl', unit_bn: 'বাটি', parts: [['lentils', 60], ['oil', 4]] },
  { id: 'm_alu_bhorta', en: 'Alu bhorta', bn: 'আলু ভর্তা', emoji: '🥔', unit_en: 'small bowl', unit_bn: 'ছোট বাটি', parts: [['potato', 100], ['onion', 10], ['oil', 5]] },
  { id: 'm_shak', en: 'Shak bhaji (lal shak)', bn: 'শাক ভাজি (লাল শাক)', emoji: '🥬', unit_en: 'small bowl', unit_bn: 'ছোট বাটি', parts: [['lal_shak', 100], ['onion', 10], ['oil', 5]] },
  { id: 'm_mixed_veg', en: 'Mixed vegetables', bn: 'মিশ্র সবজি', emoji: '🥘', unit_en: 'small bowl', unit_bn: 'ছোট বাটি', parts: [['pumpkin', 40], ['eggplant', 30], ['potato', 40], ['oil', 5]] },
  { id: 'm_muri_chola', en: 'Muri with chola', bn: 'ছোলা-মুড়ি', emoji: '🥣', unit_en: 'bowl', unit_bn: 'বাটি', parts: [['puffed_rice', 25], ['chickpeas', 50], ['onion', 10], ['oil', 3]] },
  { id: 'm_milk_tea', en: 'Milk tea with sugar', bn: 'দুধ চা (চিনিসহ)', emoji: '☕', unit_en: 'cup', unit_bn: 'কাপ', parts: [['milk', 40], ['sugar', 8]] },
]
