// IRON ROW: a fictional smash-burger bar (Lumou sector demo: burger). No address, no phone number.
// "LumOU DB" (Supabase). The anon key is public by design; RLS lets anon read available menu rows and insert orders only.
window.DB = {
  url: "https://hjlxuihsfsmnypzvrpwr.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqbHh1aWhzZnNtbnlwenZycHdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMTUwMjMsImV4cCI6MjExMTg5MTAyM30.Y1mDdNGX3MtqXDED7kO2zLrP9juIHU2zxB2YaG1a4V4",
  schema: "ironrow",
};

// Contact for the accessibility statement and privacy page. A placeholder is never shown.
window.SITE = { email: "hello@example.com", a11yChecked: "2026-12-18" };
window.isPlaceholder = (s) => !s || /example|sample|placeholder|test@|הדוגמה|примерн|المثال/i.test(String(s));

// Opening hours (0 = Sunday). close may pass midnight (26 = 02:00 the next night). Pickup slots are every 15 minutes.
window.HOURS = { 0: [12, 24], 1: [12, 24], 2: [12, 24], 3: [12, 24], 4: [12, 26], 5: [12, 16], 6: [19, 24] };
window.EXTRAS = [
  { id: "bacon", price: 8 },
  { id: "egg", price: 6 },
];
window.ALLERGENS = ["gluten", "dairy", "egg", "sesame", "mustard", "soy"];

// Fallback for ironrow.menu (the site works before setup.sql is run). category: burger | fries | shake
const L = (en, he, ru, ar) => ({ en, he, ru, ar });
window.MENU = [
  { slug: "double-smash", sort: 1, category: "burger", price: 62, available: true, allergens: ["gluten", "dairy", "sesame", "mustard"],
    name: L("Double smash", "דאבל סמאש", "Двойной смэш", "دبل سماش"),
    line: L("Two 90 g patties, aged cheddar, pickles, onion, iron sauce", "שתי קציצות של 90 גרם, צ'דר מיושן, חמוצים, בצל, רוטב הבית", "Две котлеты по 90 г, выдержанный чеддер, огурцы, лук, фирменный соус", "قطعتا لحم 90 غ، شيدر معتّق، مخلل، بصل، صلصة البيت") },
  { slug: "single", sort: 2, category: "burger", price: 48, available: true, allergens: ["gluten", "dairy", "sesame", "mustard"],
    name: L("Single", "סינגל", "Одинарный", "سينجل"),
    line: L("One 90 g patty, cheddar, pickles, onion", "קציצה אחת של 90 גרם, צ'דר, חמוצים, בצל", "Одна котлета 90 г, чеддер, огурцы, лук", "قطعة لحم 90 غ، شيدر، مخلل، بصل") },
  { slug: "triple", sort: 3, category: "burger", price: 76, available: true, allergens: ["gluten", "dairy", "sesame", "mustard"],
    name: L("Triple row", "טריפל", "Тройной", "تريبل"),
    line: L("Three patties, three slices of cheddar, nothing to hide behind", "שלוש קציצות, שלוש פרוסות צ'דר, בלי לברוח", "Три котлеты и три ломтика чеддера, без компромиссов", "ثلاث قطع لحم وثلاث شرائح شيدر، بلا مساومة") },
  { slug: "bacon-jam", sort: 4, category: "burger", price: 68, available: true, allergens: ["gluten", "dairy", "sesame"],
    name: L("Bacon jam", "ריבת בייקון", "Бекон-джем", "مربى البيكون"),
    line: L("Double patty, smoky bacon jam, crispy onion", "קציצה כפולה, ריבת בייקון מעושנת, בצל קריספי", "Двойная котлета, копчёный бекон-джем, хрустящий лук", "قطعتا لحم، مربى بيكون مدخّن، بصل مقرمش") },
  { slug: "mushroom", sort: 5, category: "burger", price: 56, available: true, allergens: ["gluten", "dairy", "egg", "sesame"],
    name: L("Smashed mushroom", "פטריה מעוכה", "Грибной смэш", "فطر مهروس"),
    line: L("Seared portobello, Swiss cheese, garlic mayo. No meat", "פורטובלו צרוב, גבינה שווייצרית, מיונז שום. בלי בשר", "Обжаренный портобелло, швейцарский сыр, чесночный майонез. Без мяса", "فطر بورتوبيلو محمّر، جبن سويسري، مايونيز بالثوم. بلا لحم") },
  { slug: "shoestring", sort: 6, category: "fries", price: 22, available: true, allergens: [],
    name: L("Shoestring fries", "צ'יפס דק", "Картофель соломкой", "بطاطا رفيعة"),
    line: L("Thin, twice fried, sea salt", "דק, מטוגן פעמיים, מלח ים", "Тонкий, обжарен дважды, морская соль", "رفيعة، مقلية مرتين، ملح بحري") },
  { slug: "cheese-fries", sort: 7, category: "fries", price: 32, available: true, allergens: ["dairy"],
    name: L("Cheese fries", "צ'יפס גבינה", "Картофель с сыром", "بطاطا بالجبن"),
    line: L("Cheddar sauce, pickled jalapeño", "רוטב צ'דר, חלפיניו כבוש", "Соус чеддер, маринованный халапеньо", "صلصة شيدر، هالابينو مخلل") },
  { slug: "iron-fries", sort: 8, category: "fries", price: 28, available: true, allergens: [],
    name: L("Iron fries", "צ'יפס איירון", "Картофель айрон", "بطاطا آيرون"),
    line: L("Chili salt, garlic, parsley", "מלח צ'ילי, שום, פטרוזיליה", "Соль с чили, чеснок, петрушка", "ملح بالفلفل الحار، ثوم، بقدونس") },
  { slug: "vanilla-shake", sort: 9, category: "shake", price: 26, available: true, allergens: ["dairy"],
    name: L("Vanilla shake", "שייק וניל", "Ванильный шейк", "ميلك شيك فانيلا"),
    line: L("Vanilla bean ice cream, whole milk", "גלידת וניל אמיתי, חלב מלא", "Мороженое с ванилью, цельное молоко", "آيس كريم فانيلا طبيعية، حليب كامل") },
  { slug: "caramel-shake", sort: 10, category: "shake", price: 28, available: true, allergens: ["dairy"],
    name: L("Burnt caramel shake", "שייק קרמל שרוף", "Шейк с жжёной карамелью", "ميلك شيك كراميل محروق"),
    line: L("Dark caramel, a pinch of salt", "קרמל כהה, קורט מלח", "Тёмная карамель, щепотка соли", "كراميل داكن ورشة ملح") },
  { slug: "malt-shake", sort: 11, category: "shake", price: 28, available: true, allergens: ["dairy", "gluten"],
    name: L("Chocolate malt", "שוקולד מאלט", "Шоколадный солод", "شوكولاتة بالشعير"),
    line: L("Dark chocolate, malted milk", "שוקולד מריר, חלב מאלט", "Тёмный шоколад, солодовое молоко", "شوكولاتة داكنة، حليب بالشعير") },
];

// Scroll film. Clips: 121 frames each (24 fps). film/d = 1920x1080, film/m = 1280x720 (whole frame; the phone camera crops on the canvas).
// Timeline in vh of scroll. Section height 380vh desktop / 330vh phone; the scroll range is height - 100vh:
//   hold1 (callouts draw on), k1 (the layers stack), hold2, k2 (orbit + drip), hold3.
// k1 starts on b1 and ends on b2; k2 starts on b2 (measured with cv2 ECC: offsets under 0.1%), so stills and frames share one box.
window.FILM = {
  frames: 121,
  k2last: 120,        // hold 3's still is k2 frame 120 (the sharpest of the last three); the scrub ends there
  seg: { d: [52, 82, 22, 82, 26], m: [46, 64, 20, 64, 24] },  // short holds: most of the scroll is moving footage
  // subject boxes per hold (share of the frame: x0, y0, x1, y1), measured from the stills
  subj: { 1: [0.258, 0.031, 0.742, 0.954], 2: [0.18, 0.126, 0.822, 0.882], 3: [0.202, 0.09, 0.79, 0.881] },
  // callout anchors on b1 (share of the frame), [x at the right edge, x at the left edge, y]
  callouts: [
    { k: "c1", pts: [[0.676, 0.322, 0.17]] },
    { k: "c2", pts: [[0.672, 0.338, 0.325]] },
    { k: "c3", pts: [[0.735, 0.272, 0.44], [0.742, 0.262, 0.6]] },
    { k: "c4", pts: [[0.703, 0.3, 0.752]] },
    { k: "c5", pts: [[0.69, 0.31, 0.86]] },
  ],
  field: "#050409",   // the stills' own near-black, so the frame edge melts into the stage
};
