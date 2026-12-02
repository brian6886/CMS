export type Lang = 'en' | 'sw';

export const STATUS_LABELS: Record<string, { en: string; sw: string; tone: 'blue' | 'amber' | 'red' | 'green' | 'slate' }> = {
  draft: { en: 'Draft', sw: 'Rasimu', tone: 'slate' },
  submitted: { en: 'Submitted', sw: 'Imewasilishwa', tone: 'blue' },
  intake_review: { en: 'Intake Review', sw: 'Inakaguliwa', tone: 'amber' },
  info_requested: { en: 'Action Needed', sw: 'Maelezo Yanahitajika', tone: 'red' },
  admitted: { en: 'Admitted', sw: 'Imekubaliwa', tone: 'blue' },
  rejected: { en: 'Declined / Referred', sw: 'Imekataliwa / Imeelekezwa', tone: 'red' },
  advocate_notified: { en: 'Advocate Notified', sw: 'Wakili Amejulishwa', tone: 'amber' },
  response_received: { en: 'Response Received', sw: 'Majibu Yamepokelewa', tone: 'blue' },
  under_investigation: { en: 'Under Investigation', sw: 'Inachunguzwa', tone: 'amber' },
  hearing: { en: 'Hearing Scheduled', sw: 'Kikao Kimepangwa', tone: 'amber' },
  decision: { en: 'Decision Pending', sw: 'Uamuzi Unasubiriwa', tone: 'amber' },
  decision_issued: { en: 'Decision Issued', sw: 'Uamuzi Umetolewa', tone: 'green' },
  closed: { en: 'Closed', sw: 'Imefungwa', tone: 'slate' },
  appealed: { en: 'Appealed', sw: 'Rufaa Imekatwa', tone: 'red' },
};

export const CATEGORY_LABELS: Record<string, { en: string; sw: string }> = {
  client_funds: { en: 'Withheld Client Funds', sw: 'Fedha za Mteja Zilizozuiliwa' },
  negligence: { en: 'Professional Negligence', sw: 'Uzembe wa Kitaaluma' },
  delay: { en: 'Unreasonable Delay', sw: 'Ucheleweshaji Usio na Sababu' },
  abandonment: { en: 'Abandonment of Brief', sw: 'Kutelekeza Kesi' },
  fees: { en: 'Overcharging / Fee Dispute', sw: 'Ada Kubwa / Mzozo wa Malipo' },
  conflict: { en: 'Conflict of Interest', sw: 'Mgongano wa Maslahi' },
  confidentiality: { en: 'Breach of Confidentiality', sw: 'Uvunjaji wa Siri za Mteja' },
  misleading: { en: 'Misleading / Forgery', sw: 'Udanganyifu / Nyaraka Bandia' },
  conduct: { en: 'Unprofessional Conduct', sw: 'Utovu wa Nidhamu' },
  unclear: { en: 'Unclear / General', sw: 'Maelezo ya Jumla' },
};

export const UI_COPY = {
  en: {
    brand: 'ACC Justice Desk',
    navPublic: 'Overview',
    navTrack: 'Track Case',
    navTransparency: 'Transparency',
    navKnowledge: 'Knowledge',
    navPortals: 'Portals',
    ctaFile: 'File a Complaint',
    ctaWorkspace: 'Open Portal',
    heroKicker: 'Advocates Complaints Commission · Republic of Kenya',
    heroTitle: 'Accountability & fair redress for every legal consumer in Kenya.',
    heroSubtitle:
      'File a complaint against an advocate in English or Kiswahili in under 10 minutes, track every milestone transparently, and follow due process from intake to determination.',
    heroPrimaryCta: 'Start Smart Complaint Wizard',
    heroSecondaryCta: 'Check Eligibility First',
    howItWorksTitle: 'How the Commission Resolves Complaints',
    howItWorksSteps: [
      { step: '01', title: 'Citizen Intake', desc: 'File online in English or Kiswahili. AI structures facts and flags missing documents.' },
      { step: '02', title: '3-Day Screening', desc: 'An Intake Officer reviews jurisdiction, risk priority, and repeat-advocate alerts.' },
      { step: '03', title: 'Formal Notice', desc: 'The respondent advocate receives statutory notice and 14 days to respond with evidence.' },
      { step: '04', title: 'Investigation', desc: 'Case Officers verify ledgers, reconcile contradictions, and log source-cited facts.' },
      { step: '05', title: 'Hearing & Review', desc: 'Commissioners review neutral summaries, similar precedents, and hold hearings.' },
      { step: '06', title: 'Determination', desc: 'Formal written orders issued to both parties with SMS notification and audit trail.' },
    ],
    marySpotlightKicker: 'Citizen Journey Spotlight',
    marySpotlightTitle: 'From withheld land proceeds to prioritized Commission review',
    marySpotlightText:
      'When Mary Wanjiku, a widow in Kiambu, filed her complaint in Kiswahili regarding KES 2.45M in withheld land-sale proceeds, AI intake translated the narrative, extracted amounts and court dates, and flagged both imminent eviction harm and a repeat-advocate alert for immediate officer attention.',
    aiPrincipleBanner:
      'AI assists, humans decide — every AI suggestion is clearly labelled, shows confidence, and requires human review.',
    trackTitle: 'Track Your Complaint',
    trackSubtitle: 'Enter your ACC reference number to receive a one-time 6-digit verification code.',
    eligibilityTitle: 'Mandate & Eligibility Checker',
    eligibilitySubtitle: 'Confirm in 60 seconds whether the ACC is the right statutory body for your concern.',
    transparencyTitle: 'Public Transparency Dashboard',
    transparencySubtitle:
      'Anonymized aggregate metrics on filings, resolution times, and outcomes. Counts below 5 are suppressed to protect privacy.',
    knowledgeTitle: 'Knowledge Centre, FAQs & Forms',
    footerNotice:
      'Synthetic hackathon demonstration dataset — official ACC statutory procedures marked [CONFIRM WITH OFFICIAL ACC SOURCE].',
  },
  sw: {
    brand: 'ACC Justice Desk',
    navPublic: 'Mwanzo',
    navTrack: 'Fuatilia Kesi',
    navTransparency: 'Uwazi wa Umma',
    navKnowledge: 'Mwongozo',
    navPortals: 'Lango la Watumiaji',
    ctaFile: 'Wasilisha Malalamiko',
    ctaWorkspace: 'Fungua Akaunti',
    heroKicker: 'Tume ya Malalamiko ya Mawakili · Jamhuri ya Kenya',
    heroTitle: 'Uwajibikaji na haki ya wazi kwa kila mwananchi anayetumia huduma za kisheria.',
    heroSubtitle:
      'Wasilisha malalamiko dhidi ya wakili kwa Kiswahili au Kiingereza chini ya dakika 10, fuatilia kila hatua kwa uwazi, na ushuhudie mchakato wa haki hadi uamuzi.',
    heroPrimaryCta: 'Anza Fomu ya Malalamiko',
    heroSecondaryCta: 'Kagua Ustahiki Kwanza',
    howItWorksTitle: 'Jinsi Tume Inavyoshughulikia Malalamiko',
    howItWorksSteps: [
      { step: '01', title: 'Uwasilishaji', desc: 'Wasilisha mtandaoni kwa Kiswahili au Kiingereza. AI husaidia kupanga maelezo.' },
      { step: '02', title: 'Uchambuzi (Siku 3)', desc: 'Afisa hukagua mamlaka ya Tume, kiwango cha hatari, na historia ya wakili.' },
      { step: '03', title: 'Ilani kwa Wakili', desc: 'Wakili hupokea ilani rasmi na kupewa siku 14 kujibu kwa maandishi na ushahidi.' },
      { step: '04', title: 'Uchunguzi', desc: 'Maafisa hukagua risiti, vitabu vya fedha, na kuthibitisha ukweli wa nyaraka.' },
      { step: '05', title: 'Kikao na Mapitio', desc: 'Makamishna hupitia muhtasari huru, kesi zilizotangulia, na kusikiliza pande zote.' },
      { step: '06', title: 'Uamuzi Rasmi', desc: 'Maagizo rasmi hutolewa kwa pande zote pamoja na ujumbe wa SMS na kumbukumbu.' },
    ],
    marySpotlightKicker: 'Mfano wa Safari ya Mwananchi',
    marySpotlightTitle: 'Kutoka fedha za ardhi zilizozuiliwa hadi kipaumbele cha Tume',
    marySpotlightText:
      'Mary Wanjiku, mjane kutoka Kiambu, alipowasilisha malalamiko kwa Kiswahili kuhusu KES milioni 2.45 za mauzo ya shamba, mfumo wa AI ulitafsiri maelezo, ukaonyesha tarehe ya mahakama na kiasi cha fedha, na kuweka tahadhari ya kipaumbele kwa afisa wa Tume.',
    aiPrincipleBanner:
      'AI husaidia, binadamu huamua — kila pendekezo la AI huwekwa lebo ya wazi na hukaguliwa na afisa.',
    trackTitle: 'Fuatilia Malalamiko Yako',
    trackSubtitle: 'Weka nambari yako ya kumbukumbu ya ACC ili kupokea nambari ya siri (OTP) ya tarakimu 6.',
    eligibilityTitle: 'Ukaguzi wa Ustahiki wa Malalamiko',
    eligibilitySubtitle: 'Thibitisha kwa sekunde 60 kama Tume ya ACC ndiyo mamlaka sahihi kwa suala lako.',
    transparencyTitle: 'Dashibodi ya Uwazi wa Umma',
    transparencySubtitle:
      'Takwimu za jumla zisizo na majina kuhusu malalamiko, muda wa utatuzi, na matokeo. Idadi chini ya 5 hufichwa kulinda faragha.',
    knowledgeTitle: 'Kituo cha Maarifa, Maswali na Fomu',
    footerNotice:
      'Data ya majaribio ya maonyesho — taratibu rasmi za kisheria zimewekwa alama [CONFIRM WITH OFFICIAL ACC SOURCE].',
  },
};
