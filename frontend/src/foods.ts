import type { Lang } from './types'

/**
 * Plain-language food guide. Written for home cooks, canteen managers and
 * buyers — no chemistry or nutrition-science background assumed.
 */
export interface FoodInfo {
  emoji: string
  /** Everyday name a non-expert would recognise. */
  common_en: string
  common_bn: string
  what_en: string
  what_bn: string
  why_en: string
  why_bn: string
  tip_en: string
  tip_bn: string
  /** One preparation step, used in the Home page's "How to cook it" list. */
  prep_en?: string
  prep_bn?: string
}

export const FOOD_INFO: Record<string, FoodInfo> = {
  red_lentil: {
    emoji: '🫘',
    common_en: 'Red lentils (masoor dal)',
    common_bn: 'মসুর ডাল',
    what_en: 'The everyday orange masoor dal found in every Bangladeshi kitchen. Cheap, quick to cook, and filling.',
    what_bn: 'প্রতিদিনের কমলা রঙের মসুর ডাল। সস্তা, দ্রুত রান্না হয় এবং পেট ভরায়।',
    why_en: 'A strong, low-cost protein base. On its own it lacks some building blocks, so it works best mixed with rice or other foods.',
    why_bn: 'কম খরচে ভালো প্রোটিনের ভিত্তি। একা খেলে কিছু উপাদান কম থাকে, তাই ভাত বা অন্য খাবারের সাথে মিশিয়ে খাওয়া সবচেয়ে ভালো।',
    tip_en: 'Rinse well and cook 15–20 minutes. No soaking needed.',
    tip_bn: 'ভালো করে ধুয়ে ১৫–২০ মিনিট রান্না করুন। ভিজিয়ে রাখার দরকার নেই।',
    prep_en: 'Rinse the dal well. It cooks in 15–20 minutes — no soaking needed.',
    prep_bn: 'ডাল ভালো করে ধুয়ে নিন। ১৫–২০ মিনিটে রান্না হয় — ভিজিয়ে রাখতে হয় না।',
  },
  chickpea: {
    emoji: '🟤',
    common_en: 'Chickpeas (chola)',
    common_bn: 'ছোলা',
    what_en: 'Chola — the chickpeas used in iftar chola-bhuna and ghugni.',
    what_bn: 'ছোলা — ইফতারের ছোলা ভুনা ও ঘুগনিতে যে ছোলা ব্যবহার হয়।',
    why_en: 'Good protein and fibre, keeps you full longer, and helps bind a mix together.',
    why_bn: 'ভালো প্রোটিন ও আঁশ আছে, অনেকক্ষণ পেট ভরা রাখে এবং মিশ্রণকে একসাথে ধরে রাখে।',
    tip_en: 'Soak overnight, then boil 40–60 minutes (or pressure-cook ~15 minutes).',
    tip_bn: 'সারা রাত ভিজিয়ে ৪০–৬০ মিনিট সেদ্ধ করুন (প্রেশার কুকারে ~১৫ মিনিট)।',
    prep_en: 'Soak the chola overnight, then boil until soft (about 45 minutes, or 15 in a pressure cooker).',
    prep_bn: 'ছোলা সারা রাত ভিজিয়ে নরম হওয়া পর্যন্ত সেদ্ধ করুন (প্রায় ৪৫ মিনিট, প্রেশার কুকারে ১৫ মিনিট)।',
  },
  mung_bean: {
    emoji: '🟢',
    common_en: 'Moong dal',
    common_bn: 'মুগ ডাল',
    what_en: 'Moog dal — the light yellow split dal, gentle on the stomach.',
    what_bn: 'মুগ ডাল — হালকা হলুদ ডাল, পেটের জন্য সহজপাচ্য।',
    why_en: 'Easy to digest and good for children and the elderly. Slightly pricier than masoor.',
    why_bn: 'সহজে হজম হয়, শিশু ও বয়স্কদের জন্য ভালো। মসুরের চেয়ে একটু দামি।',
    tip_en: 'Dry-roast lightly before boiling for a nuttier taste.',
    tip_bn: 'সেদ্ধ করার আগে হালকা ভেজে নিলে স্বাদ বাড়ে।',
    prep_en: 'Rinse the moog dal, roast it lightly in a dry pan, then boil for about 20 minutes.',
    prep_bn: 'মুগ ডাল ধুয়ে শুকনো কড়াইয়ে হালকা ভেজে প্রায় ২০ মিনিট সেদ্ধ করুন।',
  },
  black_gram: {
    emoji: '⚫',
    common_en: 'Black gram (mashkalai)',
    common_bn: 'মাষকলাই ডাল',
    what_en: 'Mashkalai dal — the thick, creamy dal popular in the north (Rajshahi, Chapai).',
    what_bn: 'মাষকলাই ডাল — ঘন ও ক্রিমি ডাল, উত্তরবঙ্গে (রাজশাহী, চাঁপাই) জনপ্রিয়।',
    why_en: 'High in protein and iron, and gives a thick texture that helps hold patties or bora together.',
    why_bn: 'প্রোটিন ও আয়রন বেশি, ঘন ভাব দেয় যা প্যাটি বা বড়া একসাথে ধরে রাখে।',
    tip_en: 'Soak 4–6 hours. Great ground into a paste for bora.',
    tip_bn: '৪–৬ ঘণ্টা ভিজিয়ে রাখুন। বাটা করে বড়া বানাতে দারুণ।',
    prep_en: 'Soak the mashkalai 4–6 hours, then boil until soft (about 40 minutes).',
    prep_bn: 'মাষকলাই ৪–৬ ঘণ্টা ভিজিয়ে নরম হওয়া পর্যন্ত সেদ্ধ করুন (প্রায় ৪০ মিনিট)।',
  },
  soybean_dry: {
    emoji: '🫛',
    common_en: 'Dry soybeans',
    common_bn: 'শুকনো সয়াবিন',
    what_en: 'Whole dried soybeans — the raw beans soybean oil is pressed from.',
    what_bn: 'আস্ত শুকনো সয়াবিন — যে বীজ থেকে সয়াবিন তেল তৈরি হয়।',
    why_en: 'One of the richest plant proteins, close to meat in quality. Contains soy (an allergen for some people).',
    why_bn: 'সবচেয়ে বেশি প্রোটিনযুক্ত উদ্ভিজ্জ খাবারগুলোর একটি, মানে মাংসের কাছাকাছি। সয়া আছে (কারো কারো অ্যালার্জি হয়)।',
    tip_en: 'Soak overnight and boil well (at least 1 hour) — undercooked soybeans are hard to digest.',
    tip_bn: 'সারা রাত ভিজিয়ে ভালোভাবে সেদ্ধ করুন (কমপক্ষে ১ ঘণ্টা) — কম সেদ্ধ হলে হজমে সমস্যা হয়।',
    prep_en: 'Soak the soybeans overnight, then boil for at least 1 hour until fully soft.',
    prep_bn: 'সয়াবিন সারা রাত ভিজিয়ে কমপক্ষে ১ ঘণ্টা ভালোভাবে নরম করে সেদ্ধ করুন।',
  },
  soy_tvp: {
    emoji: '🍖',
    common_en: 'Soya chunks (soyabean bori)',
    common_bn: 'সয়াবিন বড়ি',
    what_en: 'Soyabean bori / "soya chunks" sold in packets at any grocery shop.',
    what_bn: 'সয়াবিন বড়ি / "সয়া চাঙ্ক" — যেকোনো মুদি দোকানে প্যাকেটে পাওয়া যায়।',
    why_en: 'Very high protein for the price, and its chewy texture feels like meat in curries and keema. Contains soy.',
    why_bn: 'দামের তুলনায় অনেক বেশি প্রোটিন, আর এর চিবানো ভাব তরকারি ও কিমায় মাংসের মতো লাগে। সয়া আছে।',
    tip_en: 'Soak in hot water 10 minutes, squeeze out the water, then cook like meat.',
    tip_bn: 'গরম পানিতে ১০ মিনিট ভিজিয়ে, পানি চিপে ফেলে মাংসের মতো রান্না করুন।',
    prep_en: 'Soak the soya chunks in hot water for 10 minutes, then squeeze out the water.',
    prep_bn: 'সয়া বড়ি গরম পানিতে ১০ মিনিট ভিজিয়ে পানি চিপে ফেলুন।',
  },
  white_rice: {
    emoji: '🍚',
    common_en: 'White rice',
    common_bn: 'সাদা চাল',
    what_en: 'Ordinary medium-grain white rice (e.g. BR-28) — the staple of every meal.',
    what_bn: 'সাধারণ মাঝারি সাদা চাল (যেমন BR-28) — প্রতিদিনের প্রধান খাবার।',
    why_en: 'Low in protein, but it fills exactly the gap that dal leaves. Dal + rice together is far better than either alone.',
    why_bn: 'প্রোটিন কম, কিন্তু ডালে যা কম থাকে ভাত ঠিক সেটা পূরণ করে। ডাল-ভাত একসাথে আলাদাভাবে খাওয়ার চেয়ে অনেক ভালো।',
    tip_en: 'Khichuri (rice + dal cooked together) is the easiest way to get both.',
    tip_bn: 'খিচুড়ি (চাল-ডাল একসাথে রান্না) দুটোই পাওয়ার সবচেয়ে সহজ উপায়।',
    prep_en: 'Wash the rice and cook as usual — or cook it together with the dal as khichuri.',
    prep_bn: 'চাল ধুয়ে স্বাভাবিকভাবে রান্না করুন — অথবা ডালের সাথে খিচুড়ি করুন।',
  },
  wheat_atta: {
    emoji: '🌾',
    common_en: 'Atta (whole-wheat flour)',
    common_bn: 'লাল আটা',
    what_en: 'Lal atta — whole wheat flour used for ruti and paratha.',
    what_bn: 'লাল আটা — রুটি ও পরোটার জন্য গমের আটা।',
    why_en: 'Cheap, adds fibre, and helps dough-based foods hold together. Contains gluten.',
    why_bn: 'সস্তা, আঁশ যোগ করে এবং রুটি-জাতীয় খাবার একসাথে ধরে রাখে। গ্লুটেন আছে।',
    tip_en: 'Mix a little dal flour into ruti dough to boost protein.',
    tip_bn: 'রুটির আটায় একটু ডালের গুঁড়া মেশালে প্রোটিন বাড়ে।',
    prep_en: 'Knead the atta with warm water into a soft dough, roll it thin and bake ruti on a hot tawa.',
    prep_bn: 'আটা কুসুম গরম পানিতে মেখে নরম খামির করুন, পাতলা বেলে গরম তাওয়ায় রুটি সেঁকে নিন।',
  },
  peanut: {
    emoji: '🥜',
    common_en: 'Peanuts (chinabadam)',
    common_bn: 'চিনাবাদাম',
    what_en: 'Chinabadam — peanuts, eaten roasted as a snack or ground into sauces.',
    what_bn: 'চিনাবাদাম — ভাজা খাওয়া হয় বা ভর্তা/সসে বাটা হয়।',
    why_en: 'Adds protein, healthy fat, energy and rich flavour. A serious allergen for some people.',
    why_bn: 'প্রোটিন, ভালো চর্বি, শক্তি ও স্বাদ যোগ করে। কিছু মানুষের জন্য মারাত্মক অ্যালার্জেন।',
    tip_en: 'Always label food that contains peanut, especially in canteens and schools.',
    tip_bn: 'বাদাম থাকলে সবসময় জানিয়ে দিন, বিশেষ করে ক্যান্টিন ও স্কুলে।',
    prep_en: 'Roast the peanuts lightly, crush them, and stir in near the end.',
    prep_bn: 'বাদাম হালকা ভেজে গুঁড়া করে রান্নার শেষে মিশিয়ে দিন।',
  },
  sesame_seed: {
    emoji: '⚪',
    common_en: 'Sesame seeds (til)',
    common_bn: 'তিল',
    what_en: 'Til — small sesame seeds used in pitha, naru and bhorta.',
    what_bn: 'তিল — পিঠা, নাড়ু ও ভর্তায় ব্যবহৃত ছোট বীজ।',
    why_en: 'A small amount fills a building block that dal is short of, and adds calcium and iron. Allergen for some.',
    why_bn: 'অল্প পরিমাণেই ডালের ঘাটতি পূরণ করে, ক্যালসিয়াম ও আয়রন যোগ করে। কারো কারো অ্যালার্জি হয়।',
    tip_en: 'Toast lightly in a dry pan until fragrant before using.',
    tip_bn: 'ব্যবহারের আগে শুকনো কড়াইয়ে হালকা ভেজে নিন।',
    prep_en: 'Toast the til in a dry pan until it smells nutty, then grind it or sprinkle it on top.',
    prep_bn: 'তিল শুকনো কড়াইয়ে সুগন্ধ না আসা পর্যন্ত ভেজে বেটে নিন বা উপরে ছড়িয়ে দিন।',
  },
  oyster_mushroom: {
    emoji: '🍄',
    common_en: 'Oyster mushroom (dried)',
    common_bn: 'অয়েস্টার মাশরুম (শুকনো)',
    what_en: 'Oyster mushroom, grown widely around Savar and Dhaka. Priced here as dried.',
    what_bn: 'অয়েস্টার মাশরুম, সাভার ও ঢাকার আশেপাশে চাষ হয়। এখানে শুকনো হিসাবে দাম ধরা।',
    why_en: 'Gives a savoury, meaty taste and hides the "beany" smell of dal. Also adds protein and iron.',
    why_bn: 'মাংসের মতো সুস্বাদু ভাব দেয় এবং ডালের "কাঁচা" গন্ধ ঢেকে দেয়। প্রোটিন ও আয়রনও যোগ করে।',
    tip_en: 'Fresh mushroom works too — use about 10× the weight of dried.',
    tip_bn: 'তাজা মাশরুমও চলবে — শুকনোর প্রায় ১০ গুণ ওজন নিন।',
    prep_en: 'Soak dried mushroom for 20 minutes (fresh needs no soaking), slice it, and fry with the onions.',
    prep_bn: 'শুকনো মাশরুম ২০ মিনিট ভিজিয়ে (তাজা হলে লাগবে না) কেটে পেঁয়াজের সাথে ভাজুন।',
  },
  green_jackfruit: {
    emoji: '🍈',
    common_en: 'Green jackfruit (echor, dried)',
    common_bn: 'এঁচড় (শুকনো)',
    what_en: 'Echor — unripe green jackfruit, cooked as a vegetable. Priced here as dried.',
    what_bn: 'এঁচড় — কাঁচা কাঁঠাল, সবজি হিসেবে রান্না হয়। এখানে শুকনো হিসাবে দাম ধরা।',
    why_en: 'Its stringy texture feels like shredded meat. Low in protein, but adds bite and fibre.',
    why_bn: 'এর আঁশযুক্ত ভাব ছেঁড়া মাংসের মতো লাগে। প্রোটিন কম, কিন্তু চিবানো ভাব ও আঁশ দেয়।',
    tip_en: 'Oil your hands and knife before cutting — the sap is very sticky.',
    tip_bn: 'কাটার আগে হাতে ও বঁটিতে তেল মাখুন — কষ খুব আঠালো।',
    prep_en: 'Oil your hands and knife, cut the echor into chunks, boil 15 minutes, then shred it.',
    prep_bn: 'হাতে ও বঁটিতে তেল মেখে এঁচড় টুকরো করে ১৫ মিনিট সেদ্ধ করে ছিঁড়ে নিন।',
  },
  jackfruit_seed: {
    emoji: '🌰',
    common_en: 'Jackfruit-seed flour',
    common_bn: 'কাঁঠালের বিচির গুঁড়া',
    what_en: 'Flour made from dried jackfruit seeds (kathaler bichi) — usually thrown away.',
    what_bn: 'শুকনো কাঁঠালের বিচি থেকে তৈরি গুঁড়া — যা সাধারণত ফেলে দেওয়া হয়।',
    why_en: 'Turns waste into food: cheap, filling, and helps bind a mix. Supply is seasonal (summer).',
    why_bn: 'ফেলে দেওয়া জিনিস থেকে খাবার: সস্তা, পেট ভরায় ও মিশ্রণ ধরে রাখে। মৌসুমি (গ্রীষ্মকাল)।',
    tip_en: 'Boil seeds, peel, sun-dry, then grind. Stores for months.',
    tip_bn: 'বিচি সেদ্ধ করে খোসা ছাড়িয়ে রোদে শুকিয়ে গুঁড়া করুন। কয়েক মাস রাখা যায়।',
    prep_en: 'Stir the jackfruit-seed flour into the curry to thicken it.',
    prep_bn: 'কাঁঠালের বিচির গুঁড়া তরকারিতে মিশিয়ে ঘন করুন।',
  },
  moringa_leaf: {
    emoji: '🌿',
    common_en: 'Moringa leaf powder (sajna pata)',
    common_bn: 'সজনে পাতার গুঁড়া',
    what_en: 'Sajna pata — dried, powdered drumstick-tree leaves.',
    what_bn: 'সজনে পাতা — শুকিয়ে গুঁড়া করা সজনে গাছের পাতা।',
    why_en: 'Used in small amounts as a booster: very rich in iron, which helps fight tiredness and anaemia.',
    why_bn: 'অল্প পরিমাণে "বুস্টার" হিসেবে: আয়রনে ভরপুর, যা ক্লান্তি ও রক্তস্বল্পতা কমাতে সাহায্য করে।',
    tip_en: 'Stir in at the end of cooking — a teaspoon per serving is plenty.',
    tip_bn: 'রান্নার শেষে মিশিয়ে দিন — প্রতি পরিবেশনে এক চা চামচই যথেষ্ট।',
    prep_en: 'Stir in the moringa powder at the very end — about one teaspoon per person.',
    prep_bn: 'একেবারে শেষে সজনে পাতার গুঁড়া মিশিয়ে দিন — জনপ্রতি প্রায় এক চা চামচ।',
  },
  chicken_broiler: {
    emoji: '🍗',
    common_en: 'Chicken',
    common_bn: 'মুরগি',
    what_en: 'Broiler chicken — the price shown is for the edible meat only, after bones and skin are removed.',
    what_bn: 'ব্রয়লার মুরগি — হাড় ও চামড়া বাদে শুধু খাওয়ার মাংসের হিসাবে দাম দেখানো হয়েছে।',
    why_en: 'Excellent, complete protein, but it costs more than dal.',
    why_bn: 'চমৎকার সম্পূর্ণ প্রোটিন, তবে ডালের চেয়ে দামি।',
    tip_en: '',
    tip_bn: '',
    prep_en: 'Wash the chicken pieces and coat them with ginger, garlic and salt.',
    prep_bn: 'মুরগির টুকরো ধুয়ে আদা, রসুন ও লবণ মাখিয়ে রাখুন।',
  },
  beef_boneless: {
    emoji: '🥩',
    common_en: 'Beef',
    common_bn: 'গরুর মাংস',
    what_en: 'Boneless beef from the open market.',
    what_bn: 'খোলা বাজারের হাড় ছাড়া গরুর মাংস।',
    why_en: 'Shown for comparison: excellent protein, but the most expensive and by far the highest pollution.',
    why_bn: 'তুলনার জন্য দেখানো: চমৎকার প্রোটিন, কিন্তু সবচেয়ে দামি ও সবচেয়ে বেশি দূষণ।',
    tip_en: '',
    tip_bn: '',
  },
  egg_farm: {
    emoji: '🥚',
    common_en: 'Eggs',
    common_bn: 'ডিম',
    what_en: 'Farm eggs (shell removed).',
    what_bn: 'ফার্মের ডিম (খোসা বাদে)।',
    why_en: 'One of the best-quality proteins, at a middle price.',
    why_bn: 'সবচেয়ে ভালো মানের প্রোটিনগুলোর একটি, মাঝারি দামে।',
    tip_en: '',
    tip_bn: '',
    prep_en: 'Boil the eggs for 10 minutes and peel them.',
    prep_bn: 'ডিম ১০ মিনিট সেদ্ধ করে খোসা ছাড়িয়ে নিন।',
  },
  fish_pangas_rohu: {
    emoji: '🐟',
    common_en: 'Fish (rui / pangas)',
    common_bn: 'মাছ (রুই / পাঙ্গাস)',
    what_en: 'Farmed rui or pangas fish (edible part only).',
    what_bn: 'চাষের রুই বা পাঙ্গাস মাছ (শুধু খাওয়ার অংশ)।',
    why_en: 'Excellent, complete protein. The price is for the part you eat; a whole fish weighs more.',
    why_bn: 'চমৎকার সম্পূর্ণ প্রোটিন। দাম ও ওজন শুধু খাওয়ার অংশের; আস্ত মাছ একটু বেশি কিনতে হবে।',
    tip_en: '',
    tip_bn: '',
    prep_en: 'Wash the fish pieces, rub with salt and turmeric, and fry lightly.',
    prep_bn: 'মাছের টুকরো ধুয়ে লবণ ও হলুদ মাখিয়ে হালকা ভেজে নিন।',
  },
  // Bought by season: no single food, so only a name.
  veg: { emoji: '🥬', common_en: 'Seasonal vegetables', common_bn: 'মৌসুমি সবজি', what_en: '', what_bn: '', why_en: '', why_bn: '', tip_en: '', tip_bn: '' },
  fruit: { emoji: '🍌', common_en: 'Seasonal fruit', common_bn: 'মৌসুমি ফল', what_en: '', what_bn: '', why_en: '', why_bn: '', tip_en: '', tip_bn: '' },
  milk: { emoji: '🥛', common_en: 'Milk', common_bn: 'দুধ', what_en: '', what_bn: '', why_en: '', why_bn: '', tip_en: '', tip_bn: '' },
}

export function foodInfo(id: string): FoodInfo | undefined {
  return FOOD_INFO[id]
}

/** Everyday food name in the current language, falling back to the database name. */
export function foodName(id: string, lang: Lang, fallback: string): string {
  const f = FOOD_INFO[id]
  if (!f) return fallback
  return lang === 'bn' ? f.common_bn : f.common_en
}

/** One-line description suitable for a tooltip. */
export function foodBlurb(id: string, lang: Lang): string {
  const f = FOOD_INFO[id]
  if (!f) return ''
  return lang === 'bn' ? `${f.what_bn} ${f.why_bn}` : `${f.what_en} ${f.why_en}`
}

/** Plain-language explanations for the technical terms used in the advanced screens. */
export const GLOSSARY: Record<string, { en: string; bn: string }> = {
  serving: {
    en: 'One serving = a portion that gives 20 g of good-quality protein — roughly what one meal should provide for an adult (about a third of the daily need).',
    bn: 'এক পরিবেশন = এমন পরিমাণ যাতে ২০ গ্রাম ভালো মানের প্রোটিন থাকে — একজন প্রাপ্তবয়স্কের এক বেলার জন্য যথেষ্ট (দৈনিক চাহিদার প্রায় এক-তৃতীয়াংশ)।',
  },
  complete: {
    en: 'Protein is made of 9 "building blocks" the body cannot make itself. "Complete" means the meal has enough of all 9 — like meat or eggs do. Dal alone or rice alone is not complete; mixed together they can be.',
    bn: 'প্রোটিন ৯টি "গাঁথুনি উপাদান" দিয়ে তৈরি যা শরীর নিজে বানাতে পারে না। "সম্পূর্ণ" মানে খাবারে ৯টিই যথেষ্ট আছে — মাংস বা ডিমের মতো। শুধু ডাল বা শুধু ভাত সম্পূর্ণ নয়; একসাথে মেশালে হতে পারে।',
  },
  quality: {
    en: 'Protein quality score (DIAAS / PDCAAS): how well the body can actually use the protein. 1.00 or more = complete protein. Below 1.00 = something is missing.',
    bn: 'প্রোটিন মান স্কোর (DIAAS / PDCAAS): শরীর আসলে প্রোটিন কতটা কাজে লাগাতে পারে। ১.০০ বা বেশি = সম্পূর্ণ প্রোটিন। ১.০০-এর কম = কিছু ঘাটতি আছে।',
  },
  combo_quality: {
    en: 'How well the body can use the protein, on the FAO (2013) DIAAS scale. FAO calls 100% or more "excellent" (complete, like meat or eggs) and 75–99% "good". Below 75%, a food should be eaten with others.',
    bn: 'শরীর প্রোটিন কতটা কাজে লাগাতে পারে — FAO (২০১৩) DIAAS মাপকাঠিতে। FAO-এর মতে ১০০% বা বেশি "চমৎকার" (মাংস বা ডিমের মতো সম্পূর্ণ), ৭৫–৯৯% "ভালো"। ৭৫%-এর কম হলে অন্য খাবারের সাথে খাওয়া উচিত।',
  },
  co2: {
    en: 'Carbon footprint (CO₂e): how much climate pollution it takes to produce the food. Lower is better for the planet. Beef is very high; dal is very low.',
    bn: 'কার্বন ফুটপ্রিন্ট (CO₂e): খাবারটি উৎপাদনে কতটা জলবায়ু দূষণ হয়। কম হলে পৃথিবীর জন্য ভালো। গরুর মাংসে অনেক বেশি; ডালে খুব কম।',
  },
  pareto: {
    en: 'Each dot is a different "best" recipe. None of them beats another on every count — moving left is cheaper, moving down is cleaner. Click a dot to see that recipe.',
    bn: 'প্রতিটি বিন্দু একটি আলাদা "সেরা" রেসিপি। কোনোটিই সব দিক থেকে অন্যটির চেয়ে ভালো নয় — বামে গেলে সস্তা, নিচে গেলে কম দূষণ। বিন্দুতে ক্লিক করে রেসিপি দেখুন।',
  },
  amino: {
    en: 'The 9 essential amino acids are the protein building blocks. Each bar shows how much of the daily need is covered; the dashed line at 100% is "enough". The lowest bar is the weak link.',
    bn: '৯টি অত্যাবশ্যকীয় অ্যামিনো অ্যাসিড হলো প্রোটিনের গাঁথুনি উপাদান। প্রতিটি বার দেখায় চাহিদার কতটা পূরণ হলো; ১০০%-এর দাগ মানে "যথেষ্ট"। সবচেয়ে নিচের বারটি দুর্বল জায়গা।',
  },
  price_tier: {
    en: 'Shop prices = what ordinary shops charge today. TCB prices = the cheaper government-subsidised prices for dal, rice, atta and oil, sold from TCB trucks and with a TCB family card.',
    bn: 'দোকানের দাম = সাধারণ দোকানে আজকের দাম। TCB দাম = ডাল, চাল, আটা ও তেলের সরকারি ভর্তুকির কম দাম — TCB ট্রাক থেকে বা TCB ফ্যামিলি কার্ডে কেনা যায়।',
  },
  palatability: {
    en: 'A rough estimate of how tasty and meat-like the mix will be (0–100). It is a model guess, not a taste test.',
    bn: 'মিশ্রণটি কতটা সুস্বাদু ও মাংসের মতো হবে তার আনুমানিক হিসাব (০–১০০)। এটি অনুমান, স্বাদ পরীক্ষা নয়।',
  },
}
