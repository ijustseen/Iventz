import type { Dictionary } from './en'
import { googleId } from '../google-analytics'

// Austrian German, informal "du". Event titles, notes and comments stay in their original language.
const topics = {
  AI: 'KI',
  Technology: 'Technologie',
  Tech: 'Tech',
  Startups: 'Start-ups',
  Career: 'Karriere',
  Learning: 'Lernen',
  Music: 'Musik',
  Culture: 'Kultur',
  Sports: 'Sport',
}
// "KI-Events", "Startup-Events", and a community's own topic as written.
const topicEvents = (topic: string) =>
  (/^startups$/i.test(topic)
    ? 'Startup'
    : Object.hasOwn(topics, topic)
      ? topics[topic as keyof typeof topics]
      : topic) + '-Events'

const de: Dictionary = {
  common: {
    signIn: 'Anmelden',
    tryAgain: 'Nochmal versuchen',
    retry: 'Wiederholen',
    back: 'Zurück',
    close: 'Schließen',
    dismiss: 'Ausblenden',
    cancel: 'Abbrechen',
    done: 'Fertig',
    edit: 'Bearbeiten',
    add: 'Hinzufügen',
    all: 'Alle',
    free: 'Gratis',
    checkPrice: 'Preis prüfen',
    sample: 'Beispiel',
    cancelled: 'Abgesagt',
    viennaTime: 'Wiener Zeit',
    saving: 'Wird gespeichert…',
    sending: 'Wird gesendet…',
    copied: 'Kopiert',
    copyLink: 'Link kopieren',
    linkCopied: 'Link in die Zwischenablage kopiert.',
    copyManually: 'Markiere den Link oben und kopiere ihn händisch.',
    addEvent: 'Event hinzufügen',
    exploreEvents: 'Events entdecken',
    backToIventz: 'Zurück zu Iventz',
    backToEvents: 'Zurück zu den Events',
    home: 'Iventz-Startseite',
    myCalendar: 'Mein Kalender',
    myProfile: 'Mein Profil',
    communityGuidelines: 'Community-Richtlinien',
    termsOfUse: 'Nutzungsbedingungen',
    privacyPolicy: 'Datenschutzerklärung',
    cookiePolicy: 'Cookie-Richtlinie',
    registerBy: 'Anmeldung bis',
    applyBy: 'Bewerbung bis',
    deadlineBy: (kind, date) =>
      (kind === 'application' ? 'Bewerbung' : 'Anmeldung') + ' bis ' + date,
    eventsIn: (city) => 'Events in ' + city,
  },
  topics,
  language: {
    label: 'Sprache',
    failed:
      'Die Sprache konnte nicht gespeichert werden. Prüfe die Cookie-Einstellungen deines Browsers.',
  },
  meta: {
    siteTitle: 'Events in Linz und ganz Österreich | Iventz',
    description:
      'Finde Meetups, Workshops und Konferenzen in Linz, Salzburg und ganz Österreich. Termine, Orte und Anmeldefristen auf Iventz.',
    searchTitle: 'Events in Österreich suchen · Iventz',
    moderationTitle: 'Moderation · Iventz',
    errorTitle: 'Etwas ist schiefgelaufen · Iventz',
  },
  layout: {
    skip: 'Zum Inhalt springen',
    about:
      'Iventz ist eine kostenlose Community-Plattform, um öffentliche Events zu finden und zu teilen. Stöbere ohne Konto im Feed, behalte Anmeldefristen im Blick und sammle deine Pläne in einem privaten Kalender.',
    place: 'Linz, Österreich · Wiener Zeit',
    preview: ' · Lokale Vorschau. Beispiel-Events sind erfunden.',
  },
  errors: {
    notFoundTitle: 'Seite nicht gefunden',
    notFoundText: 'Dieser Link ist vielleicht veraltet oder unvollständig.',
    loadTitle: 'Diese Seite konnte nicht geladen werden',
    loadText: 'Bitte versuch es gleich nochmal.',
  },
  authCallback: {
    failedTitle: 'Die Anmeldung wurde nicht abgeschlossen',
    failedText:
      'Melde dich nochmal an. Bei der Anmeldung per E-Mail öffne den neuesten Link im selben Browser, in dem du ihn angefordert hast.',
    working: 'Du wirst angemeldet…',
  },
  nav: {
    main: 'Hauptnavigation',
    feed: 'Feed',
    search: 'Suche',
    calendar: 'Kalender',
    loadingAccount: 'Dein Konto wird geladen',
    yourProfile: 'Dein Profil',
    accountFailed: 'Dein Konto oder die Event-Aktivität konnte nicht geladen werden.',
  },
  toast: {
    addedOverlap: 'Hinzugefügt · Überschneidet sich mit einem anderen Event',
    added: 'Zu deinem Kalender hinzugefügt',
    removedPlan: 'Aus deinen Plänen entfernt',
    saved: 'Event gemerkt',
    unsaved: 'Aus den gemerkten Events entfernt',
    profileUpdated: 'Profil aktualisiert',
  },
  feed: {
    heading: 'Kommende Events in Linz und ganz Österreich',
    forYou: 'Für dich',
    discover: 'Entdecken',
    latest: 'Neueste',
    eventsIn: 'Events in',
    results: 'Suchergebnisse',
    community: 'Events aus der Community',
    none: 'Noch keine Events',
    notFound: 'Keine Events gefunden',
    shareFirst: 'Teile ein Meetup, einen Workshop oder eine Konferenz mit der Community.',
    addFirst: 'Erstes Event hinzufügen',
    clearFilters: 'Filter zurücksetzen',
    more: 'Mehr Events anzeigen',
    unavailable: 'Event nicht verfügbar',
    calendarGuest: 'Melde dich an, um deine Pläne und Fristen zu sehen.',
  },
  search: {
    heading: 'Events suchen',
    find: 'Event finden',
    placeholder: 'Probier „KI in Linz“ oder einen Ort',
    relatedLabel: 'Verwandte Event-Listen',
    related: 'Verwandt',
    closingSoon: 'Frist endet bald',
    filters: 'Filter',
    eventFrom: 'Event ab',
    eventThrough: 'Event bis',
    deadlineFrom: 'Frist ab',
    deadlineThrough: 'Frist bis',
    location: 'Ort',
    type: 'Event-Art',
    source: 'Quelle',
    sourceDemo: 'Beispiel-Events',
    sourceCommunity: 'Community',
    freeOnly: 'Nur gratis',
  },
  listing: {
    heading: (topic, city) => (topic ? topicEvents(topic) : 'Events') + (city ? ' in ' + city : ''),
    title: (heading, national) =>
      'Kommende ' + heading + (national ? ' in Österreich' : '') + ' · Iventz',
    description: (heading, city, names) =>
      'Finde ' +
      heading +
      (city ? '' : ' in Linz und ganz Österreich') +
      ', darunter ' +
      names.join(' und ') +
      '. Mit Terminen, Orten und Anmeldefristen.',
    intro: (count, topic, city) =>
      count +
      (count === 1 ? ' kommendes ' : ' kommende ') +
      (topic
        ? topicEvents(topic).replace(/s$/, count === 1 ? '' : 's')
        : count === 1
          ? 'Event'
          : 'Events') +
      (city ? ' in ' + city : ', geteilt von der Community') +
      '. Termine, Orte und Anmeldefristen stammen aus den Ankündigungen der Veranstalter:innen.',
  },
  time: {
    justNow: 'gerade eben',
    minutes: (n) => 'vor ' + n + ' Min.',
    hours: (n) => 'vor ' + n + ' Std.',
    yesterday: 'gestern',
  },
  post: {
    like: (title) => 'Gefällt mir: ' + title,
    save: (title) => 'Merken: ' + title,
    goingTo: (title) => 'Ich bin dabei: ' + title,
    going: 'Dabei',
    commentsOn: (title) => 'Kommentare zu ' + title,
    dates: (n) => n + ' Termine',
    adapted: 'Bearbeitet von Iventz',
    source: 'Quelle',
    comments: 'Kommentare',
    author: 'Autor:in',
    reportComment: (author) => 'Kommentar von ' + author + ' melden',
    deleteComment: 'Meinen Kommentar löschen',
    hideComments: 'Kommentare ausblenden',
    viewAll: (n) => 'Alle Kommentare anzeigen (' + n + ')',
    reply: 'Antworten',
    writeComment: 'Kommentar schreiben',
    writePlaceholder: 'Kommentar schreiben…',
    postComment: 'Kommentar senden',
    signInToComment: 'Zum Kommentieren anmelden',
    viewProfile: (name) => 'Profil von ' + name + ' ansehen',
    imported: (ago) => 'Importiert ' + ago,
    shared: (ago) => 'Geteilt ' + ago,
    tags: 'Event-Tags',
    open: (title) => title + ' öffnen',
    reportEvent: (title) => 'Event ' + title + ' melden',
    chooseSession: 'Termin wählen',
    organizer: 'Veranstalter:in',
    fictional: 'Erfundenes Event zum Testen. Eine Anmeldung ist nicht möglich.',
    goingHint:
      '„Dabei“ trägt das Event in deinen Kalender ein. Die Anmeldung läuft über die Veranstalter:innen.',
    addToCalendar: 'Zum Kalender hinzufügen (.ics)',
    original: 'Original-Event',
    sources: 'Event-Quellen',
    deadline: 'Frist',
  },
  share: {
    title: 'Beitrag teilen',
    label: (title) => 'Beitrag teilen: ' + title,
    share: 'Teilen',
    email: 'E-Mail',
    another: 'Über eine andere App teilen',
    more: 'Mehr',
    postLink: 'Link zum Beitrag',
    failed: 'Das Teilen-Menü ließ sich nicht öffnen. Kopiere stattdessen den Link.',
    local: 'Lokale Vorschau. Dieser Link funktioniert nur auf diesem Gerät.',
    anyone: 'Alle mit dem Link können diesen Beitrag ohne Anmeldung sehen.',
  },
  calendar: {
    saved: 'Gemerkt',
    going: 'Dabei',
    overlap: 'Überschneidet sich mit einem anderen Event',
    due: 'Frist',
    myPlans: 'Meine Pläne',
    comingUp: 'Demnächst',
    viewAll: 'Alle anzeigen',
    firstPlan: 'Wähle „Dabei“, um deinen ersten Plan hinzuzufügen.',
    signInToPlan: 'Anmelden und deine Woche planen',
    month: 'Monat',
    list: 'Liste',
    plans: 'Pläne',
    deadlines: 'Fristen',
    previous: 'Voriger Monat',
    next: 'Nächster Monat',
    today: 'Heute',
    thisMonth: 'Dieser Monat',
    fullMonth: 'Ganzer Monat',
    empty: 'Keine Pläne für diese Tage',
    find: 'Event finden',
    hint: 'Wiener Zeit · „Dabei“ reserviert die Zeit in deinem Kalender. Melde dich extra bei den Veranstalter:innen an.',
  },
  exportCalendar: {
    title: 'Kalender exportieren',
    button: 'Exportieren',
    subscribe: 'Abonnieren',
    demo: 'Für einen Abo-Link brauchst du ein Iventz-Konto. In dieser Demo bleiben deine Pläne in diesem Browser, du kannst sie aber als Datei herunterladen.',
    unknown:
      'Dein Kalender-Link konnte nicht geladen werden. Prüfe deine Verbindung, schließe dieses Fenster und öffne es nochmal.',
    loading: 'Dein Kalender-Link wird geladen…',
    explain:
      'Deine Kalender-App folgt diesem privaten Link und übernimmt neue Pläne, gemerkte Events und Fristen innerhalb weniger Stunden. Alle mit dem Link können sie sehen, behalte ihn also für dich.',
    link: 'Abo-Link für den Kalender',
    reset: 'Link zurücksetzen',
    off: 'Ausschalten',
    offer:
      'Erstelle einen privaten Link, um deine „Dabei“-Pläne, gemerkten Events und Fristen in Google, Apple oder Outlook Kalender zu sehen. Er bleibt von selbst aktuell.',
    create: 'Abo-Link erstellen',
    failed:
      'Dein Kalender-Link konnte nicht aktualisiert werden. Prüfe deine Verbindung und versuch es nochmal.',
    resetHint:
      '„Link zurücksetzen“ ersetzt die Adresse. Kalender mit der alten Adresse werden nicht mehr aktualisiert.',
    download: 'Herunterladen',
    once: 'Eine einmalige .ics-Datei mit allem aus „Mein Kalender“. Nach dem Import wird sie nicht mehr aktualisiert.',
    file: '.ics-Datei herunterladen',
  },
  login: {
    title: 'Bei Iventz anmelden',
    sentTitle: 'Schau in dein Postfach',
    storage: 'Bitte erlaube den Browser-Speicher, prüfe deine Verbindung und versuch es nochmal.',
    agree: 'Mit der Anmeldung stimmst du unseren ',
    and: ' und ',
    data: ' zu. Wie wir Daten verwenden, steht in unserer ',
    end: '.',
    sentBefore: 'Öffne den Anmelde-Link, den wir an ',
    sentAfter: ' geschickt haben, in diesem Browser. Der Link gilt 15 Minuten.',
    another: 'Andere E-Mail-Adresse verwenden',
    google: 'Weiter mit Google',
    googleData:
      'Iventz speichert über Supabase deine Google-Konto-ID, deine E-Mail-Adresse und dein Basisprofil für die Anmeldung. Deinen öffentlichen Namen wählst du separat.',
    email: 'E-Mail-Adresse',
    emailPlaceholder: 'du@beispiel.at',
    send: 'Anmelde-Link per E-Mail schicken',
    teamOnly:
      'Während der Entwicklung ist die Anmeldung per E-Mail nur für das Iventz-Team möglich.',
    demo: 'Lokale Vorschau · Dieses Demo-Konto speichert Änderungen nur in diesem Browser. Nichts wird veröffentlicht.',
    tryDemo: 'Demo-Konto ausprobieren',
    browse: 'Weiter stöbern',
    rateLimit: 'Zu viele Versuche. Bitte warte, bevor du einen neuen Link anforderst.',
    notAuthorized:
      'Die Anmeldung per E-Mail ist derzeit auf das Iventz-Entwicklungsteam beschränkt.',
    invalidEmail: 'Bitte prüfe deine E-Mail-Adresse und versuch es nochmal.',
    failed: 'Die Anmeldung ist fehlgeschlagen. Bitte versuch es später nochmal.',
  },
  profileEdit: {
    title: 'Profil bearbeiten',
    adjustPhoto: 'Profilfoto anpassen',
    adjustCover: 'Titelbild anpassen',
    name: 'Öffentlicher Name',
    city: 'Stadt (optional)',
    cityPlaceholder: 'z. B. Linz',
    bio: 'Über dich (optional)',
    bioPlaceholder: 'Welche Events teilst du?',
    publicHint:
      'Dein Name, deine Stadt und dein Text sind öffentlich. Änderungen an Name und Foto gelten auch für frühere Beiträge und Kommentare.',
    interests: 'Meine Interessen',
    interestsHint: 'Nur du siehst sie. Entferne alle, um Empfehlungen auszuschalten.',
    save: 'Änderungen speichern',
  },
  photo: {
    choose: 'Foto auswählen',
    changeCover: 'Titelbild ändern',
    addCover: 'Titelbild hinzufügen',
    changeAvatar: 'Avatar ändern',
    addAvatar: 'Avatar hinzufügen',
    changePhoto: 'Foto ändern',
    addPhoto: 'Profilfoto hinzufügen',
    remove: 'Foto entfernen',
    resetCover: 'Titelbild zurücksetzen',
    hint: 'Fotos sind nach dem Speichern öffentlich. Wähle ein JPG, PNG oder WebP bis 10 MB.',
    wrongFile: 'Wähle eine JPG-, PNG- oder WebP-Datei bis 10 MB.',
    tooLarge: 'Wähle ein Foto mit weniger als 32 Megapixeln.',
    unreadable: 'Dieses Foto konnte nicht gelesen werden. Wähle eine andere Datei.',
    resizeFailed: 'Dieses Bild konnte nicht verkleinert werden. Bitte wähle ein anderes Foto.',
    crop: 'Vorschau des Ausschnitts. Zum Verschieben ziehen oder die Pfeiltasten verwenden.',
    drag: 'Zum Verschieben ziehen oder die Pfeiltasten verwenden.',
    center: ' Halte das Motiv für kleinere Bildschirme nahe der Mitte.',
    zoom: 'Zoom',
    reset: 'Zurücksetzen',
    reading: 'Foto wird gelesen…',
    use: 'Foto verwenden',
  },
  profile: {
    copyLink: 'Link zum öffentlichen Profil kopieren',
    linkCopied: 'Profil-Link kopiert',
    copied: 'Link kopiert',
    edit: 'Profil bearbeiten',
    publicLink: 'Link zum öffentlichen Profil',
    posts: (n) => (n === 1 ? 'Beitrag' : 'Beiträge'),
    likes: (n) => (n === 1 ? 'Like erhalten' : 'Likes erhalten'),
    interests: 'Meine Interessen',
    pickTopics: 'Wähle Themen, um deinen Feed zu personalisieren.',
    onlyYou: 'Nur du',
    going: 'Dabei',
    goingEmpty: 'Events, bei denen du dabei bist, erscheinen hier.',
    account: 'Konto',
    demoAccount: 'Demo-Konto',
    viewPublic: 'Öffentliches Profil ansehen',
    signOut: 'Abmelden',
    morePosts: 'Mehr Beiträge anzeigen',
    unavailable: 'Profil nicht verfügbar',
    report: 'Profil melden',
    postsHeading: 'Beiträge',
    tabPosts: 'Beiträge',
    tabSaved: 'Gemerkt',
    tabLiked: 'Gelikt',
    tabSubmissions: 'Einreichungen',
    guest: 'Melde dich an, um deine Beiträge und gemerkten Events zu sehen.',
    activity: 'Meine Aktivität',
    privateList: 'Nur du siehst diese Liste',
    firstEvent: 'Teile dein erstes Event',
    noSubmissions: 'Noch keine Einreichungen',
    startWithLink: 'Ein Event gefunden, das sich zu teilen lohnt? Starte mit einem Link.',
    noSaved: 'Noch keine gemerkten Events',
    noLikes: 'Noch keine Likes',
    savedHint: 'Merke dir Events, um sie hier wiederzufinden.',
    likesHint: 'Events, die dir gefallen, erscheinen hier.',
  },
  privacyPanel: {
    title: 'Daten & Datenschutz',
    requested: 'Download angefordert. Halte diese Datei privat.',
    failed:
      'Deine Daten konnten nicht exportiert werden. Prüfe deine Verbindung oder melde dich nochmal an.',
    preparing: 'Wird vorbereitet…',
    download: 'Meine Daten herunterladen',
    hint: 'Private JSON-Datei mit deinem Profil, deinen Reaktionen, Kommentaren und Einreichungen.',
    rights: 'Deine Datenschutzrechte',
    deletion: 'Kontolöschung beantragen',
  },
  badges: {
    first: { name: 'Erster Fund', rule: 'Teile dein erstes Event.' },
    cities: { name: 'Stadt-Scout', rule: 'Teile Events in 2 verschiedenen Städten.' },
    topics: { name: 'Allrounder', rule: 'Teile Events aus 3 Themen.' },
    curator: { name: 'Kurator:in', rule: 'Teile 5 Events.' },
    favorite: { name: 'Publikumsliebling', rule: 'Erhalte 10 Likes für deine Beiträge.' },
    all: 'Alle Abzeichen',
    mine: 'Meine Abzeichen',
    community: 'Community-Abzeichen',
    hint: 'Abzeichen aktualisieren sich mit öffentlichen Beiträgen und Likes. Jedes Event zählt einmal, auch mit mehreren Terminen.',
    earned: 'Erhalten',
  },
  report: {
    report: 'Melden',
    comment: 'Kommentar melden',
    event: 'Event melden',
    sent: 'Meldung gesendet',
    thanksBefore: 'Danke. Ein:e Moderator:in prüft die Meldung nach unseren ',
    thanksAfter: '.',
    question: 'Was stimmt nicht?',
    details: 'Details (optional)',
    detailsPlaceholder: 'Schreib nur, was für die Prüfung nötig ist.',
    hintBefore:
      'Moderator:innen sehen deinen öffentlichen Namen bei der Meldung. Für einen rechtlichen Hinweis oder einen Urheberrechtsanspruch nutze das ',
    contactForm: 'Kontaktformular',
    hintAfter: '.',
    send: 'Meldung senden',
    reasons: {
      spam: 'Spam oder Werbung',
      incorrect: 'Falsche oder irreführende Angaben',
      offensive: 'Belästigung oder Hass',
      illegal: 'Möglicherweise rechtswidriger Inhalt',
      privacy: 'Private Informationen',
      other: 'Etwas anderes',
    },
    rateLimit:
      'Du hast in der letzten Stunde viele Meldungen gesendet. Bitte versuch es später nochmal.',
    gone: 'Dieser Inhalt ist nicht mehr verfügbar.',
    failed:
      'Die Meldung konnte nicht gesendet werden. Prüfe deine Verbindung und versuch es nochmal.',
  },
  moderation: {
    title: 'Moderation',
    queue: 'Moderations-Warteschlange',
    checking: 'Dein Zugriff wird geprüft…',
    guest:
      'Melde dich auf der Startseite mit einem Admin-Konto an und öffne diese Seite dann nochmal.',
    goHome: 'Zu Iventz',
    notAdmin: 'Dein Konto hat keine Admin-Rolle.',
    loadFailed: 'Die Moderations-Warteschlange konnte nicht geladen werden.',
    open: 'Offene Meldungen',
    resolved: 'Erledigt',
    log: 'Protokoll',
    preview: 'Lokale Vorschau. Beispiel-Meldungen, nichts wird gespeichert.',
    sections: 'Bereiche der Moderation',
    noOpen: 'Keine offenen Meldungen',
    noResolved: 'Noch keine erledigten Meldungen',
    openHint: 'Neue Meldungen von Mitgliedern erscheinen hier, die ältesten zuerst.',
    resolvedHint: 'Ausgeblendete, wiederhergestellte und abgelehnte Meldungen erscheinen hier.',
    reportOn: (title) => 'Meldung zu ' + title,
    comment: 'Kommentar',
    post: 'Beitrag',
    reportedBy: (name, at) => 'Gemeldet von ' + name + ' · ' + at,
    commentBy: (author, at, title) =>
      'Kommentar von ' + author + ' · ' + at + ' · zu „' + title + '“',
    postHidden: ' (Beitrag ausgeblendet)',
    sharedBy: (author) => 'Beitrag geteilt von ' + author,
    view: 'Auf Iventz ansehen',
    originalSource: 'Originalquelle',
    hidden: 'Für die Öffentlichkeit ausgeblendet',
    visible: 'Öffentlich sichtbar',
    hiddenWithPost: 'Nicht öffentlich, solange der Beitrag ausgeblendet ist',
    resolvedBy: (status, name, at) =>
      status + ' von ' + (name ?? 'einem früheren Moderationsmitglied') + ' · ' + at,
    note: 'Notiz für das Protokoll (optional)',
    notePlaceholder: 'Warum diese Entscheidung?',
    actions: {
      hidePost: 'Beitrag ausblenden',
      hideComment: 'Kommentar ausblenden',
      restorePost: 'Beitrag wiederherstellen',
      restoreComment: 'Kommentar wiederherstellen',
      dismiss: 'Meldung ablehnen',
    },
    statuses: {
      open: 'Offen',
      actioned: 'Ausgeblendet',
      dismissed: 'Abgelehnt',
      restored: 'Wiederhergestellt',
    },
    noDecisions: 'Noch keine Entscheidungen',
    decisionsHint: 'Jedes Ausblenden, Wiederherstellen und Ablehnen wird hier festgehalten.',
    entry: (action, target, title) => {
      const name = title ? '„' + title + '“' : 'einem gelöschten Event'
      const subject =
        target === 'post'
          ? action === 'dismiss'
            ? 'zum Beitrag ' + name
            : 'den Beitrag ' + name
          : action === 'dismiss'
            ? 'zu einem Kommentar zu ' + name
            : 'einen Kommentar zu ' + name
      return {
        hide: 'hat ' + subject + ' ausgeblendet',
        restore: 'hat ' + subject + ' wiederhergestellt',
        dismiss: 'hat eine Meldung ' + subject + ' abgelehnt',
      }[action]
    },
    conflict: 'Diese Meldung wurde schon bearbeitet. Die Liste wurde aktualisiert.',
    gone: 'Diese Meldung gibt es nicht mehr.',
    saveFailed:
      'Die Entscheidung konnte nicht gespeichert werden. Prüfe deine Verbindung und versuch es nochmal.',
  },
  cookies: {
    settings: 'Cookie-Einstellungen',
    title: 'Deine Cookie-Auswahl',
    noticeStart:
      'Wir nutzen notwendigen Speicher für die Anmeldung, deine Cookie-Auswahl und eine von dir gewählte Sprache. Mit deiner Erlaubnis merken wir uns außerdem 180 Tage lang die Reihenfolge deines Feeds',
    noticeStats: googleId
      ? ' und zählen Besuche auf öffentlichen Seiten mit Cookies von Google Analytics. Keine Werbung.'
      : ' und zählen Besuche anonym, ohne Cookies. Keine Werbung.',
    noticeNoStats: '. Keine Werbung, keine Analyse.',
    change: 'Ändern kannst du das jederzeit in den ',
    essentialOnly: 'Nur notwendige',
    allowAll: 'Alle erlauben',
    allowPreferences: 'Präferenzen erlauben',
    applies: 'Deine Auswahl gilt 180 Tage lang für diesen Browser. Du kannst sie jederzeit ändern.',
    read: 'Unsere Cookie-Richtlinie lesen',
    essential: 'Notwendiger Speicher',
    alwaysOn: 'Immer aktiv',
    essentialHint:
      'Hält dich angemeldet, wenn du das möchtest, und speichert deine Datenschutz-Auswahl und die von dir gewählte Sprache.',
    feed: 'Feed-Reihenfolge merken',
    feedHint:
      'Öffnet beim nächsten Besuch wieder „Neueste“ oder deinen Standard-Feed. Wenn du das ausschaltest, wird das Präferenz-Cookie gelöscht.',
    statistics: googleId ? 'Google Analytics' : 'Anonyme Statistik',
    statisticsHint: googleId
      ? 'Google erhält die Kategorie der öffentlichen Seite, die verweisende Website und Gerätedaten. Analyse-Cookies unterscheiden Besuche bis zu 180 Tage lang. Keine Werbung. Beim Ausschalten endet die Messung und die Cookies werden gelöscht.'
      : 'Zählt Seitenaufrufe und Ladezeiten mit Vercel Web Analytics und Speed Insights. Keine Cookies, kein Werbeprofil. Solange das aus ist, wird nichts geladen.',
    save: 'Auswahl speichern',
    savedAll: googleId
      ? 'Feed-Präferenzen und Google Analytics aktiviert.'
      : 'Feed-Präferenzen und anonyme Statistik aktiviert.',
    savedFeed: 'Feed-Präferenzen aktiviert.',
    savedStatistics: googleId ? 'Google Analytics aktiviert.' : 'Anonyme Statistik aktiviert.',
    savedEssential: 'Nur notwendiger Speicher ist aktiv.',
    failed:
      'Deine Auswahl konnte nicht gespeichert werden. Prüfe die Cookie-Einstellungen deines Browsers.',
  },
  policy: {
    menu: 'Hilfe & Rechtliches',
    titles: {
      terms: 'Nutzungsbedingungen',
      privacy: 'Datenschutzerklärung',
      cookies: 'Cookie-Richtlinie',
      guidelines: 'Community-Richtlinien',
      accessibility: 'Barrierefreiheit',
      imprint: 'Impressum',
      contact: 'Kontakt & Meldungen',
    },
    support: 'Iventz-Support',
    updated: (date) => 'Stand: ' + date,
    loadingForm: 'Das E-Mail-Formular wird geladen…',
    onThisPage: 'Auf dieser Seite',
    questions: 'Fragen oder Anliegen? Kontaktiere Iventz',
    englishOnly:
      'Dieser Text ist derzeit nur auf Englisch verfügbar. Maßgeblich ist die englische Fassung. Bei Fragen schreib uns gern auf Deutsch.',
  },
  contact: {
    topics: {
      help: 'Allgemeine Frage',
      correction: 'Event korrigieren',
      report: 'Inhalt melden',
      illegal: 'Hinweis auf rechtswidrige Inhalte',
      copyright: 'Urheberrecht oder andere Rechte',
      appeal: 'Entscheidung anfechten',
      privacy: 'Datenschutz oder Betroffenenrechte',
      deletion: 'Mein Konto löschen',
      accessibility: 'Feedback zur Barrierefreiheit',
      security: 'Sicherheitsproblem',
    },
    deletionMessage:
      'Bitte schließt mein Iventz-Konto und löscht meine personenbezogenen Daten. Bitte bestätigt mir, wenn das erledigt ist.',
    lineName: 'Name oder Organisation: ',
    lineReply: 'Antwortadresse: ',
    linePage: 'Seite: ',
    goodFaith:
      'Ich bin in gutem Glauben davon überzeugt, dass dieser Hinweis richtig und vollständig ist.',
    question: 'Wobei brauchst du Hilfe?',
    accountHint:
      'Schick die E-Mail bei einer Anfrage zu deinem Konto von der Adresse, die du für Iventz verwendest. Eventuell müssen wir deine Identität prüfen.',
    deletionHint:
      'Beim Schließen deines Kontos werden dein Profil, deine Kommentare, Reaktionen und Einreichungen entfernt. Geteilte Fakten zu Events können ohne deinen Namen bestehen bleiben. Nenne persönliche Notizen oder andere Angaben, die entfernt werden sollen.',
    securityHint:
      'Beschreibe die betroffene Funktion und was du beobachtet hast. Schick keine Zugangsdaten, privaten Datensätze oder Exploit-Code mit.',
    noticeHint:
      'Benenne den Inhalt, erkläre, warum du ihn für rechtswidrig hältst, und gib das betroffene Land oder die betroffenen Rechte an. Bei Urheberrecht nenne das Originalwerk und deine Berechtigung.',
    childBefore:
      'Bei Verdacht auf sexuellen Missbrauch oder sexuelle Ausbeutung von Kindern schreib eine ',
    directEmail: 'direkte E-Mail',
    childAfter:
      ' ohne Namen oder Kontaktdaten im Hinweis. Gib nur die Fundstelle an. Hänge niemals Bilder an und verbreite sie nicht weiter.',
    name: 'Vollständiger Name oder Organisation',
    reply: 'E-Mail-Adresse für die Antwort',
    url: 'Genaue URL der Seite',
    what: 'Was ist passiert und was soll sich ändern?',
    message: 'Nachricht',
    required: 'Bitte gib eine Nachricht ein.',
    appealPlaceholder: 'Nenne die Entscheidung und warum sie überprüft werden soll.',
    placeholder: 'Schreib nur, was wir brauchen, um dir zu helfen.',
    draftHint:
      'Dieses Formular erstellt einen Entwurf auf deinem Gerät. Gesendet wird erst, wenn du ihn in deiner E-Mail-App abschickst. ',
    review: 'E-Mail prüfen',
    readyBefore: 'Bereit zur Prüfung. Schick die Nachricht aus deiner E-Mail-App an ',
    readyAfter:
      '. Ist der Entwurf lang oder öffnet sich die App nicht, kopiere stattdessen den Text.',
    preview: 'E-Mail-Vorschau',
    openApp: 'E-Mail-App öffnen',
    copy: 'Text kopieren',
    copied: 'Nachricht kopiert.',
    copyManually: 'Markiere den Text oben, um ihn händisch zu kopieren.',
  },
  account: {
    storage:
      'Der Browser-Speicher ist nicht verfügbar. Änderungen bleiben eventuell nicht erhalten.',
    saveFailed:
      'Diese Änderung konnte nicht gespeichert werden. Prüfe deine Verbindung und versuch es nochmal.',
    demoStorage: 'Erlaube den Browser-Speicher, um das Demo-Konto zu verwenden.',
    signInAgain: 'Melde dich nochmal an, um ein Event zu teilen.',
    tooMany: 'Zu viele Prüfungen. Bitte versuch es in zehn Minuten nochmal.',
    badRequest: 'Prüfe den Link und die Event-Details und versuch es nochmal.',
    notConfigured: 'Der Link-Import ist noch nicht eingerichtet.',
    checkFailed: 'Dieser Link konnte nicht geprüft werden. Bitte versuch es nochmal.',
  },
  add: {
    title: 'Event per Link hinzufügen',
    checkDetails: 'Event-Details prüfen',
    statuses: {
      ready: 'Bereit zum Teilen',
      processing: 'Link wird geprüft',
      pending: 'In Prüfung',
      linked: 'Schon geteilt',
      published: 'Veröffentlicht',
      declined: 'Abgelehnt',
    },
    addDetails: 'Details ergänzen',
    reasons: {
      unverified_source:
        'Du kannst jetzt den Text der Ankündigung oder einen Screenshot hinzufügen.',
      needs_input:
        'Wir konnten die Event-Details aus diesem Link nicht lesen. Füge die Ankündigung ein oder lade einen Screenshot hoch.',
      incomplete: 'Einige Angaben fehlen. Prüfe Uhrzeit, Ort und Stadt.',
      date_issue:
        'Prüfe Datum und Uhrzeit. Das Event muss in der Zukunft beginnen und nach dem Beginn enden.',
      deadline_issue: 'Prüfe die Frist. Sie muss vor dem Event liegen und eine Uhrzeit enthalten.',
      outside_window:
        'Wir haben dieses Event in den nächsten 28 Tagen von Linz-Termine nicht gefunden. Es ist zur Prüfung gespeichert.',
      multiple_events:
        'Wir haben mehrere Events gefunden. Gib die Ankündigung für genau ein Event an.',
      possible_match:
        'Wir haben eine mögliche Übereinstimmung gefunden. Vor der Veröffentlichung werden Datum und Ort geprüft.',
      alternate_source:
        'Die Stadt führt diesen Link als zusätzliche Quelle. Die Übereinstimmung wird noch bestätigt.',
      check_facts:
        'Der Zeitplan oder die Event-Details müssen genauer geprüft werden. Wir haben den Link zur Prüfung gespeichert.',
      model_failed:
        'Die Beschreibung muss geprüft werden. Wir haben die Angaben behalten, die wir bestätigen konnten.',
      source_unavailable:
        'Die Prüfung wurde unterbrochen. Dein Link ist gespeichert. Versuch es in einer Minute nochmal.',
      expired: 'Diese Vorschau ist veraltet. Prüfe den Link nochmal, um sie zu aktualisieren.',
    },
    allDates: (n) => 'Alle ' + n + ' Termine · Wiener Zeit',
    organizedBy: (name) => 'Veranstaltet von ' + name,
    fromText: 'Aus deinem Text',
    fromDetails: 'Von dir angegebene Details',
    fromWeb: 'Von der Website gelesen',
    localAnalysis: 'Lokale Analyse',
    sharing: 'Event wird geteilt…',
    preparing: 'Deine Vorschau wird vorbereitet…',
    checking: 'Quelle wird geprüft und nach Übereinstimmungen gesucht…',
    inFeed: 'Dein Event ist im Feed.',
    hasDiscussion: 'Zu diesem Event gibt es schon eine Diskussion.',
    viewEvent: 'Event ansehen',
    editDetails: 'Details bearbeiten',
    checkBefore: 'Vergleiche Datum und Ort vor dem Teilen mit dem Original. Du teilst als ',
    checkAfter: '. Dein Name und deine Notiz sind öffentlich.',
    permission: 'Prüfe die Quelle und teile nur, was du veröffentlichen darfst. ',
    shareEvent: 'Event teilen',
    demoSaved: 'Nur in diesem Browser gespeichert. Die Demo veröffentlicht keine Events.',
    running: 'Die Prüfung läuft. Aktualisiere, um das Ergebnis zu sehen.',
    declined: 'Diese Einreichung wurde nicht veröffentlicht.',
    savedForReview: 'Zur Prüfung gespeichert. Neuigkeiten findest du unter „Meine Einreichungen“.',
    severalEvents: 'Auf dieser Seite stehen mehrere Events. Wähle eines aus, um es zu prüfen.',
    lookForEvents: 'Auf dieser Seite nach Events suchen',
    openOriginal: (host) => 'Original auf ' + host + ' öffnen',
    preview: 'Event-Vorschau',
    manual: 'Details händisch eingeben',
    refresh: 'Status aktualisieren',
    backToSubmissions: 'Zurück zu den Einreichungen',
    differentSources: 'Verwende für jede Quelle eine andere öffentliche Event-Seite.',
    intro:
      'Füge eine öffentliche Event-Seite oder einen Social-Media-Beitrag ein. Wir prüfen auf Duplikate. Öffentliche Webseiten können von Z.ai oder OpenAI zusammengefasst werden.',
    introDemo:
      'Füge eine öffentliche Ankündigung ein, um nach vorhandenen Events zu suchen. Diese Vorschau speichert Einreichungen nur in deinem Browser.',
    link: 'Event-Link',
    linkN: (n) => 'Event-Link ' + n,
    invalidLink:
      'Verwende einen öffentlichen HTTPS-Link ohne private Einladungen oder Anmeldedaten.',
    cityPaused:
      'Importe aus dem Stadtkalender sind pausiert. Probier einen Link der Veranstalter:innen.',
    alreadyShared: 'Schon geteilt',
    viewDiscussion: 'Diskussion ansehen',
    viewSubmission: 'Einreichung ansehen',
    otherSources: 'Weitere Quellen hinzufügen (optional)',
    otherSourcesHint:
      'Füge bis zu zwei öffentliche Seiten zum selben Event hinzu. Wir vergleichen Termine, Stadt und Titel.',
    socialHint: (source) =>
      'Wir behalten den ' +
      source +
      '-Link als Quelle. Füge die öffentliche Ankündigung hier ein, damit wir sie lesen können.',
    socialMedia: 'Social-Media',
    why: 'Warum teilst du dieses Event? (optional)',
    whyPlaceholder: 'Wer kommt mit?',
    noteHint: 'Deine Notiz ist öffentlich, wenn das Event veröffentlicht wird.',
    checkLink: 'Link prüfen',
    saveDemo: 'Demo-Einreichung speichern',
    mySubmissions: 'Meine Einreichungen',
  },
  importInput: {
    calendarFile:
      'Wähle eine Kalenderdatei mit einem einzelnen Event oder füge den Text der Ankündigung ein.',
    imageFile: 'Wähle ein PNG-, JPEG- oder WebP-Bild bis 6 MB.',
    reading: 'Screenshot wird gelesen…',
    readingProgress: (percent) => 'Screenshot wird gelesen · ' + percent + ' %',
    unreadable:
      'Das Bild konnte nicht gelesen werden. Füge stattdessen den Text der Ankündigung ein.',
    tooLong: 'Nur die ersten 8.000 Zeichen haben Platz. Prüfe die Details, bevor du weitermachst.',
    failed:
      'Das Bild konnte nicht gelesen werden. Probier einen kleineren Ausschnitt oder füge den Text der Ankündigung ein.',
    text: 'Text der Ankündigung',
    textPlaceholder: 'KI-Meetup\n15. Jänner 2027, 18:00\nOrt: JKU, Linz',
    read: 'Screenshot oder .ics-Datei lesen',
    deviceHint:
      'Screenshots und Kalenderdateien bleiben auf deinem Gerät. Prüfe den englischen oder deutschen Text und entferne private Angaben vor dem Senden.',
    allowAI: 'Z.ai oder OpenAI beim Lesen dieses Textes verwenden (optional)',
    aiHint: 'Lass das aus, damit eingefügter Text nicht an externe KI-Dienste geht. ',
    how: 'Wie Iventz Ankündigungen verarbeitet',
    formHint:
      'Vergleiche mit der öffentlichen Ankündigung. Gib Zeiten in Wiener Zeit an, auch für Events außerhalb Österreichs.',
    title: 'Titel des Events',
    starts: 'Beginn',
    ends: 'Ende (optional)',
    venue: 'Veranstaltungsort',
    city: 'Stadt',
    organizer: 'Veranstalter:in (optional)',
    price: 'Preis in Euro (optional)',
    pricePlaceholder: '0 für freien Eintritt',
    deadline: 'Frist (optional)',
    deadlineType: 'Art der Frist',
    registration: 'Anmeldung',
    application: 'Bewerbung',
    closes: 'Endet am',
    whatCloses: 'Was endet? (optional)',
    whatClosesPlaceholder: 'z. B. Partner-Pass',
    goBack: 'Zurück',
  },
}

export default de
