export type LanguageCode = 'de' | 'en';

export const TRANSLATIONS = {
  de: {
    // Navigation & Global
    navProduct: 'Produkt',
    navWorkflows: 'Funktionen',
    navModels: 'KI-Engine',
    navPricing: 'Open Beta & Pro',
    navLogin: 'Anmelden',
    navAccount: 'Konto',
    navLibrary: 'Projekte',
    navOpenStudio: 'Editor öffnen',
    statusReady: 'FFmpeg.wasm Lokal bereit',

    // Hero & Interactive Prism (100% honest technical positioning)
    heroTitle: 'KI-Schnittanalyse trifft echten Browser-Videoschnitt.',
    heroSubtitle:
      'Lade dein Video lokal in den Editor. Vela analysiert Tonspur und Transkript (via Groq Whisper & Llama, Gemini BYOK oder lokale Audio-DSP), plant Schnitte sowie Untertitel und rendert deine MP4 datenschutzfreundlich direkt im Browser per FFmpeg.wasm.',
    heroPrimaryCta: 'Editor öffnen',
    heroUploadCta: 'Video / Audio laden',
    prismReset: 'Zurücksetzen',
    prismStartWorkflow: 'Ausprobieren',

    // 6 Spectrum Capabilities (Only genuine implemented capabilities)
    capCutTitle: 'Sprechpausen entfernen',
    capCutDesc:
      'Misst ruhige Passagen in deiner Audiospur per WebAudio-Pegel (RMS) oder Transkript und schneidet sie mit kurzem Atem-Polster heraus.',
    capOverlayTitle: 'Bilder an Zeitstempel setzen',
    capOverlayDesc:
      'Platziert hochgeladene Grafiken oder B-Roll sauber als PiP oder Vollbild auf die Overlay-Spur — an deinen gewünschten Sekunden.',
    capSubTitle: 'Untertitel aus echtem Transkript',
    capSubDesc:
      'Erzeugt Untertitel über Groq Whisper oder Gemini STT — und erfindet niemals Fake-Texte, wenn kein API-Key aktiv ist.',
    capAudioTitle: 'Stimme & Musik abmischen',
    capAudioDesc:
      'Kombiniert Voice-Clarity-Filter (-14 LUFS) und Sidechain-Ducking per FFmpeg, damit Hintergrundmusik beim Sprechen weich abregelt.',
    capMatchTitle: 'Schnittstil übertragen',
    capMatchDesc:
      'Analysiert Schnittlänge, Kontrastwerte und Motion-Kurven eines Beispielclips lokal und wendet sie auf dein Material an.',
    capRenderTitle: 'Lokaler MP4-Export (bis 1080p)',
    capRenderDesc:
      'Rendert deinen Schnittplan ohne Wasserzeichen über FFmpeg.wasm direkt im Browser (ideal für Clips bis ca. 5 Min.).',

    // Banner Showcase
    bannerTag: 'TIMELINE-ARCHITEKTUR',
    bannerTitle: 'Volle Kontrolle über jede Spur.',
    bannerDesc:
      'Jeder automatische Schnittplan landet transparent als bearbeitbare Spur in der Multi-Track-Timeline — du kannst jeden Cut verschieben, kürzen oder rückgängig machen.',
    stageOneTag: '01 · AUDIO & TRANSKRIPT',
    stageOneTitle: 'Audio extrahieren & verstehen',
    stageOneDesc: 'Vela liest Sprachpegel lokal im Browser aus und transkribiert optional über Groq Whisper oder deinen Gemini-Key.',
    stageTwoTag: '02 · MODULARES AI-INTERFACE',
    stageTwoTitle: 'Offen für eigene Modelle (lib/ai-engine.ts)',
    stageTwoDesc: 'Alle Schnitt-Entscheidungen laufen über ein klares Provider-Interface — bereit für Groq, Gemini, lokale DSP oder spätere eigene ONNX-Modelle.',
    stageThreeTag: '03 · FFMPEG.WASM IM BROWSER',
    stageThreeTitle: 'Lokal rendern ohne Video-Upload',
    stageThreeDesc: 'Dein fertiges Video (720p oder 1080p MP4) wird lokal im Arbeitsspeicher per Single-Threaded FFmpeg.wasm ohne Wasserzeichen exportiert.',

    // Engine Section
    modelsTag: 'MODULARE KI-ARCHITEKTUR · lib/ai-engine.ts',
    modelsTitle: 'Wähle, wie dein Schnittplan entsteht.',
    modelsSubtitle:
      'Egal ob mit Groq Whisper + Llama (/api/ai-edit), eigenem Gemini-Schlüssel oder komplett offline per Audio-DSP: jeder Provider liefert dasselbe überprüfbare Schnittplan-Format.',
    speedLabel: 'Tempo',
    precisionLabel: 'Kontext',

    // Pricing (Honest 2-tier Open Beta + Pro Waitlist)
    pricingTag: 'TARIFE · TRANSPARENZ',
    pricingTitle: 'Kostenlos in der Open Beta.',
    pricingSubtitle:
      'Kein bezahltes Abo und keine künstlichen Wasserzeichen. Pro für längere 4K-Cloud-Renders befindet sich noch in Entwicklung und ist noch nicht buchbar.',
    billingMonthly: 'Open Beta',
    billingYearly: 'Geplant',
    perMonth: '/ Monat',
    billedYearly: 'in Entwicklung',
    currentPlanBadge: 'Aktiv',
    popularBadge: 'Open Beta',
    chooseFree: 'Kostenlos im Editor starten (0 €)',
    choosePro: 'Bald verfügbar · Infos & Warteliste',
    chooseStudio: 'Bald verfügbar · Infos & Warteliste',
    manageBilling: 'Tarif-Infos',
    upgradeActivated: 'Open Beta aktiv — alle lokalen Werkzeuge stehen bereit.',

    // Account, Legal & Footer
    footerLegal: 'Rechtliches',
    imprint: 'Impressum',
    privacy: 'Datenschutz',
    terms: 'Nutzungsbedingungen',
    withdrawal: 'Kostenhinweis',
    close: 'Schließen',

    // Studio & Console
    consoleTitle: 'Studio Konsole',
    consoleSubtitle: 'Medien laden · Schnitt planen · FFmpeg.wasm Export',
    tabCommand: 'Schnitt-Pipeline',
    tabMatch: 'Stil-Vorlage',
    quickRecipes: 'Voreinstellungen',
    attachMedia: 'Video / Bild / Musik',
    compilePlan: 'Schnitt planen',
    renderingBtn: 'FFmpeg läuft…',
    renderFfmpegBtn: 'MP4 exportieren',
    previewOriginal: 'Original',
    previewEdited: 'Bearbeitet',
    previewSplit: 'Vergleich',
    settingsTitle: 'KI-Provider, API-Keys & Optionen',
    exportTitle: 'MP4 lokal exportieren (FFmpeg.wasm)',
    projectsTitle: 'Vela / Projekte',
    searchProjects: 'Projekte suchen…',
    newProject: 'Neues Projekt',
    welcomeUser: 'Willkommen',
    lockedUpgradeHint: 'Diese Option befindet sich noch in Entwicklung (Pro).',
    cloudSynced: 'Einstellungen synchron',
    cloudSyncing: 'Synchronisiert…',
    cloudSyncNow: 'Einstellungen sichern',
  },
  en: {
    // Navigation & Global
    navProduct: 'Product',
    navWorkflows: 'Features',
    navModels: 'AI Engine',
    navPricing: 'Open Beta & Pro',
    navLogin: 'Sign In',
    navAccount: 'Account',
    navLibrary: 'Projects',
    navOpenStudio: 'Open Editor',
    statusReady: 'FFmpeg.wasm Local Ready',

    // Hero & Interactive Prism
    heroTitle: 'AI cut planning meets local browser video editing.',
    heroSubtitle:
      'Load your footage directly in the browser. Vela analyzes audio energy and transcripts (via Groq Whisper & Llama, Gemini BYOK, or local Audio DSP), plans cuts and captions, and exports watermark-free MP4 locally via FFmpeg.wasm.',
    heroPrimaryCta: 'Open Editor',
    heroUploadCta: 'Load Video / Audio',
    prismReset: 'Reset prism',
    prismStartWorkflow: 'Try workflow',

    // 6 Spectrum Capabilities
    capCutTitle: 'Trim Silent Pauses',
    capCutDesc:
      'Measures quiet gaps via WebAudio RMS levels or real transcripts and removes dead air with smooth audio padding.',
    capOverlayTitle: 'Place Image Overlays',
    capOverlayDesc:
      'Adds uploaded photos or B-roll cleanly onto the overlay track as PiP or fullscreen at your chosen timestamps.',
    capSubTitle: 'Real-Transcript Subtitles',
    capSubDesc:
      'Generates time-synced captions via Groq Whisper or Gemini STT — and never invents fake text offline.',
    capAudioTitle: 'Voice & Music Mix',
    capAudioDesc:
      'Combines speech clarity filtering (-14 LUFS) with FFmpeg sidechain ducking so music lowers gently during dialogue.',
    capMatchTitle: 'Style Template Transfer',
    capMatchDesc:
      'Measures cut rhythm, color contrast, and motion framing locally from an example clip and maps them onto your timeline.',
    capRenderTitle: 'Local MP4 Export (up to 1080p)',
    capRenderDesc:
      'Renders watermark-free H.264/AAC MP4 files locally via FFmpeg.wasm in your browser (best up to ~5 min clips).',

    // Banner Showcase
    bannerTag: 'TIMELINE ARCHITECTURE',
    bannerTitle: 'Full manual control on every track.',
    bannerDesc:
      'Every planned cut, overlay, subtitle, and speed segment lands transparently on editable timeline tracks so you can adjust or undo anything.',
    stageOneTag: '01 · AUDIO & TRANSCRIPT',
    stageOneTitle: 'Extract audio & transcribe',
    stageOneDesc: 'Measures speech RMS locally and optionally runs real Whisper or Gemini transcription before planning cuts.',
    stageTwoTag: '02 · MODULAR AI INTERFACE',
    stageTwoTitle: 'Ready for custom models (lib/ai-engine.ts)',
    stageTwoDesc: 'All cut logic runs behind a clean provider contract — swap between Groq, Gemini, local DSP, or your own trained model.',
    stageThreeTag: '03 · LOCAL FFMPEG.WASM',
    stageThreeTitle: 'Privacy-friendly local export',
    stageThreeDesc: 'Renders 720p or 1080p MP4 masters right in browser memory via single-threaded FFmpeg.wasm with zero watermarks.',

    // Engine Section
    modelsTag: 'MODULAR AI ENGINE · lib/ai-engine.ts',
    modelsTitle: 'Choose how your cuts are planned.',
    modelsSubtitle:
      'Use Groq Whisper + Llama (/api/ai-edit), your own Gemini key, or 100% offline Audio DSP — every provider outputs the same validated CutPlan.',
    speedLabel: 'Speed',
    precisionLabel: 'Context',

    // Pricing
    pricingTag: 'PLANS · HONEST ROADMAP',
    pricingTitle: 'Free during Open Beta.',
    pricingSubtitle:
      'No paywalls and no watermarks. Pro cloud rendering for long 4K videos is still in development and not bookable yet.',
    billingMonthly: 'Open Beta',
    billingYearly: 'Planned',
    perMonth: '/ month',
    billedYearly: 'in development',
    currentPlanBadge: 'Active',
    popularBadge: 'Open Beta',
    chooseFree: 'Start Free in Editor (€0)',
    choosePro: 'Coming soon · Waitlist',
    chooseStudio: 'Coming soon · Waitlist',
    manageBilling: 'Plan Info',
    upgradeActivated: 'Open Beta active — all local editing features unlocked.',

    // Account, Legal & Footer
    footerLegal: 'Legal',
    imprint: 'Legal Notice',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    withdrawal: 'Billing Notice',
    close: 'Close',

    // Studio & Console
    consoleTitle: 'Studio Console',
    consoleSubtitle: 'Load media · Plan cuts · FFmpeg.wasm Export',
    tabCommand: 'Pipeline',
    tabMatch: 'Style Match',
    quickRecipes: 'Presets',
    attachMedia: 'Video / Image / Music',
    compilePlan: 'Plan Cuts',
    renderingBtn: 'FFmpeg running…',
    renderFfmpegBtn: 'Export MP4',
    previewOriginal: 'Original',
    previewEdited: 'Edited',
    previewSplit: 'Split',
    settingsTitle: 'AI Provider, API Keys & Settings',
    exportTitle: 'Export MP4 Locally (FFmpeg.wasm)',
    projectsTitle: 'Vela / Projects',
    searchProjects: 'Search projects…',
    newProject: 'New Project',
    welcomeUser: 'Welcome',
    lockedUpgradeHint: 'This cloud feature is still in development (Pro).',
    cloudSynced: 'Settings synced',
    cloudSyncing: 'Syncing…',
    cloudSyncNow: 'Save Settings',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.de;
