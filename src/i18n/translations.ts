export type LanguageCode = 'de' | 'en';

export const TRANSLATIONS = {
  de: {
    // Navigation & Global
    navProduct: 'Produkt',
    navWorkflows: 'Möglichkeiten',
    navModels: 'Modelle',
    navPricing: 'Preise',
    navLogin: 'Anmelden',
    navAccount: 'Konto',
    navLibrary: 'Projekte',
    navOpenStudio: 'Studio öffnen',
    statusReady: 'Studio & FFmpeg bereit',

    // Hero & Interactive Prism (Zero AI cliché wording, zero hint text under triangle)
    heroTitle: 'Videos schneiden, ohne Zeit zu verlieren.',
    heroSubtitle:
      'Lade dein Rohmaterial, Bilder und Musik in den Arbeitsbereich. Beschreibe einfach deinen Ablauf — Vela entfernt Pausen, platziert Bildeinblendungen zum gesprochenen Satz, schreibt präzise Untertitel und exportiert bis 4K.',
    heroPrimaryCta: 'Studio öffnen',
    heroUploadCta: 'Dateien laden',
    prismReset: 'Zurücksetzen',
    prismStartWorkflow: 'Ausprobieren',

    // 6 Spectrum Capabilities (Human editorial titles)
    capCutTitle: 'Präziser Rohschnitt',
    capCutDesc:
      'Erkennt Atem- und Sprechpausen auf die Millisekunde genau, lässt Wörter sauber ausklingen und setzt starke Einstiege.',
    capOverlayTitle: 'Bilder zum passenden Satz',
    capOverlayDesc:
      'Fügt mehrere hochgeladene Grafiken oder neu generierte Motive genau an den Stellen ein, über die du sprichst.',
    capSubTitle: 'Wortgenaue Untertitel',
    capSubDesc:
      'Wandelt deine echte Sprache in synchronisierte Untertitel mit aktiver Wort-Betonung in klaren Typografie-Stilen um.',
    capAudioTitle: 'Stimmklarheit & Musik',
    capAudioDesc:
      'Hebt Stimmen sauber hervor, legt Musik dezent darunter und regelt sie während des Sprechens weich herunter.',
    capMatchTitle: 'Referenz-Schnitt übernehmen',
    capMatchDesc:
      'Übertrage den kompletten Stil eines fertigen Videos mit einem Klick — oder wähle Schnitt, Zooms, Look und Ton einzeln aus.',
    capRenderTitle: '4K Export ohne Wasserzeichen',
    capRenderDesc:
      'Fertige MP4-Dateien in bis zu 4K 60fps entstehen direkt lokal im Browser oder in der Windows-App.',

    // Banner Showcase
    bannerTag: 'TIMELINE-ARCHITEKTUR',
    bannerTitle: 'Alles bleibt bearbeitbar. Jede Spur unter deiner Kontrolle.',
    bannerDesc:
      'Jeder automatische Schritt landet sauber auf Video-, Einblendungs-, Untertitel- und Tonspuren. Du kannst jeden Schnitt manuell verschieben, kürzen oder rückgängig machen.',
    stageOneTag: '01 · EINGABE',
    stageOneTitle: 'Video, Bilder & Musik',
    stageOneDesc: 'Mehrere Bilder, Clips und Hintergrundmusik gleichzeitig in den Arbeitsbereich ziehen.',
    stageTwoTag: '02 · MODELL-KLASSEN',
    stageTwoTitle: 'Von Blitzschnell bis Maximum',
    stageTwoDesc: 'Wähle für jeden Entwurf zwischen sofortigem Rohschnitt oder höchster Präzision bis ins Detail.',
    stageThreeTag: '03 · CLOUD & EXPORT',
    stageThreeTitle: 'Geräteübergreifend weitermachen',
    stageThreeDesc: 'Projekte und Stile in deinem Konto synchronisieren und direkt als fertige MP4 exportieren.',

    // Model Comparison Matrix
    modelsTag: 'VELA MODELLE',
    modelsTitle: 'Die passende Stärke für jede Aufnahme.',
    modelsSubtitle:
      'Schnelle Modelle für spontane Entwürfe, tiefgründige Modelle für komplexe Schnitte mit mehreren Bildern und perfektem Ton.',
    speedLabel: 'Tempo',
    precisionLabel: 'Präzision',

    // Pricing
    pricingTag: 'TARIFE',
    pricingTitle: 'Einfach kostenlos starten.',
    pricingSubtitle:
      'Großzügiger Gratis-Umfang ohne Wasserzeichen. Pro und Studio öffnen präzisere Modelle, längere Clips und 4K 60fps über Stripe.',
    billingMonthly: 'Monatlich',
    billingYearly: 'Jährlich (−22 %)',
    perMonth: '/ Monat',
    billedYearly: 'jährlich abgerechnet',
    currentPlanBadge: 'Aktiver Tarif',
    popularBadge: 'Beliebt',
    chooseFree: 'Kostenlos starten',
    choosePro: 'Mit Stripe upgraden · Pro',
    chooseStudio: 'Mit Stripe upgraden · Studio',
    manageBilling: 'Abo verwalten (Stripe)',
    upgradeActivated: 'Tarif aktiviert — alle zugehörigen Modelle und Export-Stufen stehen sofort bereit.',

    // Account, Legal & Footer
    footerLegal: 'Rechtliches',
    imprint: 'Impressum',
    privacy: 'Datenschutz',
    terms: 'Nutzungsbedingungen',
    withdrawal: 'Widerruf',
    close: 'Schließen',

    // Studio & Console
    consoleTitle: 'Studio Konsole',
    consoleSubtitle: 'Medien anhängen · Anweisung schreiben · Exportieren',
    tabCommand: 'Konsole',
    tabMatch: 'Referenz-Cut',
    quickRecipes: 'Stil-Vorlagen',
    attachMedia: 'Video / Bild / Musik',
    compilePlan: 'Anwenden',
    renderingBtn: 'Export läuft…',
    renderFfmpegBtn: 'Video exportieren',
    previewOriginal: 'Original',
    previewEdited: 'Bearbeitet',
    previewSplit: 'Vergleich',
    settingsTitle: 'Modelle, Konto & Design',
    exportTitle: 'Video als MP4 exportieren',
    projectsTitle: 'Vela / Projekte',
    searchProjects: 'Projekte suchen…',
    newProject: 'Neues Projekt',
    welcomeUser: 'Willkommen zurück',
    lockedUpgradeHint: 'Dieses Modell gehört zum Pro- oder Studio-Tarif.',
    cloudSynced: 'Cloud aktuell',
    cloudSyncing: 'Synchronisiert…',
    cloudSyncNow: 'In Cloud sichern',
  },
  en: {
    // Navigation & Global
    navProduct: 'Product',
    navWorkflows: 'Capabilities',
    navModels: 'Models',
    navPricing: 'Pricing',
    navLogin: 'Sign In',
    navAccount: 'Account',
    navLibrary: 'Projects',
    navOpenStudio: 'Open Studio',
    statusReady: 'Studio & FFmpeg Ready',

    // Hero & Interactive Prism
    heroTitle: 'Edit video with quiet precision.',
    heroSubtitle:
      'Drop footage, multiple images, and music into one calm workspace. Describe your cut — Vela removes dead air, aligns visuals to your spoken words, writes accurate captions, and exports up to 4K.',
    heroPrimaryCta: 'Open Studio',
    heroUploadCta: 'Load Files',
    prismReset: 'Reset prism',
    prismStartWorkflow: 'Open workflow',

    // 6 Spectrum Capabilities
    capCutTitle: 'Clean Rough Cut',
    capCutDesc:
      'Finds silences and awkward gaps down to the millisecond while giving every spoken word natural breathing room.',
    capOverlayTitle: 'Sentence-Matched Visuals',
    capOverlayDesc:
      'Places multiple uploaded graphics or newly generated visuals at the exact spoken moments.',
    capSubTitle: 'Verbatim Subtitles',
    capSubDesc:
      'Turns real spoken speech into crisp, word-highlighted captions across creator and editorial styles.',
    capAudioTitle: 'Voice & Music Balance',
    capAudioDesc:
      'Brings voices forward clearly, layers music softly underneath, and ducks automatically when you talk.',
    capMatchTitle: 'Reference Cut Cloning',
    capMatchDesc:
      'Copy an entire reference video style in one click — or pick rhythm, zooms, color, and captions individually.',
    capRenderTitle: '4K Watermark-Free Export',
    capRenderDesc:
      'Compiles crisp H.264/AAC MP4 masters up to 4K 60fps right in your browser or desktop app.',

    // Banner Showcase
    bannerTag: 'TIMELINE ARCHITECTURE',
    bannerTitle: 'Everything stays editable. Every track under your control.',
    bannerDesc:
      'Every automated cut, overlay, subtitle, and speed change maps onto standard timeline tracks so you can adjust or undo anything freely.',
    stageOneTag: '01 · INPUT',
    stageOneTitle: 'Video, Images & Music',
    stageOneDesc: 'Attach multiple photos, graphics, clips, and music side by side inside the console.',
    stageTwoTag: '02 · MODEL TIERS',
    stageTwoTitle: 'From Instant Drafts to Maximum',
    stageTwoDesc: 'Choose fast lightweight cuts or slower, uncompromising accuracy depending on the project.',
    stageThreeTag: '03 · CLOUD & EXPORT',
    stageThreeTitle: 'Continue on Any Device',
    stageThreeDesc: 'Sync your projects and styles with your account and export watermark-free MP4 masters.',

    // Model Comparison Matrix
    modelsTag: 'VELA MODELS',
    modelsTitle: 'Built for both speed and deep precision.',
    modelsSubtitle:
      'Lightweight models when you need speed, deeper tiers when every word, transition, and multi-image timing has to be exact.',
    speedLabel: 'Speed',
    precisionLabel: 'Precision',

    // Pricing
    pricingTag: 'PLANS',
    pricingTitle: 'Start free. Upgrade when you need more.',
    pricingSubtitle:
      'Generous free tier with zero watermarks. Pro and Studio unlock deeper models, longer videos, and 4K 60fps via Stripe.',
    billingMonthly: 'Monthly',
    billingYearly: 'Yearly (−22%)',
    perMonth: '/ month',
    billedYearly: 'billed annually',
    currentPlanBadge: 'Current Plan',
    popularBadge: 'Popular',
    chooseFree: 'Start free',
    choosePro: 'Upgrade with Stripe · Pro',
    chooseStudio: 'Upgrade with Stripe · Studio',
    manageBilling: 'Manage billing (Stripe)',
    upgradeActivated: 'Plan active — all tier models and export resolutions are ready.',

    // Account, Legal & Footer
    footerLegal: 'Legal',
    imprint: 'Legal Notice',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    withdrawal: 'Withdrawal',
    close: 'Close',

    // Studio & Console
    consoleTitle: 'Studio Console',
    consoleSubtitle: 'Attach media · Describe the edit · Export MP4',
    tabCommand: 'Console',
    tabMatch: 'Reference Cut',
    quickRecipes: 'Presets',
    attachMedia: 'Video / Image / Music',
    compilePlan: 'Apply',
    renderingBtn: 'Exporting…',
    renderFfmpegBtn: 'Export Video',
    previewOriginal: 'Original',
    previewEdited: 'Edited',
    previewSplit: 'Split',
    settingsTitle: 'Models, Account & Appearance',
    exportTitle: 'Export Master MP4',
    projectsTitle: 'Vela / Projects',
    searchProjects: 'Search projects…',
    newProject: 'New Project',
    welcomeUser: 'Welcome back',
    lockedUpgradeHint: 'This model belongs to the Pro or Studio tier.',
    cloudSynced: 'Cloud synced',
    cloudSyncing: 'Syncing…',
    cloudSyncNow: 'Sync to Cloud',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.de;
