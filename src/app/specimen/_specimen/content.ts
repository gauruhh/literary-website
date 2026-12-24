/**
 * PLACEHOLDER CONTENT FOR THE PHASE 7 DESIGN SPECIMENS. NOT LITERATURE (CLAUDE.md rule 1).
 *
 * Every title, line, description, date and count here is fabricated and labelled as a
 * placeholder. Nothing is taken from the owner's works or from the reference screenshots.
 * The specimen route exists only in builds made with DESIGN_SPECIMENS=1 (next.config.ts).
 * Interface strings are specimen-only (not in messages/*.json); the Nepali wording is
 * provisional and goes to the Nepali review with the rest of the interface.
 */

export const LANGS = ["ne", "en"] as const;
export const THEMES = ["light", "dark"] as const;
export type Lang = (typeof LANGS)[number];
export type Theme = (typeof THEMES)[number];

export const VIEWS = [
  "home",
  "poetry",
  "poem",
  "stories",
  "story",
  "chapter",
  "chapter-final",
  "writings",
  "writing",
  "image-only",
  "collection",
  "manga",
  "manga-work",
  "manga-final",
  "search",
  "search-empty",
  "protected",
  "sign-in",
  "sign-up",
  "account",
  "not-found",
  "typography",
  "system",
] as const;
export type View = (typeof VIEWS)[number];

export type Form = "poetry" | "stories" | "writings" | "manga";

/** Which placeholder artwork a work shows; "none" uses the typographic fallback. */
export type Art = "hills" | "circle" | "window" | "panels" | "none";

export type Work = {
  slug: string;
  form: Form;
  /** The work's own language: never changed by the interface language. */
  lang: Lang;
  title: string;
  description: string;
  date: { ne: string; en: string };
  minutes?: number;
  chapters?: number;
  images?: number;
  art: Art;
  protected?: boolean;
  imageOnly?: boolean;
};

const d = (ne: string, en: string) => ({ ne, en });

/** Fabricated works, newest first. */
export const WORKS: Work[] = [
  {
    slug: "placeholder-poem-one",
    form: "poetry",
    lang: "ne",
    title: "नमुना कविता एक",
    description: "डिजाइन समीक्षाका लागि बनाइएको नमुना विवरण (placeholder)।",
    date: d("१४ डिसेम्बर २०२६", "14 December 2026"),
    minutes: 2,
    art: "none",
  },
  {
    slug: "placeholder-story-one",
    form: "stories",
    lang: "en",
    title: "Placeholder story in chapters",
    description: "A fabricated description of a chaptered placeholder story, for design review.",
    date: d("१२ डिसेम्बर २०२६", "12 December 2026"),
    minutes: 9,
    chapters: 3,
    art: "hills",
  },
  {
    slug: "placeholder-writing-one",
    form: "writings",
    lang: "en",
    title: "Placeholder essay with a figure",
    description: "A fabricated reflection used to test prose, a figure, a caption and a note.",
    date: d("१० डिसेम्बर २०२६", "10 December 2026"),
    minutes: 5,
    art: "circle",
  },
  {
    slug: "placeholder-illustrated-one",
    form: "manga",
    lang: "ne",
    title: "नमुना चित्रकथा",
    description: "चित्रकथाको नमुना विवरण (placeholder)।",
    date: d("८ डिसेम्बर २०२६", "8 December 2026"),
    chapters: 2,
    art: "panels",
  },
  {
    slug: "placeholder-poem-two",
    form: "poetry",
    lang: "en",
    title: "Placeholder poem two",
    description: "A fabricated placeholder description.",
    date: d("६ डिसेम्बर २०२६", "6 December 2026"),
    minutes: 1,
    art: "none",
  },
  {
    slug: "placeholder-poem-three",
    form: "poetry",
    lang: "ne",
    title: "नमुना कविता तीन (placeholder)",
    description: "नमुना विवरण।",
    date: d("४ डिसेम्बर २०२६", "4 December 2026"),
    minutes: 2,
    art: "none",
    protected: true,
  },
  {
    slug: "placeholder-image-only",
    form: "writings",
    lang: "en",
    title: "Placeholder image-only work",
    description: "A fabricated work made of a single placeholder image.",
    date: d("३ डिसेम्बर २०२६", "3 December 2026"),
    images: 1,
    art: "window",
    imageOnly: true,
  },
  {
    slug: "placeholder-story-two",
    form: "stories",
    lang: "ne",
    title: "नमुना छोटो कथा",
    description: "छोटो कथाको नमुना विवरण (placeholder)।",
    date: d("२ डिसेम्बर २०२६", "2 December 2026"),
    minutes: 6,
    art: "none",
  },
  {
    slug: "placeholder-story-three",
    form: "stories",
    lang: "en",
    title: "Placeholder short story",
    description: "A fabricated placeholder description.",
    date: d("१ डिसेम्बर २०२६", "1 December 2026"),
    minutes: 12,
    art: "none",
  },
  {
    slug: "placeholder-writing-two",
    form: "writings",
    lang: "ne",
    title: "नमुना लेख",
    description: "लेखको नमुना विवरण (placeholder)।",
    date: d("२९ नोभेम्बर २०२६", "29 November 2026"),
    minutes: 4,
    art: "none",
  },
  {
    slug: "placeholder-illustrated-two",
    form: "manga",
    lang: "en",
    title: "Placeholder illustrated work",
    description: "A fabricated placeholder description.",
    date: d("२७ नोभेम्बर २०२६", "27 November 2026"),
    chapters: 1,
    art: "window",
  },
  {
    slug: "placeholder-illustrated-three",
    form: "manga",
    lang: "en",
    title: "Placeholder picture story",
    description: "A fabricated placeholder description.",
    date: d("२५ नोभेम्बर २०२६", "25 November 2026"),
    chapters: 4,
    art: "none",
  },
];

export const byForm = (form: Form) => WORKS.filter((w) => w.form === form);

export type Collection = {
  slug: string;
  form: Form;
  kind: "collection" | "series";
  lang: Lang;
  title: string;
  description: string;
  count: number;
  minutes: number;
  tone: 1 | 2 | 3;
};

export const COLLECTIONS: Collection[] = [
  {
    slug: "placeholder-collection",
    form: "poetry",
    kind: "collection",
    lang: "ne",
    title: "नमुना सङ्ग्रह",
    description: "सङ्ग्रहको नमुना विवरण (placeholder)।",
    count: 3,
    minutes: 6,
    tone: 1,
  },
  {
    slug: "placeholder-series",
    form: "stories",
    kind: "series",
    lang: "en",
    title: "Placeholder series",
    description: "A fabricated series description for design review.",
    count: 2,
    minutes: 15,
    tone: 2,
  },
  {
    slug: "placeholder-notes",
    form: "writings",
    kind: "collection",
    lang: "en",
    title: "Placeholder notes",
    description: "A fabricated collection description.",
    count: 4,
    minutes: 18,
    tone: 3,
  },
];

/** Verse with authored indentation and stanza breaks (placeholder lines, as in doc/fixtures). */
export const POEM_NE = [
  "नमुना पङ्क्ति १ — यहाँ लेखकको पाठ आउनेछ ।",
  "    नमुना पङ्क्ति २ (चार खाली ठाउँ) ।",
  "नमुना पङ्क्ति ३ — क्‍ष, द्‌व, श्र, त्र ॥",
  "",
  "नमुना पङ्क्ति ४, लामो पङ्क्ति जसले साँघुरो पर्दामा बेरिँदा झुन्डिएको इन्डेन्ट देखाउँछ (placeholder) ।",
  "        नमुना पङ्क्ति ५ (आठ खाली ठाउँ) ॥१॥",
  "",
  "नमुना पङ्क्ति ६ — placeholder line in English, mixed ।",
].join("\n");

export const POEM_EN = [
  "Placeholder line one,",
  "  placeholder line two (two spaces),",
  "a third placeholder line that is long enough to wrap on a narrow screen and hang,",
  "",
  "    placeholder line four — after a stanza break.",
].join("\n");

export const PROSE_EN = [
  "Placeholder paragraph one. This fabricated prose stands in for the author's text so that the measure, the line height and the paragraph rhythm can be judged without using a real work.",
  "Placeholder paragraph two. It is long enough to wrap several times at desktop width, and it includes an emphasised phrase and a note reference to test inline styles.",
  "Placeholder paragraph three, after the figure. The text continues at the same measure, so the figure sits within the reading rhythm rather than interrupting it.",
];

export const PROSE_NE = [
  "नमुना अनुच्छेद एक। यो बनावटी गद्य लेखकको पाठको सट्टा राखिएको हो, ताकि पङ्क्तिको चौडाइ, पङ्क्तिबीचको दूरी र अनुच्छेदको लय वास्तविक रचना प्रयोग नगरी जाँच्न सकियोस् (placeholder)।",
  "नमुना अनुच्छेद दुई। यो डेस्कटपमा पनि केही पङ्क्तिमा बेरिन पुग्ने गरी लामो छ (placeholder)।",
];

export const CHAPTERS = [
  { n: 1, title: { ne: "नमुना अध्याय एक", en: "Placeholder chapter one" } },
  { n: 2, title: { ne: "नमुना अध्याय दुई", en: "Placeholder chapter two" } },
  { n: 3, title: { ne: "नमुना अध्याय तीन", en: "Placeholder chapter three" } },
];

/**
 * The five existing reactions (provisional labels, CLAUDE.md) with the emoji from the
 * reference. The mapping is a proposal for the owner to verify; ids and data are unchanged.
 */
export const REACTIONS = [
  { id: "loved", emoji: "❤️", ne: "मन पर्‍यो", en: "Loved it" },
  { id: "heartbreaking", emoji: "💔", ne: "मन दुख्यो", en: "It hurt" },
  { id: "thought_provoking", emoji: "🤔", ne: "सोच्न बाध्य बनायो", en: "Made me think" },
  { id: "beautiful", emoji: "✨", ne: "सुन्दर", en: "Beautiful" },
  { id: "emotional", emoji: "🥹", ne: "भावुक बनायो", en: "Moved me" },
] as const;

const ui = {
  ne: {
    skip: "सामग्रीमा जानुहोस्",
    siteName: "Untitled",
    kicker: "एउटा निजी पुस्तकालय",
    tagline: "एक स्वतन्त्र साहित्यिक स्थान।",
    forms: { poetry: "कविता", stories: "कथा", writings: "लेखन", manga: "चित्रकथा" },
    formsOther: { poetry: "Poetry", stories: "Stories", writings: "Writings", manga: "Manga" },
    formSingular: { poetry: "कविता", stories: "कथा", writings: "लेख", manga: "चित्रकथा" },
    intro: {
      poetry: "एकल कविता र सङ्ग्रहहरू।",
      stories: "छोटा कथा र अध्यायमा लेखिएका कथा।",
      writings: "निबन्ध, चिन्तन र निजी लेखन।",
      manga: "चित्रमा भनिएका कथा।",
    },
    search: "खोज",
    menu: "मेनु",
    language: "भाषा: English मा बदल्नुहोस्",
    themeToDark: "अँध्यारो रूप",
    themeToLight: "उज्यालो रूप",
    account: "खाता",
    recent: "भर्खरै प्रकाशित",
    viewAll: "सबै हेर्नुहोस्",
    favourites: "लेखकका रोजाइ",
    favouritesNote: "प्रस्ताव मात्र: रोजाइ छान्ने सुविधा छुट्टै स्वीकृति चाहिन्छ।",
    browse: "विधा अनुसार",
    collections: "सङ्ग्रह र शृङ्खला",
    exploreCollections: "सङ्ग्रहहरू हेर्नुहोस्",
    latest: {
      poetry: "पछिल्लो कविता",
      stories: "पछिल्लो कथा",
      writings: "पछिल्लो लेख",
      manga: "पछिल्लो चित्रकथा",
    },
    explore: { poetry: "थप कविता", stories: "थप कथा", writings: "थप लेखन", manga: "थप चित्रकथा" },
    exploreAll: { poetry: "सबै कविता", stories: "सबै कथा", writings: "सबै लेखन", manga: "सबै चित्रकथा" },
    read: "पढ्नुहोस्",
    startReading: "पढ्न सुरु गर्नुहोस्",
    minRead: (n: string) => `${n} मिनेट`,
    chaptersN: (n: string) => `${n} अध्याय`,
    worksN: (n: string) => `${n} रचना`,
    imagesN: (n: string) => `${n} चित्र`,
    illustrated: "चित्र मात्र",
    writtenIn: { ne: "नेपालीमा लेखिएको", en: "अङ्ग्रेजीमा लेखिएको" },
    back: { poetry: "सबै कविता", stories: "सबै कथा", writings: "सबै लेखन", manga: "सबै चित्रकथा" },
    reactions: "प्रतिक्रिया",
    comments: "टिप्पणी",
    writeComment: "प्रतिक्रिया लेख्नुहोस्…",
    join: "कुराकानीमा सामेल हुनुहोस्",
    joinText: "प्रतिक्रिया दिन खाता बनाउनुहोस् वा साइन इन गर्नुहोस्।",
    createAccount: "खाता बनाउनुहोस्",
    signIn: "साइन इन",
    continueGuest: "अतिथिका रूपमा जारी राख्नुहोस्",
    fromSeries: "उही शृङ्खलाबाट",
    previous: "अघिल्लो",
    next: "अर्को",
    continueReading: "पढाइ जारी राख्नुहोस्",
    continueSub: "अझै केही पढ्न।",
    searchFor: "खोज्नुहोस्",
    translation: "यो रचना अर्को भाषामा",
    contents: "विषयसूची",
    chapters: "अध्यायहरू",
    chapterOf: (n: string, m: string) => `अध्याय ${n} / ${m}`,
    nextChapter: "अर्को अध्याय",
    backToStory: "कथामा फर्कनुहोस्",
    allChapters: "सबै अध्याय",
    inside: "यस सङ्ग्रहभित्र",
    moreCollections: "थप सङ्ग्रह",
    findTitle: "पढ्न केही खोज्नुहोस्।",
    findIntro: "कविता, कथा, विचार वा चित्रमा भनिएको संसार।",
    searchLabel: "शीर्षक, विवरण वा सङ्ग्रह खोज्नुहोस्",
    searchButton: "खोज्नुहोस्",
    all: "सबै",
    tips: "खोज्ने तरिका",
    tipsText: "शीर्षक, विवरण र सङ्ग्रहका नाम मात्र खोजिन्छन्; रचनाको पूरा पाठ खोजिँदैन।",
    results: (n: string) => `${n} नतिजा`,
    noResults: "यो खोजसँग मिल्ने केही भेटिएन।",
    noResultsHint: "अर्को शब्द प्रयोग गर्नुहोस्, वा विधा अनुसार हेर्नुहोस्।",
    protectedWork: "सुरक्षित रचना",
    protectedTitle: "यो रचना सुरक्षित छ।",
    protectedText: "पढ्न आफ्नो खातामा साइन इन गरी लेखकले दिएको कुञ्जी हाल्नुहोस्।",
    signInToUnlock: "खोल्न साइन इन गर्नुहोस्",
    newHere: "नयाँ हुनुहुन्छ?",
    elsewhere: "पढ्नका लागि अरू पनि छ।",
    welcome: "फेरि स्वागत छ।",
    welcomeText: "प्रतिक्रिया र भावना बाँड्न साइन इन गर्नुहोस्।",
    email: "इमेल ठेगाना",
    password: "पासवर्ड",
    show: "देखाउनुहोस्",
    forgot: "पासवर्ड बिर्सनुभयो?",
    publicReading: "सार्वजनिक रचना पढ्न खाता चाहिँदैन।",
    authIntro: "शब्दका लागि एउटा ठाउँ,",
    authIntro2: "र तिनलाई पढ्नेहरूका लागि।",
    profile: "प्रोफाइल",
    preferences: "रोजाइहरू",
    protectedWorks: "सुरक्षित रचनाहरू",
    security: "सुरक्षा",
    privacy: "गोपनीयता",
    displayName: "देखिने नाम",
    save: "सुरक्षित गर्नुहोस्",
    notFound: "यो पृष्ठ सूचीमा छैन।",
    notFoundText: "ठेगाना बदलिएको हुन सक्छ, वा यो रचना अहिले प्रकाशित छैन।",
    home: "गृहपृष्ठ",
    exploreLabel: "अन्वेषण",
    about: "परिचय",
    contact: "सम्पर्क",
    terms: "सर्तहरू",
    rights: "सर्वाधिकार सुरक्षित।",
    end: "अन्त्य",
    readOn: "अघि पढ्नुहोस्",
    // Sign-up: wording from messages/ne.json (Account.*) where it exists; the rest goes to the
    // Nepali wording review (D11).
    signUpTitle: "खाता बनाउनुहोस्",
    signUpText: "प्रतिक्रिया र टिप्पणी गर्न खाता बनाउनुहोस्। सार्वजनिक रचना पढ्न खाता चाहिँदैन।",
    displayNameHint: "तपाईंका टिप्पणीसँग देखिन्छ। १ देखि ६० अक्षर।",
    passwordRules: ["कम्तीमा १२ अक्षर", "सानो र ठूलो अङ्ग्रेजी अक्षर", "कम्तीमा एउटा अङ्क"],
    haveAccount: "पहिले नै खाता छ?",
    fromCollection: "सङ्ग्रह:",
    partOf: "सङ्ग्रहको अंश",
    viewCollection: "सङ्ग्रह हेर्नुहोस्",
    signOut: "साइन आउट",
    personalAccount: "पाठक खाता",
    changePicture: "तस्बिर बदल्नुहोस्",
    accountTitle: "तपाईंको खाता",
    favouritesIntro: "लेखकको आफ्नै शब्दमा एक पङ्क्तिको परिचय (placeholder)।",
    collectionsShort: "सङ्ग्रह",
    viewAllInSeries: (n: string) => `सबै ${n} कविता हेर्नुहोस्`,
    viewAllChapters: "सबै अध्याय हेर्नुहोस्",
    storyComplete: "कथा यहीँ पूरा हुन्छ।",
    mangaComplete: "चित्रकथा यहीँ पूरा हुन्छ।",
    finalChapter: "नमुना अन्तिम अध्याय",
    mangaPageLabel: "नमुना चित्रकथा पृष्ठ (placeholder)",
    completeNote:
      "प्रस्ताव मात्र: पूरा भएको रचनाको अन्तिम अध्यायपछि प्रतिक्रिया र टिप्पणी देखिन्छन्। रचना पूरा भएको जानकारी राख्न छुट्टै स्वीकृत सुविधा (D5) चाहिन्छ।",
  },
  en: {
    skip: "Skip to content",
    siteName: "Untitled",
    kicker: "A personal library",
    tagline: "An independent literary space.",
    forms: { poetry: "Poetry", stories: "Stories", writings: "Writings", manga: "Manga" },
    formsOther: { poetry: "कविता", stories: "कथा", writings: "लेखन", manga: "चित्रकथा" },
    formSingular: { poetry: "Poetry", stories: "Story", writings: "Writing", manga: "Manga" },
    intro: {
      poetry: "Single poems and collections.",
      stories: "Short stories and stories told in chapters.",
      writings: "Essays, reflections and personal writing.",
      manga: "Stories told in pictures.",
    },
    search: "Search",
    menu: "Menu",
    language: "Language: switch to Nepali",
    themeToDark: "Dark theme",
    themeToLight: "Light theme",
    account: "Account",
    recent: "Recently published",
    viewAll: "View all",
    favourites: "[Name]'s *favourites*.",
    favouritesNote: "Proposal only: choosing favourites needs a separately approved feature.",
    browse: "Browse by form",
    collections: "Collections & Series",
    exploreCollections: "Explore collections",
    latest: {
      poetry: "Latest poem",
      stories: "Latest story",
      writings: "Latest writing",
      manga: "Latest work",
    },
    explore: {
      poetry: "More poems",
      stories: "Explore stories",
      writings: "Explore writings",
      manga: "Explore manga",
    },
    exploreAll: {
      poetry: "Explore all poems",
      stories: "Explore all stories",
      writings: "Explore all writings",
      manga: "Explore all manga",
    },
    read: "Read",
    startReading: "Start reading",
    minRead: (n: string) => `${n} min read`,
    chaptersN: (n: string) => `${n} chapters`,
    worksN: (n: string) => `${n} works`,
    imagesN: (n: string) => (n === "1" ? "1 image" : `${n} images`),
    illustrated: "Illustrated",
    writtenIn: { ne: "Written in Nepali", en: "Written in English" },
    back: {
      poetry: "All poems",
      stories: "All stories",
      writings: "All writings",
      manga: "All manga",
    },
    reactions: "Reactions",
    comments: "Comments",
    writeComment: "Write a comment…",
    join: "Join the conversation",
    joinText: "Create an account or sign in to share your reaction.",
    createAccount: "Create account",
    signIn: "Sign in",
    continueGuest: "Continue as a guest",
    fromSeries: "From the same series",
    previous: "Previous",
    next: "Next",
    continueReading: "Continue *reading*.",
    continueSub: "A little more to discover.",
    searchFor: "Search",
    translation: "This work in another language",
    contents: "Contents",
    chapters: "Chapters",
    chapterOf: (n: string, m: string) => `Chapter ${n} of ${m}`,
    nextChapter: "Next chapter",
    backToStory: "Back to the story",
    allChapters: "All chapters",
    inside: "Inside this collection",
    moreCollections: "More collections",
    findTitle: "Find something *to read*.",
    findIntro: "A poem, a story, a thought, a world in pictures.",
    searchLabel: "Search titles, descriptions and collections",
    searchButton: "Search",
    all: "All",
    tips: "Search tips",
    tipsText:
      "Titles, descriptions and collection names are searched; the full text of works is not.",
    results: (n: string) => (n === "1" ? "1 result" : `${n} results`),
    noResults: "Nothing matches this search.",
    noResultsHint: "Try another word, or browse by form.",
    protectedWork: "Protected work",
    protectedTitle: "This work is protected.",
    protectedText: "To read it, sign in to your account and enter the key provided by the author.",
    signInToUnlock: "Sign in to unlock",
    newHere: "New here?",
    elsewhere: "There is always something else to read.",
    welcome: "Welcome back.",
    welcomeText: "Sign in to share your thoughts and reactions.",
    email: "Email address",
    password: "Password",
    show: "Show",
    forgot: "Forgot password?",
    publicReading: "Public reading never requires an account.",
    authIntro: "A place for words,",
    authIntro2: "and those who read them.",
    profile: "Profile",
    preferences: "Preferences",
    protectedWorks: "Protected works",
    security: "Security",
    privacy: "Privacy",
    displayName: "Display name",
    save: "Save",
    notFound: "This page is not in the catalogue.",
    notFoundText: "The address may have changed, or the work is not published now.",
    home: "Home",
    exploreLabel: "Explore",
    about: "About",
    contact: "Contact",
    terms: "Terms",
    rights: "All rights reserved.",
    end: "End",
    readOn: "Read on",
    signUpTitle: "Create an account",
    signUpText: "An account lets you react and comment. Reading public works never needs one.",
    displayNameHint: "Shown with your comments. 1 to 60 characters.",
    passwordRules: [
      "At least 12 characters",
      "Lower-case and capital letters",
      "At least one digit",
    ],
    haveAccount: "Already a reader?",
    fromCollection: "From",
    partOf: "Part of a collection",
    viewCollection: "View collection",
    signOut: "Sign out",
    personalAccount: "Reader account",
    changePicture: "Change picture",
    accountTitle: "Your *account*.",
    favouritesIntro: "Placeholder: a one-line introduction in the author's own words.",
    collectionsShort: "Collections",
    viewAllInSeries: (n: string) => `View all ${n} poems`,
    viewAllChapters: "View all chapters",
    storyComplete: "The story ends here.",
    mangaComplete: "The manga ends here.",
    finalChapter: "Placeholder final chapter",
    mangaPageLabel: "Placeholder manga page",
    completeNote:
      "Proposal only: a completed work's reactions and comments follow its final chapter. Knowing that a work is complete needs a separately approved feature (D5).",
  },
};

export type Strings = (typeof ui)["en"];
export const strings = (lang: Lang): Strings => ui[lang] as Strings;

/** Cards and lists use a short date (reference: "12 Dec"); the work page keeps the full date. */
export const shortDate = (date: string, lang: Lang) => {
  const [day, month] = date.split(" ");
  return lang === "en" ? `${day} ${month!.slice(0, 3)}` : `${day} ${month}`;
};

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
/** Interface numbers in the interface's digits (as toLocaleDigits does on the live site). */
export const num = (n: number, lang: Lang) =>
  lang === "ne" ? String(n).replace(/\d/g, (c) => DEVANAGARI_DIGITS[Number(c)]!) : String(n);
