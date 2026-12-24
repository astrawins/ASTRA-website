// shared/consulting-packs.js — data-driven definitions for the specialty consulting packs (pure, no DOM, no I/O).
// Every pack gets the same shape so the studio UI (dashboard/consulting) renders all of them generically.
// Nothing here is a diagnosis: scores are «ενδεικτικά» and red flags are «Παραπομπή / προσοχή» hints only.
//
// Pack shape:
//   { id, label, icon, intro, areas:[{id,label,hint}],
//     caseFields:[{key,label,type,options?,min?,max?,unit?,hint?,compute?}],
//     screening:[{key,question,type,options?,weight?,group?,flag?}],
//     screeningTitle, screeningNote, screeningBands:[{upTo,label,tone}], screeningGroups:[{id,label,bands}],
//     sessionLog:[{key,label,type,...}], goalTemplates:[…], outcomeMetrics:[{key,label,unit,better,min,max}],
//     redFlags:[string | {area,text}], planProgress?:{done,total} }
// Field types: text | select | number | scale | date | textarea | checklist | links | computed

const FREQ = [
  { value: 0, label: 'Καθόλου' }, { value: 1, label: 'Μερικές ημέρες' },
  { value: 2, label: 'Πάνω από τις μισές ημέρες' }, { value: 3, label: 'Σχεδόν κάθε μέρα' },
];
const scale = (key, label, extra = {}) => ({ key, label, type: 'scale', min: 0, max: 10, ...extra });
const yes = (key, question, extra = {}) => ({ key, question, type: 'yesno', weight: 1, ...extra });
const flag = (key, question) => ({ key, question, type: 'yesno', weight: 0, flag: true });
const oswestry = (key, question, options) => ({ key, question, type: 'choice', weight: 1, options: options.map((label, value) => ({ value, label })) });

/* ------------------------------------------------------------------ physiotherapy */
const physiotherapy = {
  id: 'physiotherapy', label: 'Φυσικοθεραπεία', icon: '⌁',
  intro: 'Περιστατικά ανά περιοχή, πόνος και εύρος κίνησης ανά συνεδρία, στόχοι και ερωτηματολόγιο λειτουργικότητας, όλα στον φάκελο του ασθενή.',
  areas: [
    { id: 'back', label: 'Μέση', hint: 'Οσφυϊκή μοίρα' }, { id: 'neck', label: 'Αυχένας', hint: 'Αυχενική μοίρα' },
    { id: 'shoulder', label: 'Ώμος', hint: 'Ώμος και ωμοπλάτη' }, { id: 'knee', label: 'Γόνατο', hint: 'Γόνατο και κάτω άκρο' },
    { id: 'hip', label: 'Ισχίο', hint: 'Ισχίο και βουβωνική' }, { id: 'ankle', label: 'Ποδοκνημική', hint: 'Πέλμα και αχίλλειος' },
  ],
  caseFields: [
    { key: 'onset', label: 'Έναρξη συμπτωμάτων', type: 'date' },
    { key: 'mechanism', label: 'Μηχανισμός', type: 'select', options: ['Σταδιακά', 'Τραυματισμός', 'Μετεγχειρητικά', 'Υπέρχρηση'] },
    scale('pain_baseline', 'Αρχικός πόνος (VAS)', { unit: '/10' }),
    { key: 'irritability', label: 'Ευερεθιστότητα', type: 'select', options: ['Χαμηλή', 'Μέτρια', 'Υψηλή'] },
    { key: 'aggravating', label: 'Επιδεινωτικοί παράγοντες', type: 'text' },
    { key: 'easing', label: 'Ανακουφιστικοί παράγοντες', type: 'text' },
    { key: 'activity', label: 'Επάγγελμα / δραστηριότητα', type: 'text' },
    { key: 'plan_weeks', label: 'Διάρκεια πλάνου', type: 'number', min: 1, max: 52, unit: 'εβδ.' },
    { key: 'notes', label: 'Σημειώσεις αξιολόγησης', type: 'textarea' },
  ],
  sessionLog: [
    { key: 'attendance', label: 'Παρουσία', type: 'select', options: ['Ήρθε', 'Δεν προσήλθε', 'Ακύρωση'] },
    scale('pain_now', 'Πόνος τώρα (VAS)', { unit: '/10' }),
    scale('nprs_worst', 'Χειρότερος πόνος 24ώρου (NPRS)', { unit: '/10' }),
    { key: 'rom_flexion', label: 'Κάμψη (ROM)', type: 'number', min: 0, max: 180, unit: '°' },
    { key: 'rom_extension', label: 'Έκταση (ROM)', type: 'number', min: 0, max: 90, unit: '°' },
    scale('function', 'Λειτουργικότητα', { unit: '/10', hint: '0 = καθόλου, 10 = πλήρης' }),
    { key: 'treatment', label: 'Θεραπεία που έγινε', type: 'textarea' },
    { key: 'home_programme', label: 'Πρόγραμμα για το σπίτι', type: 'textarea' },
  ],
  screeningTitle: 'Ερωτηματολόγιο λειτουργικότητας (τύπου Oswestry)',
  screeningNote: 'Δέκα ενότητες, 0–5 η καθεμία. Το ποσοστό είναι ενδεικτικό και συζητιέται με τον θεράποντα.',
  screening: [
    oswestry('pain', 'Ένταση πόνου', ['Χωρίς πόνο', 'Πολύ ήπιος', 'Μέτριος', 'Αρκετά έντονος', 'Πολύ έντονος', 'Ο χειρότερος που φαντάζομαι']),
    oswestry('care', 'Προσωπική φροντίδα (πλύσιμο, ντύσιμο)', ['Χωρίς επιπλέον πόνο', 'Κανονικά αλλά με πόνο', 'Αργά και προσεκτικά', 'Χρειάζομαι λίγη βοήθεια', 'Χρειάζομαι βοήθεια σχεδόν σε όλα', 'Δεν ντύνομαι, μένω στο κρεβάτι']),
    oswestry('lifting', 'Άρση βαρών', ['Χωρίς επιπλέον πόνο', 'Με επιπλέον πόνο', 'Μόνο αν είναι σε βολική θέση', 'Μόνο ελαφριά και βολικά', 'Μόνο πολύ ελαφριά', 'Δεν σηκώνω τίποτα']),
    oswestry('walking', 'Βάδιση', ['Χωρίς περιορισμό', 'Έως 1–2 χλμ.', 'Έως 500 μ.', 'Έως 100 μ.', 'Μόνο με μπαστούνι', 'Μένω στο κρεβάτι']),
    oswestry('sitting', 'Κάθισμα', ['Όσο θέλω', 'Μόνο στην αγαπημένη μου καρέκλα', 'Έως 1 ώρα', 'Έως 30 λεπτά', 'Έως 10 λεπτά', 'Καθόλου']),
    oswestry('standing', 'Ορθοστασία', ['Όσο θέλω', 'Όσο θέλω με πόνο', 'Έως 1 ώρα', 'Έως 30 λεπτά', 'Έως 10 λεπτά', 'Καθόλου']),
    oswestry('sleeping', 'Ύπνος', ['Ανεπηρέαστος', 'Ενίοτε διαταραγμένος', 'Λιγότερο από 6 ώρες', 'Λιγότερο από 4 ώρες', 'Λιγότερο από 2 ώρες', 'Δεν κοιμάμαι από τον πόνο']),
    oswestry('social', 'Κοινωνική ζωή', ['Κανονική', 'Κανονική με πόνο', 'Περιορίζω τις πιο έντονες', 'Βγαίνω λιγότερο συχνά', 'Μόνο στο σπίτι', 'Καθόλου']),
    oswestry('travel', 'Μετακινήσεις', ['Χωρίς πόνο', 'Με πόνο', 'Έως 2 ώρες', 'Έως 1 ώρα', 'Έως 30 λεπτά', 'Μόνο για θεραπεία']),
    oswestry('work', 'Εργασία / δουλειές σπιτιού', ['Κανονικά', 'Κανονικά με πόνο', 'Όχι τις πιο απαιτητικές', 'Μόνο τις ελαφριές', 'Ελάχιστα', 'Καθόλου']),
    flag('flag_neuro', 'Υπάρχει ξαφνική αδυναμία στα πόδια, μούδιασμα στην περιοχή των γεννητικών οργάνων ή απώλεια ελέγχου ούρησης/αφόδευσης;'),
    flag('flag_trauma', 'Προηγήθηκε σοβαρός τραυματισμός ή υπάρχει πυρετός με έντονο πόνο;'),
  ],
  screeningBands: [
    { upTo: 10, label: 'Ελάχιστος περιορισμός (0–20%)', tone: 'ok' }, { upTo: 20, label: 'Μέτριος περιορισμός (21–40%)', tone: 'ok' },
    { upTo: 30, label: 'Σοβαρός περιορισμός (41–60%)', tone: 'warn' }, { upTo: 40, label: 'Πολύ σοβαρός περιορισμός (61–80%)', tone: 'warn' },
    { upTo: 50, label: 'Μέγιστος περιορισμός (81–100%)', tone: 'err' },
  ],
  goalTemplates: ['Πόνος κάτω από 3/10 σε 4 εβδομάδες', 'Επιστροφή στην εργασία χωρίς περιορισμό', 'Πλήρες εύρος κίνησης χωρίς πόνο', 'Ανεξάρτητο πρόγραμμα ασκήσεων στο σπίτι', 'Επιστροφή στο τρέξιμο ή στο άθλημα'],
  outcomeMetrics: [
    { key: 'pain_now', label: 'Πόνος (VAS)', unit: '/10', better: 'lower', min: 0, max: 10 },
    { key: 'nprs_worst', label: 'Χειρότερος πόνος (NPRS)', unit: '/10', better: 'lower', min: 0, max: 10 },
    { key: 'rom_flexion', label: 'Κάμψη (ROM)', unit: '°', better: 'higher', min: 0, max: 180 },
    { key: 'function', label: 'Λειτουργικότητα', unit: '/10', better: 'higher', min: 0, max: 10 },
    { key: 'screening_total', label: 'Ερωτηματολόγιο λειτουργικότητας', unit: '/50', better: 'lower', min: 0, max: 50 },
  ],
  redFlags: [
    { area: 'back', text: 'Ξαφνική αδυναμία στα πόδια, μούδιασμα στην περιοχή των γεννητικών οργάνων ή απώλεια ελέγχου ούρησης.' },
    { area: 'neck', text: 'Έντονη ζάλη, διπλή όραση, δυσκολία στην ομιλία ή ξαφνική αδυναμία.' },
    { area: 'shoulder', text: 'Ορατή παραμόρφωση, σοβαρό τραύμα ή πόνος στο στήθος με δύσπνοια.' },
    { area: 'knee', text: 'Αδυναμία φόρτισης μετά από πτώση, έντονο πρήξιμο ή παραμόρφωση.' },
    { area: 'hip', text: 'Αδυναμία φόρτισης μετά από πτώση ή πυρετός με πρήξιμο.' },
    { area: 'ankle', text: 'Αδυναμία τεσσάρων βημάτων μετά τον τραυματισμό ή παραμόρφωση.' },
    'Νυχτερινός πόνος που δεν αλλάζει με τη θέση, ανεξήγητη απώλεια βάρους ή ιστορικό κακοήθειας.',
  ],
};

/* ------------------------------------------------------------------ gynecology */
const gynecology = {
  id: 'gynecology', label: 'Γυναικολογία', icon: '◌',
  intro: 'Κύκλος, εγκυμοσύνη ανά τρίμηνο, αντισύλληψη και εμμηνόπαυση, με λίστα παρακολούθησης και συμπτώματα ανά επίσκεψη.',
  areas: [
    { id: 'cycle', label: 'Κύκλος', hint: 'Διαταραχές, πόνος, αιμορραγία' }, { id: 'pregnancy', label: 'Εγκυμοσύνη', hint: 'Παρακολούθηση ανά τρίμηνο' },
    { id: 'contraception', label: 'Αντισύλληψη', hint: 'Επιλογή και παρακολούθηση μεθόδου' }, { id: 'menopause', label: 'Εμμηνόπαυση', hint: 'Συμπτώματα και υποστήριξη' },
  ],
  caseFields: [
    { key: 'lmp', label: 'Τελευταία περίοδος', type: 'date' },
    { key: 'cycle_length', label: 'Διάρκεια κύκλου', type: 'number', min: 15, max: 90, unit: 'ημέρες' },
    { key: 'trimester', label: 'Τρίμηνο', type: 'select', options: ['—', '1ο τρίμηνο', '2ο τρίμηνο', '3ο τρίμηνο', 'Λοχεία'] },
    { key: 'gravida', label: 'Κυήσεις', type: 'number', min: 0, max: 20 },
    { key: 'para', label: 'Τοκετοί', type: 'number', min: 0, max: 20 },
    { key: 'contraception', label: 'Αντισύλληψη', type: 'select', options: ['Καμία', 'Χάπι', 'Σπιράλ', 'Προφυλακτικό', 'Εμφύτευμα', 'Άλλο'] },
    scale('symptoms_baseline', 'Ένταση συμπτωμάτων', { unit: '/10' }),
    { key: 'pap_last', label: 'Τελευταίο τεστ Παπ', type: 'date' },
    { key: 'notes', label: 'Ιστορικό / σημειώσεις', type: 'textarea' },
  ],
  sessionLog: [
    { key: 'visit_type', label: 'Είδος επίσκεψης', type: 'select', options: ['Έλεγχος', 'Υπέρηχος', 'Επανεξέταση', 'Συζήτηση'] },
    scale('symptoms', 'Ένταση συμπτωμάτων', { unit: '/10' }),
    { key: 'bp_sys', label: 'Συστολική πίεση', type: 'number', min: 60, max: 250, unit: 'mmHg' },
    { key: 'weight', label: 'Βάρος', type: 'number', min: 30, max: 250, unit: 'kg' },
    { key: 'fundal_height', label: 'Ύψος πυθμένα', type: 'number', min: 0, max: 60, unit: 'cm' },
    { key: 'fetal_hr', label: 'Εμβρυϊκός καρδιακός ρυθμός', type: 'number', min: 60, max: 220, unit: 'bpm' },
    { key: 'notes', label: 'Σημειώσεις επίσκεψης', type: 'textarea' },
    { key: 'next_visit', label: 'Επόμενη επίσκεψη', type: 'date' },
  ],
  screeningTitle: 'Λίστα παρακολούθησης εγκυμοσύνης',
  screeningNote: 'Τι έχει ήδη ολοκληρωθεί. Η λίστα οργανώνει την παρακολούθηση και δεν αντικαθιστά την ιατρική κρίση.',
  screening: [
    yes('us_first', 'Έχει γίνει ο πρώτος υπέρηχος;'), yes('labs_1', 'Έχουν γίνει οι εξετάσεις αίματος 1ου τριμήνου;'),
    yes('nt', 'Έχει γίνει η αυχενική διαφάνεια;'), yes('us_level2', 'Έχει γίνει ο υπέρηχος β-επιπέδου;'),
    yes('ogtt', 'Έχει γίνει η καμπύλη γλυκόζης;'), yes('vaccines', 'Έχουν γίνει οι εμβολιασμοί κύησης (κοκκύτης, γρίπη);'),
    yes('gbs', 'Έχει γίνει η καλλιέργεια GBS;'), yes('folate', 'Λαμβάνεται φυλλικό οξύ / συμπληρώματα;'),
    yes('bp_checked', 'Μετρήθηκε η πίεση στην τελευταία επίσκεψη;'), yes('birth_plan', 'Έχει συζητηθεί το σχέδιο τοκετού;'),
    flag('flag_bleeding', 'Υπάρχει αιμορραγία, έντονος πόνος ή απώλεια υγρού;'),
    flag('flag_movements', 'Υπάρχει αίσθηση μειωμένων κινήσεων του εμβρύου ή έντονος πονοκέφαλος με θολή όραση;'),
  ],
  screeningBands: [
    { upTo: 3, label: 'Αρχή παρακολούθησης', tone: 'warn' }, { upTo: 7, label: 'Παρακολούθηση σε εξέλιξη', tone: 'ok' }, { upTo: 10, label: 'Λίστα σχεδόν πλήρης', tone: 'ok' },
  ],
  goalTemplates: ['Ολοκλήρωση ελέγχων τριμήνου', 'Ρύθμιση κύκλου σε 3 μήνες', 'Επιλογή μεθόδου αντισύλληψης', 'Ανακούφιση συμπτωμάτων εμμηνόπαυσης', 'Ετήσιος προληπτικός έλεγχος (Παπ, υπέρηχος)'],
  outcomeMetrics: [
    { key: 'symptoms', label: 'Συμπτώματα', unit: '/10', better: 'lower', min: 0, max: 10 },
    { key: 'bp_sys', label: 'Συστολική πίεση', unit: 'mmHg', better: 'lower', min: 80, max: 180 },
    { key: 'weight', label: 'Βάρος', unit: 'kg', better: 'track', min: 40, max: 120 },
    { key: 'screening_total', label: 'Λίστα παρακολούθησης', unit: '/10', better: 'higher', min: 0, max: 10 },
  ],
  redFlags: [
    { area: 'pregnancy', text: 'Αιμορραγία, έντονος κοιλιακός πόνος, απώλεια υγρού ή μειωμένες κινήσεις εμβρύου.' },
    { area: 'pregnancy', text: 'Πίεση πάνω από 140/90, έντονος πονοκέφαλος, θολή όραση ή οίδημα προσώπου.' },
    { area: 'cycle', text: 'Πολύ έντονη αιμορραγία με ζάλη ή πυρετός με πυελικό πόνο.' },
    { area: 'contraception', text: 'Έντονος πόνος στο πόδι, δύσπνοια ή θωρακικός πόνος με ορμονική μέθοδο.' },
    { area: 'menopause', text: 'Αιμορραγία μετά την εμμηνόπαυση.' },
  ],
};

/* ------------------------------------------------------------------ psychology */
const phq = (key, question) => ({ key, question, type: 'choice', weight: 1, group: 'phq', options: FREQ });
const gad = (key, question) => ({ key, question, type: 'choice', weight: 1, group: 'gad', options: FREQ });
const psychology = {
  id: 'psychology', label: 'Ψυχολογία', icon: '◒',
  intro: 'Άγχος, διάθεση, ύπνος και σχέσεις σε ένα διακριτικό θεραπευτικό πλάνο, με ερωτηματολόγια ευεξίας και περιορισμένες σημειώσεις.',
  restricted: true,
  areas: [
    { id: 'anxiety', label: 'Άγχος', hint: 'Ανησυχία, πανικός, ένταση' }, { id: 'mood', label: 'Διάθεση', hint: 'Χαμηλή διάθεση, ενέργεια' },
    { id: 'sleep', label: 'Ύπνος', hint: 'Αϋπνία, ποιότητα ύπνου' }, { id: 'relationships', label: 'Σχέσεις', hint: 'Οικογένεια, ζευγάρι, εργασία' },
  ],
  caseFields: [
    { key: 'request', label: 'Αίτημα', type: 'textarea' },
    { key: 'frequency', label: 'Συχνότητα συνεδριών', type: 'select', options: ['Εβδομαδιαία', 'Δεκαπενθήμερη', 'Μηνιαία'] },
    { key: 'approach', label: 'Προσέγγιση', type: 'select', options: ['Γνωσιακή-συμπεριφορική', 'Ψυχοδυναμική', 'Συστημική', 'Συνθετική', 'Άλλο'] },
    { key: 'support', label: 'Υποστηρικτικό δίκτυο', type: 'text' },
    { key: 'safety_plan', label: 'Σχέδιο ασφάλειας', type: 'select', options: ['Δεν χρειάζεται', 'Σε εξέλιξη', 'Ολοκληρωμένο'] },
    { key: 'restricted_notes', label: 'Περιορισμένες σημειώσεις', type: 'textarea', hint: 'Ορατές μόνο στον θεραπευτή του φακέλου. Δεν εξάγονται σε αναφορές.' },
  ],
  sessionLog: [
    { key: 'attendance', label: 'Παρουσία', type: 'select', options: ['Ήρθε', 'Δεν προσήλθε', 'Ακύρωση'] },
    scale('mood', 'Διάθεση', { unit: '/10', hint: '0 = πολύ χαμηλή, 10 = πολύ καλή' }),
    scale('sleep', 'Ύπνος', { unit: '/10', hint: '0 = πολύ κακός, 10 = ξεκούραστος' }),
    scale('anxiety', 'Άγχος', { unit: '/10', hint: '0 = καθόλου, 10 = πολύ έντονο' }),
    { key: 'themes', label: 'Θέματα συνεδρίας', type: 'textarea' },
    { key: 'homework', label: 'Δουλειά για το σπίτι', type: 'textarea' },
  ],
  screeningTitle: 'Ερωτηματολόγιο ευεξίας (τύπου PHQ-9 / GAD-7)',
  screeningNote: 'Τις τελευταίες δύο εβδομάδες, πόσο συχνά σε ενόχλησε το καθένα; Το σκορ είναι ενδεικτικό και συζητιέται με τον θεραπευτή.',
  screening: [
    phq('phq1', 'Λίγο ενδιαφέρον ή ευχαρίστηση για πράγματα'), phq('phq2', 'Αίσθημα θλίψης, απογοήτευσης ή απελπισίας'),
    phq('phq3', 'Δυσκολία να κοιμηθείς ή να μείνεις κοιμισμένος, ή υπερβολικός ύπνος'), phq('phq4', 'Κούραση ή έλλειψη ενέργειας'),
    phq('phq5', 'Μειωμένη όρεξη ή υπερφαγία'), phq('phq6', 'Αρνητική εικόνα για τον εαυτό σου'),
    phq('phq7', 'Δυσκολία συγκέντρωσης'), phq('phq8', 'Αργή κίνηση ή ομιλία, ή αντίθετα υπερβολική ανησυχία και κινητικότητα'),
    { key: 'phq9', question: 'Σκέψεις ότι θα ήταν καλύτερα να μην ζεις ή σκέψεις να κάνεις κακό στον εαυτό σου', type: 'choice', weight: 1, group: 'phq', options: FREQ, flag: true },
    gad('gad1', 'Νευρικότητα, άγχος ή ένταση'), gad('gad2', 'Αδυναμία να σταματήσεις ή να ελέγξεις την ανησυχία'),
    gad('gad3', 'Υπερβολική ανησυχία για διάφορα πράγματα'), gad('gad4', 'Δυσκολία να χαλαρώσεις'),
    gad('gad5', 'Τόση ανησυχία που δυσκολεύεσαι να καθίσεις ήσυχα'), gad('gad6', 'Εύκολος εκνευρισμός'),
    gad('gad7', 'Φόβος ότι κάτι φοβερό μπορεί να συμβεί'),
  ],
  screeningBands: [
    { upTo: 9, label: 'Χαμηλό ενδεικτικό σκορ', tone: 'ok' }, { upTo: 19, label: 'Μέτριο ενδεικτικό σκορ', tone: 'warn' },
    { upTo: 29, label: 'Αυξημένο ενδεικτικό σκορ', tone: 'warn' }, { upTo: 48, label: 'Υψηλό ενδεικτικό σκορ', tone: 'err' },
  ],
  screeningGroups: [
    { id: 'phq', label: 'Διάθεση (PHQ-9 τύπου)', bands: [
      { upTo: 4, label: 'Ελάχιστο (0–4)', tone: 'ok' }, { upTo: 9, label: 'Ήπιο (5–9)', tone: 'ok' }, { upTo: 14, label: 'Μέτριο (10–14)', tone: 'warn' },
      { upTo: 19, label: 'Μέτρια σοβαρό (15–19)', tone: 'warn' }, { upTo: 27, label: 'Σοβαρό (20–27)', tone: 'err' },
    ] },
    { id: 'gad', label: 'Άγχος (GAD-7 τύπου)', bands: [
      { upTo: 4, label: 'Ελάχιστο (0–4)', tone: 'ok' }, { upTo: 9, label: 'Ήπιο (5–9)', tone: 'ok' }, { upTo: 14, label: 'Μέτριο (10–14)', tone: 'warn' }, { upTo: 21, label: 'Σοβαρό (15–21)', tone: 'err' },
    ] },
  ],
  goalTemplates: ['Αναγνώριση και διαχείριση κρίσεων άγχους', 'Σταθερή ρουτίνα ύπνου 7+ ώρες', 'Βελτίωση διάθεσης πάνω από 6/10 για 4 εβδομάδες', 'Καλύτερη επικοινωνία στις στενές σχέσεις', 'Επιστροφή σε δραστηριότητες που δίνουν ευχαρίστηση'],
  outcomeMetrics: [
    { key: 'mood', label: 'Διάθεση', unit: '/10', better: 'higher', min: 0, max: 10 },
    { key: 'sleep', label: 'Ύπνος', unit: '/10', better: 'higher', min: 0, max: 10 },
    { key: 'anxiety', label: 'Άγχος', unit: '/10', better: 'lower', min: 0, max: 10 },
    { key: 'phq', label: 'PHQ-9 τύπου', unit: '/27', better: 'lower', min: 0, max: 27 },
    { key: 'gad', label: 'GAD-7 τύπου', unit: '/21', better: 'lower', min: 0, max: 21 },
  ],
  redFlags: [
    'Αναφορά σκέψεων αυτοτραυματισμού ή κινδύνου για άλλους: άμεση ανθρώπινη εκτίμηση, γραμμή 10306 / 166.',
    'Απότομη επιδείνωση ύπνου, λειτουργικότητας ή απομόνωση από το περιβάλλον.',
    'Ενδείξεις κακοποίησης ή βίας στο περιβάλλον του ατόμου.',
    'Οι σημειώσεις του φακέλου είναι περιορισμένης πρόσβασης· δεν κοινοποιούνται χωρίς συγκατάθεση.',
  ],
};

/* ------------------------------------------------------------------ aesthetics */
const aesthetics = {
  id: 'aesthetics', label: 'Αισθητική ιατρική', icon: '✦',
  intro: 'Τύπος δέρματος, ανησυχίες, πλάνο θεραπείας σε συνεδρίες, φωτογραφίες πριν / μετά και ικανοποίηση ανά συνεδρία.',
  areas: [
    { id: 'face', label: 'Πρόσωπο', hint: 'Ρυτίδες, όγκος, λάμψη' }, { id: 'body', label: 'Σώμα', hint: 'Τοπικό πάχος, χαλάρωση' }, { id: 'skin', label: 'Δέρμα', hint: 'Υφή, δυσχρωμίες, ακμή' },
  ],
  caseFields: [
    { key: 'skin_type', label: 'Τύπος δέρματος (Fitzpatrick)', type: 'select', options: ['I', 'II', 'III', 'IV', 'V', 'VI'] },
    { key: 'concerns', label: 'Ανησυχίες', type: 'checklist', options: ['Ρυτίδες', 'Χαλάρωση', 'Δυσχρωμίες', 'Ακμή / ουλές', 'Τοπικό πάχος', 'Τριχοφυΐα', 'Αφυδάτωση'] },
    { key: 'plan', label: 'Πλάνο θεραπείας', type: 'textarea' },
    { key: 'sessions_planned', label: 'Συνεδρίες πλάνου', type: 'number', min: 1, max: 30 },
    { key: 'sessions_done', label: 'Συνεδρίες που έγιναν', type: 'number', min: 0, max: 30 },
    { key: 'contraindications', label: 'Αντενδείξεις / αλλεργίες', type: 'textarea' },
    { key: 'consent', label: 'Συγκατάθεση φωτογράφησης', type: 'select', options: ['Εκκρεμεί', 'Υπογεγραμμένη', 'Δεν επιθυμεί'] },
    { key: 'photos_before', label: 'Φωτογραφίες πριν', type: 'links', hint: 'Σύνδεσμοι εγγράφων του φακέλου, ένας ανά γραμμή.' },
    { key: 'photos_after', label: 'Φωτογραφίες μετά', type: 'links', hint: 'Σύνδεσμοι εγγράφων του φακέλου, ένας ανά γραμμή.' },
  ],
  sessionLog: [
    { key: 'treatment', label: 'Θεραπεία', type: 'select', options: ['Βοτουλινική τοξίνη', 'Υαλουρονικό', 'Laser', 'Peeling', 'Μεσοθεραπεία', 'Ραδιοσυχνότητες', 'Άλλο'] },
    { key: 'zone', label: 'Ζώνη', type: 'text' },
    scale('satisfaction', 'Ικανοποίηση', { unit: '/10' }),
    { key: 'reaction', label: 'Αντίδραση', type: 'select', options: ['Καμία', 'Ήπια ερυθρότητα', 'Οίδημα', 'Άλλο'] },
    { key: 'photo_link', label: 'Φωτογραφία συνεδρίας', type: 'links' },
    { key: 'notes', label: 'Σημειώσεις', type: 'textarea' },
  ],
  screeningTitle: 'Έλεγχος αντενδείξεων και προσδοκιών',
  screeningNote: 'Κάθε «ναι» είναι σημείο για συζήτηση πριν από τη θεραπεία, όχι απόρριψη.',
  screening: [
    yes('preg', 'Εγκυμοσύνη ή θηλασμός;'), yes('anticoag', 'Λήψη αντιπηκτικών ή ασπιρίνης;'),
    yes('keloid', 'Ιστορικό κελοειδών ή κακής επούλωσης;'), yes('infection', 'Ενεργός λοίμωξη ή έρπης στην περιοχή;'),
    yes('isotretinoin', 'Ισοτρετινοΐνη τους τελευταίους 6 μήνες;'), yes('autoimmune', 'Αυτοάνοσο νόσημα ή ανοσοκαταστολή;'),
    yes('sun', 'Έντονη έκθεση στον ήλιο ή σολάριουμ τις τελευταίες 2 εβδομάδες;'),
    { key: 'expectation', question: 'Πόσο ρεαλιστικές θεωρείς τις προσδοκίες σου για το αποτέλεσμα;', type: 'scale', weight: 0, min: 0, max: 10 },
    flag('flag_reaction', 'Είχες ποτέ σοβαρή αλλεργική αντίδραση σε ένεση ή τοπικό αναισθητικό;'),
  ],
  screeningBands: [
    { upTo: 0, label: 'Χωρίς δηλωμένη αντένδειξη', tone: 'ok' }, { upTo: 2, label: 'Χρειάζεται συζήτηση πριν από τη θεραπεία', tone: 'warn' }, { upTo: 7, label: 'Πολλά σημεία προσοχής', tone: 'err' },
  ],
  goalTemplates: ['Ολοκλήρωση πλάνου συνεδριών', 'Ομοιόμορφος τόνος δέρματος', 'Φυσικό αποτέλεσμα χωρίς υπερδιόρθωση', 'Φωτογραφική τεκμηρίωση πριν / μετά', 'Πρόγραμμα συντήρησης 6 μηνών'],
  outcomeMetrics: [
    { key: 'satisfaction', label: 'Ικανοποίηση', unit: '/10', better: 'higher', min: 0, max: 10 },
    { key: 'screening_total', label: 'Σημεία προσοχής', unit: '/7', better: 'lower', min: 0, max: 7 },
  ],
  planProgress: { done: 'sessions_done', total: 'sessions_planned' },
  redFlags: [
    'Ξαφνικός έντονος πόνος, λευκότητα ή μελάνιασμα δέρματος μετά από ένεση (πιθανή αγγειακή επιπλοκή).',
    'Δυσκολία αναπνοής ή κατάποσης, οίδημα προσώπου μετά τη θεραπεία.',
    'Διαταραχή όρασης μετά από ένεση στην περιοχή του προσώπου.',
    'Μη ρεαλιστικές προσδοκίες ή σημάδια δυσμορφοφοβίας: συζήτηση πριν από κάθε θεραπεία.',
  ],
};

/* ------------------------------------------------------------------ general medicine */
const general = {
  id: 'general', label: 'Γενική ιατρική', icon: '+',
  intro: 'Χρόνια νοσήματα και πρόληψη: πίεση, βάρος, ΔΜΣ, κάπνισμα, εμβολιασμοί και διαστήματα επανεξέτασης.',
  areas: [
    { id: 'chronic', label: 'Χρόνια νοσήματα', hint: 'Υπέρταση, διαβήτης, λιπίδια' }, { id: 'prevention', label: 'Πρόληψη', hint: 'Έλεγχοι, εμβόλια, συνήθειες' },
  ],
  caseFields: [
    { key: 'conditions', label: 'Νοσήματα', type: 'checklist', options: ['Υπέρταση', 'Σακχαρώδης διαβήτης', 'Δυσλιπιδαιμία', 'Άσθμα / ΧΑΠ', 'Θυρεοειδής', 'Καρδιοπάθεια', 'Άλλο'] },
    { key: 'height', label: 'Ύψος', type: 'number', min: 100, max: 230, unit: 'cm' },
    { key: 'weight', label: 'Βάρος', type: 'number', min: 30, max: 250, unit: 'kg' },
    { key: 'bmi', label: 'Δείκτης μάζας σώματος', type: 'computed', compute: 'bmi', unit: 'kg/m²' },
    { key: 'smoking', label: 'Κάπνισμα', type: 'select', options: ['Όχι', 'Πρώην', 'Ναι, κάτω από 10/ημέρα', 'Ναι, 10 και πάνω/ημέρα'] },
    { key: 'alcohol', label: 'Αλκοόλ', type: 'select', options: ['Καθόλου', 'Περιστασιακά', 'Εβδομαδιαία', 'Καθημερινά'] },
    { key: 'activity', label: 'Σωματική δραστηριότητα', type: 'select', options: ['Καθιστική ζωή', '1–2 φορές/εβδ.', '3+ φορές/εβδ.'] },
    { key: 'vaccinations', label: 'Εμβολιασμοί', type: 'checklist', options: ['Γρίπη', 'Τέτανος', 'Πνευμονιόκοκκος', 'COVID-19', 'Ηπατίτιδα Β', 'HPV', 'Έρπης ζωστήρας'] },
    { key: 'followup_interval', label: 'Διάστημα επανεξέτασης', type: 'select', options: ['1 μήνας', '3 μήνες', '6 μήνες', '12 μήνες'] },
    { key: 'next_followup', label: 'Επόμενη επανεξέταση', type: 'date' },
    { key: 'medications', label: 'Φάρμακα', type: 'textarea' },
  ],
  sessionLog: [
    { key: 'bp_sys', label: 'Συστολική πίεση', type: 'number', min: 60, max: 250, unit: 'mmHg' },
    { key: 'bp_dia', label: 'Διαστολική πίεση', type: 'number', min: 30, max: 150, unit: 'mmHg' },
    { key: 'weight', label: 'Βάρος', type: 'number', min: 30, max: 250, unit: 'kg' },
    { key: 'glucose', label: 'Γλυκόζη', type: 'number', min: 30, max: 600, unit: 'mg/dL' },
    { key: 'hr', label: 'Σφύξεις', type: 'number', min: 30, max: 220, unit: 'bpm' },
    { key: 'notes', label: 'Σημειώσεις επίσκεψης', type: 'textarea' },
    { key: 'actions', label: 'Ενέργειες / παραπομπές', type: 'textarea' },
  ],
  screeningTitle: 'Λίστα προληπτικού ελέγχου',
  screeningNote: 'Κάθε «ναι» σημαίνει εκκρεμότητα. Τα διαστήματα είναι γενικές συστάσεις που εξατομικεύει ο ιατρός.',
  screening: [
    yes('lipids', 'Εκκρεμεί λιπιδαιμικό προφίλ (πάνω από 12 μήνες);'), yes('glucose', 'Εκκρεμεί σάκχαρο / HbA1c (πάνω από 12 μήνες);'),
    yes('bp', 'Εκκρεμεί μέτρηση πίεσης τους τελευταίους 6 μήνες;'), yes('flu', 'Εκκρεμεί αντιγριπικό εμβόλιο αυτή τη σεζόν;'),
    yes('tetanus', 'Εκκρεμεί αναμνηστική δόση τετάνου (10ετία);'), yes('colon', 'Εκκρεμεί έλεγχος παχέος εντέρου (άνω των 50);'),
    yes('mammo', 'Εκκρεμεί μαστογραφία / Παπ (όπου ισχύει);'), yes('skin', 'Εκκρεμεί δερματολογικός έλεγχος σπίλων;'),
    yes('dental', 'Εκκρεμεί οδοντιατρικός έλεγχος;'),
    flag('flag_chest', 'Υπάρχει θωρακικός πόνος, δύσπνοια ή ξαφνική αδυναμία μιας πλευράς;'),
  ],
  screeningBands: [
    { upTo: 0, label: 'Πλήρης προληπτικός έλεγχος', tone: 'ok' }, { upTo: 3, label: 'Λίγες εκκρεμότητες', tone: 'ok' }, { upTo: 6, label: 'Αρκετές εκκρεμότητες', tone: 'warn' }, { upTo: 9, label: 'Χρειάζεται πλάνο ελέγχων', tone: 'err' },
  ],
  goalTemplates: ['Πίεση κάτω από 140/90 σε 3 μήνες', 'Απώλεια 5% σωματικού βάρους σε 6 μήνες', 'Διακοπή καπνίσματος', 'Ολοκλήρωση εμβολιασμών', 'HbA1c κάτω από 7% στην επόμενη μέτρηση'],
  outcomeMetrics: [
    { key: 'bp_sys', label: 'Συστολική', unit: 'mmHg', better: 'lower', min: 90, max: 180 },
    { key: 'bp_dia', label: 'Διαστολική', unit: 'mmHg', better: 'lower', min: 50, max: 110 },
    { key: 'weight', label: 'Βάρος', unit: 'kg', better: 'lower', min: 40, max: 150 },
    { key: 'glucose', label: 'Γλυκόζη', unit: 'mg/dL', better: 'lower', min: 60, max: 250 },
    { key: 'screening_total', label: 'Εκκρεμότητες πρόληψης', unit: '/9', better: 'lower', min: 0, max: 9 },
  ],
  redFlags: [
    'Θωρακικός πόνος, δύσπνοια ή ξαφνική αδυναμία / δυσκολία ομιλίας: άμεση εκτίμηση (166).',
    'Πίεση πάνω από 180/110 ή γλυκόζη πάνω από 300 mg/dL με συμπτώματα.',
    'Ανεξήγητη απώλεια βάρους, νυχτερινοί ιδρώτες ή πυρετός που επιμένει.',
    { area: 'chronic', text: 'Χαμένες επανεξετάσεις για πάνω από το διπλάσιο του διαστήματος που ορίστηκε.' },
  ],
};

/* ------------------------------------------------------------------ dermatology */
const dermatology = {
  id: 'dermatology', label: 'Δερματολογία', icon: '◈',
  intro: 'Ακμή, ψωρίαση και σπίλοι με χάρτη βλαβών, βαρύτητα ανά επίσκεψη και φωτογραφική παρακολούθηση.',
  areas: [
    { id: 'acne', label: 'Ακμή', hint: 'Φλεγμονώδης, ουλές' }, { id: 'psoriasis', label: 'Ψωρίαση', hint: 'Πλάκες, έκταση' },
    { id: 'nevi', label: 'Σπίλοι', hint: 'Χαρτογράφηση, παρακολούθηση' }, { id: 'eczema', label: 'Έκζεμα', hint: 'Ατοπία, επαφής' },
  ],
  caseFields: [
    { key: 'locations', label: 'Χάρτης βλαβών', type: 'checklist', options: ['Πρόσωπο', 'Τριχωτό κεφαλής', 'Λαιμός', 'Κορμός εμπρός', 'Πλάτη', 'Άνω άκρα', 'Κάτω άκρα', 'Παλάμες / πέλματα', 'Γεννητική περιοχή'] },
    scale('severity_baseline', 'Αρχική βαρύτητα', { unit: '/10' }),
    { key: 'duration', label: 'Διάρκεια', type: 'text' },
    { key: 'triggers', label: 'Εκλυτικοί παράγοντες', type: 'text' },
    { key: 'treatments', label: 'Προηγούμενες θεραπείες', type: 'textarea' },
    { key: 'biopsy', label: 'Βιοψία', type: 'select', options: ['Δεν χρειάζεται', 'Εκκρεμεί', 'Έγινε'] },
    { key: 'photos', label: 'Φωτογραφίες αναφοράς', type: 'links', hint: 'Σύνδεσμοι εγγράφων του φακέλου, ένας ανά γραμμή.' },
  ],
  sessionLog: [
    scale('severity', 'Βαρύτητα', { unit: '/10' }),
    scale('itch', 'Κνησμός', { unit: '/10' }),
    { key: 'bsa', label: 'Έκταση επιφάνειας σώματος', type: 'number', min: 0, max: 100, unit: '%' },
    { key: 'adherence', label: 'Συμμόρφωση στη θεραπεία', type: 'select', options: ['Πλήρης', 'Μερική', 'Καμία'] },
    { key: 'treatment', label: 'Θεραπεία / αλλαγές', type: 'textarea' },
    { key: 'photo_link', label: 'Φωτογραφία επίσκεψης', type: 'links' },
  ],
  screeningTitle: 'Έλεγχος σπίλου και επίπτωσης (τύπου ABCDE)',
  screeningNote: 'Σημεία που αξίζει να δει ο δερματολόγος από κοντά. Δεν είναι διάγνωση.',
  screening: [
    yes('asym', 'Ασυμμετρία στο σχήμα;'), yes('border', 'Ανώμαλο ή ασαφές όριο;'), yes('color', 'Περισσότερα από ένα χρώματα;'),
    yes('diam', 'Διάμετρος πάνω από 6 χιλιοστά;'), yes('evolve', 'Αλλαγή σε μέγεθος, σχήμα ή χρώμα τους τελευταίους μήνες;'),
    yes('bleed', 'Αιμορραγία, κνησμός ή πληγή που δεν κλείνει;'),
    { key: 'sleep_impact', question: 'Πόσο επηρεάζει ο κνησμός τον ύπνο σου;', type: 'scale', weight: 0, min: 0, max: 10 },
    flag('flag_rapid', 'Υπάρχει εξάνθημα με πυρετό, φουσκάλες ή ταχεία εξάπλωση σε ώρες;'),
  ],
  screeningBands: [
    { upTo: 0, label: 'Χωρίς δηλωμένο σημείο', tone: 'ok' }, { upTo: 2, label: 'Συζήτησέ το με τον θεράποντα', tone: 'warn' }, { upTo: 6, label: 'Ζήτησε σύντομη επανεξέταση', tone: 'err' },
  ],
  goalTemplates: ['Βαρύτητα κάτω από 3/10 σε 8 εβδομάδες', 'Χωρίς νέες βλάβες για 3 μήνες', 'Ετήσια χαρτογράφηση σπίλων', 'Σταθερή ρουτίνα φροντίδας και αντηλιακής προστασίας', 'Φωτογραφική τεκμηρίωση ανά επίσκεψη'],
  outcomeMetrics: [
    { key: 'severity', label: 'Βαρύτητα', unit: '/10', better: 'lower', min: 0, max: 10 },
    { key: 'itch', label: 'Κνησμός', unit: '/10', better: 'lower', min: 0, max: 10 },
    { key: 'bsa', label: 'Έκταση (BSA)', unit: '%', better: 'lower', min: 0, max: 100 },
    { key: 'screening_total', label: 'Σημεία ABCDE', unit: '/6', better: 'lower', min: 0, max: 6 },
  ],
  redFlags: [
    { area: 'nevi', text: 'Σπίλος που αλλάζει γρήγορα, αιμορραγεί ή διαφέρει από τους υπόλοιπους («ασχημόπαπο»).' },
    'Εξάνθημα με πυρετό, φουσκάλες, αποκόλληση δέρματος ή συμμετοχή βλεννογόνων.',
    { area: 'psoriasis', text: 'Πόνος ή πρήξιμο αρθρώσεων: συζήτηση για ρευματολογική εκτίμηση.' },
    { area: 'acne', text: 'Ισοτρετινοΐνη: αντισύλληψη και έλεγχος διάθεσης πριν και κατά τη θεραπεία.' },
  ],
};

export const PACKS = Object.freeze({ physiotherapy, gynecology, psychology, aesthetics, general, dermatology });
export const PACK_IDS = Object.keys(PACKS);
const ALIASES = { general_medicine: 'general', dental: 'general', physio: 'physiotherapy' };

/** Pack by id (accepts legacy aliases like general_medicine). Null when unknown. */
export function getPack(id) {
  if (!id) return null;
  return PACKS[id] || PACKS[ALIASES[id]] || null;
}

export const areaLabel = (pack, areaId) => pack?.areas.find(a => a.id === areaId)?.label || areaId || '—';

/** Red flags relevant to an area: generic strings plus the ones tagged for that area. */
export function redFlagsFor(pack, areaId) {
  return (pack?.redFlags || []).filter(f => typeof f === 'string' || !areaId || f.area === areaId).map(f => (typeof f === 'string' ? f : f.text));
}

const bandFor = (bands = [], total) => {
  const hit = bands.find(b => total <= b.upTo) || bands[bands.length - 1] || null;
  return hit ? { label: hit.label, tone: hit.tone || 'ok' } : null;
};
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

/** Score of one answered item (null when unanswered). */
function itemScore(item, answer) {
  if (answer === undefined || answer === null || answer === '') return null;
  const w = item.weight ?? 1;
  if (item.type === 'yesno') return (answer === true || answer === 'yes' || answer === 'Ναι' || answer === 1 || answer === '1') ? w : 0;
  if (item.type === 'scale') { const n = num(answer); return n === null ? null : n * w; }
  if (item.type === 'choice') {
    const opts = item.options || [];
    const idx = opts.findIndex(o => (typeof o === 'object' ? String(o.value) : String(o)) === String(answer));
    if (idx < 0) return null;
    const opt = opts[idx];
    const v = typeof opt === 'object' ? (num(opt.score ?? opt.value) ?? idx) : idx;
    return v * w;
  }
  return 0;
}
const itemMax = (item) => {
  const w = item.weight ?? 1;
  if (!w) return 0;
  if (item.type === 'yesno') return w;
  if (item.type === 'scale') return (item.max ?? 10) * w;
  if (item.type === 'choice') return Math.max(0, ...(item.options || []).map((o, i) => (typeof o === 'object' ? num(o.score ?? o.value) ?? i : i))) * w;
  return 0;
};

/**
 * Score a screening. `answers` is { [key]: value }. Returns
 * { total, max, answered, count, band:{label,tone}|null, label, groups:[{id,label,total,max,band}], flags:[question] }.
 * Labels are deliberately «ενδεικτικά»: never a diagnosis.
 */
export function scoreScreening(pack, answers = {}) {
  const items = pack?.screening || [];
  let total = 0, max = 0, answered = 0;
  const flags = [];
  const perGroup = {};
  for (const item of items) {
    const s = itemScore(item, answers[item.key]);
    max += itemMax(item);
    if (s !== null) { answered++; total += s; }
    if (item.flag && s !== null) {
      const raised = item.type === 'yesno' ? s > 0 || answers[item.key] === true || answers[item.key] === 'yes' : s > 0;
      if (raised) flags.push(item.question);
    }
    if (item.group) {
      perGroup[item.group] = perGroup[item.group] || { total: 0, max: 0 };
      perGroup[item.group].max += itemMax(item);
      if (s !== null) perGroup[item.group].total += s;
    }
  }
  const band = bandFor(pack?.screeningBands, total);
  const groups = (pack?.screeningGroups || []).map(g => {
    const acc = perGroup[g.id] || { total: 0, max: 0 };
    return { id: g.id, label: g.label, total: acc.total, max: acc.max, band: bandFor(g.bands, acc.total) };
  });
  return { total, max, answered, count: items.length, band, label: `Ενδεικτικό σκορ ${total}/${max}${band ? ` · ${band.label}` : ''}`, groups, flags };
}

/** Body-mass index (1 decimal) or null when inputs are missing/implausible. */
export function computeBmi(kg, cm) {
  const w = num(kg), h = num(cm);
  if (!w || !h || w <= 0 || h <= 0) return null;
  const m = h / 100;
  return Math.round((w / (m * m)) * 10) / 10;
}

/** Indicative BMI band label (WHO ranges), for display next to the number. */
export function bmiBand(bmi) {
  const b = num(bmi);
  if (b === null) return null;
  if (b < 18.5) return { label: 'Κάτω από το εύρος (κάτω από 18,5)', tone: 'warn' };
  if (b < 25) return { label: 'Εντός εύρους (18,5–24,9)', tone: 'ok' };
  if (b < 30) return { label: 'Πάνω από το εύρος (25–29,9)', tone: 'warn' };
  return { label: 'Αρκετά πάνω από το εύρος (30+)', tone: 'err' };
}
