export type LanguageCode = 'de' | 'en';

export const TRANSLATIONS = {
  de: {
    // Navigation & Global
    navProduct: 'Produkt',
    navWorkflows: 'Workflows',
    navEngine: 'Engine',
    navPricing: 'Preise',
    navLogin: 'Anmelden',
    navLibrary: 'Projekte',
    navOpenStudio: 'Studio öffnen',
    statusReady: 'Gemini × FFmpeg Pipeline aktiv',

    // Hero & Interactive Prism
    heroEyebrow: 'VELA STUDIO · CUT ENGINE V2',
    heroTitle: 'Videoproduktion mit voller Präzision.',
    heroSubtitle:
      'Lade Videos, Bilder und Musik direkt in die Studio Console. Vela analysiert Sprache, Szenen und Beats automatisch, plant animierte Bildeinblendungen samt Untertiteln und rendert dein fertiges 4K-Master über FFmpeg.',
    heroPrimaryCta: 'Studio öffnen',
    heroUploadCta: 'Video, Bilder & Musik laden',
    prismHintClosed: 'Klicken, um alle Funktionen aufzufächern',
    prismHintOpen: 'Spektrum aktiv · Workflow direkt starten (nochmal klicken für Monochrom)',
    prismReset: 'Zurück zu Monochrom',
    prismStartWorkflow: 'Im Studio starten',

    // 6 Spectrum Capabilities
    capCutTitle: 'Präzisions-Rohschnitt',
    capCutDesc:
      'Isoliert Sprachbänder (120–3800 Hz), entfernt Stille und kurze Versprecher mit 85–110 ms Atem-Polster und findet automatisch den stärksten Hook.',
    capOverlayTitle: 'Animierte Bildeinblendungen',
    capOverlayDesc:
      'Platziert hochgeladene Grafiken und B-Roll exakt an passenden Aussagen — mit Ken-Burns-Fahrt, Pop-In oder Slide direkt in Vorschau und MP4.',
    capSubTitle: 'Wortgenaue Untertitel',
    capSubDesc:
      'Erzeugt synchronisierte Untertitel mit aktiver Wort-Hervorhebung im Creator-, Gaming- oder Minimal-Stil über eingebettete libass-Typografie.',
    capAudioTitle: 'Stimm- & Musik-Mastering',
    capAudioDesc:
      'Präsenz-EQ für klare Stimme, weiche 20 ms Mikro-Crossfades, automatisches Musik-Ducking unter Sprache und −14 LUFS Sendelautheit.',
    capMatchTitle: 'Referenz-Stil klonen',
    capMatchDesc:
      'Überträgt Schnitttempo, Zoom-Rhythmus, Bildkontrast und Untertitel-Design von jedem vorhandenen Video auf neues Rohmaterial.',
    capRenderTitle: '4K 60fps FFmpeg-Master',
    capRenderDesc:
      'Rendert die gesamte Timeline kostenlos und ohne Wasserzeichen als H.264-MP4 im Browser-Worker oder nativ in der Windows-App.',

    // Banner Showcase
    bannerTag: 'HARDWARE-GRADE TIMELINE',
    bannerTitle: 'Jeder automatische Schnitt bleibt vollständig auf der Timeline editierbar.',
    bannerDesc:
      'Alle Arbeitsschritte kompilieren in eine nicht-destruktive Edit Decision List. Vorschau, manuelle Trims, Bildpositionen, Kurven und Undo/Redo arbeiten nahtlos zusammen.',
    stageOneTag: '01 / MEDIEN-INPUT',
    stageOneTitle: 'Video, Bilder & Audio',
    stageOneDesc: 'Drag & Drop oder Datei-Anhang direkt in der Konsole mit automatischer Rollenzuweisung.',
    stageTwoTag: '02 / SIGNAL & VISION ENGINE',
    stageTwoTitle: 'DSP + Bildanalyse + Modell',
    stageTwoDesc: 'Misst Sprachpausen, Szenenwechsel, Motiv-Fokus, Belichtung und musikalische Beats vorab auf 10 ms genau.',
    stageThreeTag: '03 / FFMPEG BACKGROUND',
    stageThreeTitle: 'Bis 4K 60fps MP4 Export',
    stageThreeDesc: 'Erzeugt fertige H.264/AAC-Dateien mit eingebrannten Schriften und Sidechain-Kompression.',

    // Pricing
    pricingTag: 'PREISE & MODELLE',
    pricingTitle: 'Kostenlos starten. Bei Bedarf hochskalieren.',
    pricingSubtitle:
      'Großzügiger Gratis-Zugang ohne Wasserzeichen. Pro und Studio schalten stärkere Schnitt-Modelle, höhere Limits und 4K 60fps frei — direkt über Stripe.',
    billingMonthly: 'Monatlich',
    billingYearly: 'Jährlich (−22 %)',
    perMonth: '/ Monat',
    billedYearly: 'jährlich abgerechnet',
    currentPlanBadge: 'Aktueller Tarif',
    popularBadge: 'Empfohlen',
    chooseFree: 'Kostenlos starten',
    choosePro: 'Mit Stripe upgraden · Pro',
    chooseStudio: 'Mit Stripe upgraden · Studio',
    manageBilling: 'Abo verwalten (Stripe)',
    upgradeActivated: 'Upgrade aktiv — alle Modelle dieses Tarifs stehen sofort bereit.',

    // Legal & Footer
    footerLegal: 'Rechtliches',
    imprint: 'Impressum',
    privacy: 'Datenschutz',
    terms: 'Nutzungsbedingungen',
    withdrawal: 'Widerruf',
    close: 'Schließen',

    // Studio & Console
    consoleTitle: 'Vela Studio Console',
    consoleSubtitle: 'Medien anhängen · Ablauf beschreiben · Mit FFmpeg rendern',
    tabCommand: 'Studio Console',
    tabMatch: 'Match My Cut',
    quickRecipes: 'Creator Presets',
    attachMedia: 'Video / Bild / Musik',
    compilePlan: 'Schnitt kompilieren',
    renderingBtn: 'FFmpeg läuft…',
    renderFfmpegBtn: 'Mit FFmpeg rendern',
    previewOriginal: 'Original',
    previewEdited: 'Master Cut',
    previewSplit: 'Split',
    settingsTitle: 'Engine, Modelle & Branding',
    exportTitle: 'Master MP4 exportieren',
    projectsTitle: 'Vela / Projekte',
    searchProjects: 'Projekte durchsuchen…',
    newProject: 'Neues Projekt',
    welcomeUser: 'Willkommen zurück',
    lockedUpgradeHint: 'Dieses Modell benötigt ein höheres Abo. Jetzt freischalten.',
  },
  en: {
    // Navigation & Global
    navProduct: 'Product',
    navWorkflows: 'Workflows',
    navEngine: 'Engine',
    navPricing: 'Pricing',
    navLogin: 'Sign In',
    navLibrary: 'Projects',
    navOpenStudio: 'Open Studio',
    statusReady: 'Gemini × FFmpeg Pipeline Operational',

    // Hero & Interactive Prism
    heroEyebrow: 'VELA STUDIO · CUT ENGINE V2',
    heroTitle: 'Autonomous video production infrastructure.',
    heroSubtitle:
      'Drop videos, images, and music directly into Studio Console. Vela analyzes speech, scenes, and beats, schedules animated image overlays with word-synced subtitles, and renders your 4K master via FFmpeg.',
    heroPrimaryCta: 'Open Studio',
    heroUploadCta: 'Upload Video, Images & Music',
    prismHintClosed: 'Click prism to refract capabilities',
    prismHintOpen: 'Spectrum active · Click any card to launch (click prism to reset)',
    prismReset: 'Reset to monochrome',
    prismStartWorkflow: 'Launch workflow',

    // 6 Spectrum Capabilities
    capCutTitle: 'Precision Auto-Cut',
    capCutDesc:
      'Isolates vocal bands (120–3800 Hz), trims silences and isolated stutters with 85–110 ms breath padding, and scores opening hooks.',
    capOverlayTitle: 'Animated Image Overlays',
    capOverlayDesc:
      'Places uploaded images and B-roll at matching spoken moments with Ken Burns drift, pop, or slide curves in preview and MP4.',
    capSubTitle: 'Word-Synced Subtitles',
    capSubDesc:
      'Generates time-locked captions with active-word highlighting in Creator, Gaming, or Minimal typography via libass.',
    capAudioTitle: 'Voice & Sidechain Mastering',
    capAudioDesc:
      'Presence EQ for clear speech, 20 ms micro-crossfades, automatic music ducking beneath dialogue, and −14 LUFS loudness normalization.',
    capMatchTitle: 'Reference Cut Matching',
    capMatchDesc:
      'Transfers cut cadence, punch-in zoom timing, contrast profile, and caption typography from any finished reference clip.',
    capRenderTitle: '4K 60fps FFmpeg Master',
    capRenderDesc:
      'Renders the entire multi-track sequence in the background via browser WebAssembly or native desktop FFmpeg with zero watermarks.',

    // Banner Showcase
    bannerTag: 'HARDWARE-GRADE TIMELINE',
    bannerTitle: 'Every automated cut remains 100% editable on the timeline.',
    bannerDesc:
      'All operations compile into a non-destructive Edit Decision List. Live preview, manual trims, overlay positioning, speed curves, and undo/redo stay completely synchronized.',
    stageOneTag: '01 / MEDIA INPUT',
    stageOneTitle: 'Video, Images & Audio',
    stageOneDesc: 'Drag & drop or attach files right inside Studio Console with automatic role assignment.',
    stageTwoTag: '02 / SIGNAL & VISION ENGINE',
    stageTwoTitle: 'DSP + Vision + Cut Model',
    stageTwoDesc: 'Measures speech boundaries, scene transitions, subject focus, exposure, and musical beats at 10 ms resolution.',
    stageThreeTag: '03 / FFMPEG BACKGROUND',
    stageThreeTitle: 'Up to 4K 60fps MP4 Master',
    stageThreeDesc: 'Produces clean H.264/AAC outputs with embedded typography and sidechain audio compression.',

    // Pricing
    pricingTag: 'PLANS & MODELS',
    pricingTitle: 'Start free. Scale when production demands it.',
    pricingSubtitle:
      'Generous free tier with zero watermarks. Pro and Studio unlock stronger cut models, higher volume limits, and 4K 60fps export powered by Stripe.',
    billingMonthly: 'Monthly',
    billingYearly: 'Yearly (−22%)',
    perMonth: '/ month',
    billedYearly: 'billed annually',
    currentPlanBadge: 'Current Plan',
    popularBadge: 'Recommended',
    chooseFree: 'Start for free',
    choosePro: 'Upgrade with Stripe · Pro',
    chooseStudio: 'Upgrade with Stripe · Studio',
    manageBilling: 'Manage subscription (Stripe)',
    upgradeActivated: 'Upgrade active — all tier models and export capabilities are unlocked.',

    // Legal & Footer
    footerLegal: 'Legal',
    imprint: 'Legal Notice',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    withdrawal: 'Withdrawal',
    close: 'Close',

    // Studio & Console
    consoleTitle: 'Vela Studio Console',
    consoleSubtitle: 'Attach media · Direct sequence · Render with FFmpeg',
    tabCommand: 'Studio Console',
    tabMatch: 'Match My Cut',
    quickRecipes: 'Creator Presets',
    attachMedia: 'Video / Image / Music',
    compilePlan: 'Compile Cut',
    renderingBtn: 'FFmpeg running…',
    renderFfmpegBtn: 'Render with FFmpeg',
    previewOriginal: 'Original',
    previewEdited: 'Master Cut',
    previewSplit: 'Split',
    settingsTitle: 'Engine, Models & Branding',
    exportTitle: 'Export Master MP4',
    projectsTitle: 'Vela / Projects',
    searchProjects: 'Search projects…',
    newProject: 'New Project',
    welcomeUser: 'Welcome back',
    lockedUpgradeHint: 'This model tier requires an upgraded subscription.',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.de;
