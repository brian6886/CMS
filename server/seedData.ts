import type {
  AdvocateRecord,
  AuditLogEntry,
  BenchmarkCase,
  CaseAiOutputRecord,
  CaseRecord,
  CaseStatus,
  ComplaintCategory,
  KbPassage,
  LetterTemplate,
  SlaRule,
  SmsLogEntry,
  UrgencyFlag,
  UserRecord,
} from '../src/types/acc.ts';
import { appendAuditEntry, encryptSensitiveField, hashPassword } from './security.ts';
import { calculateRiskScore, computeSlaDueAt } from './workflow.ts';

export interface DatabaseState {
  users: UserRecord[];
  advocates: AdvocateRecord[];
  cases: CaseRecord[];
  aiOutputs: CaseAiOutputRecord[];
  auditLog: AuditLogEntry[];
  slaRules: SlaRule[];
  templates: LetterTemplate[];
  kbPassages: KbPassage[];
  smsLogs: SmsLogEntry[];
  otps: Record<string, { codeHash: string; rawDemoCode: string; expiresAt: number; attempts: number }>;
  benchmarkCases: BenchmarkCase[];
  nextCaseSeq: number;
}

const COUNTIES = [
  'Nairobi', 'Kiambu', 'Mombasa', 'Kisumu', 'Nakuru', 'Uasin Gishu',
  'Machakos', 'Kilifi', 'Nyeri', 'Kakamega', 'Kajiado', 'Meru',
];

const CATEGORIES: ComplaintCategory[] = [
  'client_funds',
  'negligence',
  'delay',
  'abandonment',
  'fees',
  'conflict',
  'confidentiality',
  'misleading',
  'conduct',
];

function buildUsers(): UserRecord[] {
  const demoPassHash = hashPassword('demo1234');
  const now = new Date('2026-09-01T08:00:00.000Z').toISOString();
  return [
    {
      id: 'usr_complainant_mary',
      name: 'Mary Wanjiku Mwangi',
      email: 'mary.wanjiku@example.ke',
      phone: '+254712345001',
      role: 'complainant',
      passwordHash: demoPassHash,
      nationalIdEncrypted: encryptSensitiveField('24891023'),
      preferredLang: 'sw',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_complainant_peter',
      name: 'Peter Omondi Otieno',
      email: 'peter.omondi@example.ke',
      phone: '+254722100402',
      role: 'complainant',
      passwordHash: demoPassHash,
      nationalIdEncrypted: encryptSensitiveField('30114588'),
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_advocate_kamau',
      name: 'Adv. Kamau Njoroge',
      email: 'adv.kamau@example.ke',
      phone: '+254733200101',
      role: 'advocate',
      advocatePcNumber: 'P105/08412/14',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_intake_1',
      name: 'Amina Hassan Mohamed',
      email: 'intake@acc.go.ke',
      phone: '+254720555101',
      role: 'intake_officer',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_officer_1',
      name: 'Brian Kiprop Bett',
      email: 'officer@acc.go.ke',
      phone: '+254720555102',
      role: 'case_officer',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_commissioner_1',
      name: 'Comm. Grace Nyambura Karanja',
      email: 'commissioner@acc.go.ke',
      phone: '+254720555103',
      role: 'commissioner',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_supervisor_1',
      name: 'David Mutua Musyoka',
      email: 'supervisor@acc.go.ke',
      phone: '+254720555104',
      role: 'supervisor',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_admin_1',
      name: 'Faith Chebet Ruto',
      email: 'admin@acc.go.ke',
      phone: '+254720555105',
      role: 'admin',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
    {
      id: 'usr_auditor_1',
      name: 'Samuel Barasa Wekesa',
      email: 'auditor@acc.go.ke',
      phone: '+254720555106',
      role: 'auditor',
      passwordHash: demoPassHash,
      preferredLang: 'en',
      active: true,
      createdAt: now,
    },
  ];
}

function buildAdvocates(): AdvocateRecord[] {
  const firstNames = [
    'Kamau', 'Ochieng', 'Muthoni', 'Kipchoge', 'Wanjala', 'Naliaka', 'Mutiso', 'Halima',
    'Githinji', 'Achieng', 'Karanja', 'Cheruiyot', 'Mbithi', 'Salim', 'Wambui', 'Omwenga',
    'Ngugi', 'Auma', 'Mwangi', 'Korir',
  ];
  const lastNames = [
    'Njoroge', 'Otieno', 'Kariuki', 'Rono', 'Simiyu', 'Barasa', 'Ndungu', 'Omar',
    'Maina', 'Odhiambo', 'Macharia', 'Sang', 'Kyalo', 'Bakar', 'Gathoni', 'Mokaya',
    'Kiboi', 'Onyango', 'Chege', 'Langat',
  ];
  const firms = [
    'Njoroge & Associates Advocates',
    'Otieno Lex Chambers',
    'Kariuki & Co. Advocates',
    'Rift Valley Law Practice',
    'Amani Legal Consultants',
    'Savannah Chambers LLP',
    'Mombasa Coastal Advocates',
    'Highlands Law Partners',
    'Central Meridian Advocates',
    'Uhuru Avenue Law Chambers',
  ];

  const list: AdvocateRecord[] = [];
  for (let i = 0; i < 40; i++) {
    const fn = firstNames[i % firstNames.length];
    const ln = lastNames[i % lastNames.length];
    const yr = 10 + (i % 15);
    const num = String(8412 + i * 37).padStart(5, '0');
    list.push({
      id: `adv_${i + 1}`,
      name: `Adv. ${fn} ${ln}`,
      pcNumber: `P105/${num}/${yr}`,
      firm: firms[i % firms.length],
      county: COUNTIES[i % COUNTIES.length],
      email: `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@law.example.ke`,
      phone: `+2547${String(10000000 + i * 123457).slice(0, 8)}`,
      status: i === 18 ? 'Suspended' : i === 33 ? 'Inactive' : 'Active',
      admittedYear: 2000 + yr,
    });
  }
  return list;
}

const DEFAULT_SLA_RULES: SlaRule[] = [
  { stage: 'intake_review', label: 'Intake Review Screening', days: 3, escalateTo: 'supervisor' },
  { stage: 'advocate_response', label: 'Advocate Statutory Response', days: 14, escalateTo: 'supervisor' },
  { stage: 'info_requested', label: 'Complainant Further Information', days: 7, escalateTo: 'supervisor' },
  { stage: 'appeal_window', label: 'Post-Decision Appeal Window', days: 30, escalateTo: 'commissioner' },
];

const DEFAULT_TEMPLATES: LetterTemplate[] = [
  {
    id: 'tpl_ack',
    name: 'Complaint Acknowledgement Letter',
    type: 'acknowledgement',
    subject: 'Acknowledgement of Complaint — Ref {{REFERENCE}}',
    body: `ADVOCATES COMPLAINTS COMMISSION (ACC)\n[CONFIRM WITH OFFICIAL ACC SOURCE — STATUTORY HEADER]\n\nDate: {{DATE}}\nOur Ref: {{REFERENCE}}\n\nDear {{COMPLAINANT_NAME}},\n\nWe acknowledge receipt of your complaint dated {{DATE}} concerning {{ADVOCATE_NAME}} ({{ADVOCATE_PC}}) of {{ADVOCATE_FIRM}}, categorized preliminarily under {{CATEGORY}}.\n\nYour matter has been assigned reference number {{REFERENCE}}. Please quote this reference in all future correspondence or when tracking your case online.\n\nYours faithfully,\nCommission Secretary / Intake Officer\nAdvocates Complaints Commission`,
    updatedAt: '2026-10-01T09:00:00.000Z',
  },
  {
    id: 'tpl_info',
    name: 'Request for Further Information',
    type: 'info_request',
    subject: 'Request for Additional Particulars — Ref {{REFERENCE}}',
    body: `ADVOCATES COMPLAINTS COMMISSION (ACC)\n\nDate: {{DATE}}\nOur Ref: {{REFERENCE}}\n\nDear {{COMPLAINANT_NAME}},\n\nFollowing preliminary review of your complaint against {{ADVOCATE_NAME}}, the Commission requires clarification or supporting documents on the following items by {{DUE_DATE}}:\n\n1. Copy of the signed engagement letter or fee agreement.\n2. Proof of payment (M-Pesa confirmation message, bank slip, or official receipt) for {{AMOUNT_KES}}.\n\nPlease upload these documents via your Justice Desk portal.\n\nYours faithfully,\nIntake Unit — Advocates Complaints Commission`,
    updatedAt: '2026-10-01T09:00:00.000Z',
  },
  {
    id: 'tpl_notice',
    name: 'Formal Notice of Complaint to Advocate',
    type: 'advocate_notice',
    subject: 'STATUTORY NOTICE TO SHOW CAUSE / RESPOND — Ref {{REFERENCE}}',
    body: `ADVOCATES COMPLAINTS COMMISSION (ACC)\n[CONFIRM WITH OFFICIAL ACC SOURCE — ADVOCATES ACT CAP 16 SECTION 53 NOTICE]\n\nDate: {{DATE}}\nOur Ref: {{REFERENCE}}\n\nTo: {{ADVOCATE_NAME}} (Practising Certificate: {{ADVOCATE_PC}})\nFirm: {{ADVOCATE_FIRM}}\n\nTAKE NOTICE that a formal complaint has been lodged against you by {{COMPLAINANT_NAME}} under the category of {{CATEGORY}} (claimed sum: {{AMOUNT_KES}}).\n\nSummary of Allegation:\n{{SUMMARY}}\n\nYou are hereby required to submit a written response together with all relevant client ledger records and correspondence through the ACC Advocate Portal on or before {{DUE_DATE}}.\n\nYours faithfully,\nCase Officer\nAdvocates Complaints Commission`,
    updatedAt: '2026-10-01T09:00:00.000Z',
  },
  {
    id: 'tpl_hearing',
    name: 'Notice of Commission Hearing',
    type: 'hearing_notice',
    subject: 'Notice of Hearing — Ref {{REFERENCE}}',
    body: `ADVOCATES COMPLAINTS COMMISSION (ACC)\n\nDate: {{DATE}}\nOur Ref: {{REFERENCE}}\n\nTo: {{COMPLAINANT_NAME}} & {{ADVOCATE_NAME}}\n\nTAKE NOTICE that the above matter is scheduled for hearing before the Commission Panel. Please ensure all original documents and witness particulars are ready on the scheduled date.\n\nYours faithfully,\nCommission Secretariat`,
    updatedAt: '2026-10-01T09:00:00.000Z',
  },
  {
    id: 'tpl_decision',
    name: 'Commission Determination & Orders Letter',
    type: 'decision_letter',
    subject: 'Determination of Complaint — Ref {{REFERENCE}}',
    body: `ADVOCATES COMPLAINTS COMMISSION (ACC)\n\nDate: {{DATE}}\nOur Ref: {{REFERENCE}}\n\nIn the matter between {{COMPLAINANT_NAME}} (Complainant) and {{ADVOCATE_NAME}} ({{ADVOCATE_PC}}, Respondent).\n\nHaving reviewed the complaint, the respondent advocate's written submissions, documentary exhibits, and the investigation record, the Commission makes its formal determination as set out below.\n\n[TO BE CONFIRMED BY OFFICER: Insert approved finding, restitution/disciplinary orders, and 30-day appeal rights.]\n\nApproved by Commissioner\nAdvocates Complaints Commission`,
    updatedAt: '2026-10-01T09:00:00.000Z',
  },
];

const DEFAULT_KB_PASSAGES: KbPassage[] = [
  {
    id: 'kb_mandate',
    title: 'ACC Mandate & Scope',
    titleSw: 'Mamlaka na Wajibu wa Tume ya ACC',
    category: 'General',
    content:
      '[CONFIRM WITH OFFICIAL ACC SOURCE] The Advocates Complaints Commission (ACC) investigates complaints of professional misconduct against advocates admitted to the Roll of Advocates in Kenya, including failure to account for client funds, professional negligence, unreasonable delay, and conflict of interest. The ACC cannot overturn a court judgment or give private legal representation.',
    contentSw:
      '[THIBITISHA NA CHANZO RASMI CHA ACC] Tume ya Malalamiko ya Mawakili (ACC) huchunguza malalamiko ya utovu wa nidhamu wa kitaaluma dhidi ya mawakili waliosajiliwa nchini Kenya, kama vile kutokabidhi fedha za mteja, uzembe wa kitaaluma, na ucheleweshaji usio na sababu. ACC haiwezi kubatilisha uamuzi wa mahakama.',
    placeholderNotice: true,
  },
  {
    id: 'kb_how_to_file',
    title: 'How to File a Complaint',
    titleSw: 'Jinsi ya Kuwasilisha Malalamiko',
    category: 'Filing',
    content:
      'Filing a complaint at the ACC is free of charge. Use the 7-step Smart Complaint Wizard in English or Kiswahili. You will need the advocate’s name or firm, a plain description of what happened, and any supporting documents such as an engagement letter, fee note, or M-Pesa/bank receipts.',
    contentSw:
      'Kuwasilisha malalamiko katika ACC ni bure kabisa. Tumia fomu ya hatua 7 kwa Kiingereza au Kiswahili. Utahitaji jina la wakili au kampuni yake, maelezo ya kilichotokea, na ushahidi wowote kama barua ya makubaliano au risiti za M-Pesa.',
  },
  {
    id: 'kb_timelines',
    title: 'Standard Processing Timelines (SLAs)',
    titleSw: 'Muda wa Kawaida wa Kushughulikia Kesi',
    category: 'Process',
    content:
      '[CONFIRM WITH OFFICIAL ACC SOURCE] Initial intake screening takes up to 3 working days. Once admitted, the respondent advocate has 14 days to submit a formal written response. If further information is requested from a complainant, they are given 7 days to reply. Complex matters proceed to investigation and Commission determination.',
    contentSw:
      '[THIBITISHA NA CHANZO RASMI CHA ACC] Uchambuzi wa awali huchukua hadi siku 3 za kazi. Wakili anapopewa ilani rasmi, ana siku 14 kuwasilisha majibu yake kwa maandishi. Mlalamishi akihitajika kuongeza maelezo, hupewa siku 7.',
    placeholderNotice: true,
  },
  {
    id: 'kb_client_funds',
    title: 'Withheld Client Funds & Land Sale Proceeds',
    titleSw: 'Fedha za Mteja Zilizozuiliwa na Mauzo ya Ardhi',
    category: 'Categories',
    content:
      'When an advocate receives purchase price monies, decretal sums, or succession proceeds on your behalf, they must account for and remit those funds promptly. Complaints involving withheld client funds receive priority risk flagging.',
    contentSw:
      'Wakili anapopokea fedha za mauzo ya ardhi, fidia ya mahakama, au mirathi kwa niaba yako, ni lazima akukabidhi fedha hizo kwa uwazi. Malalamiko ya fedha za mteja hupewa kipaumbele cha juu.',
  },
  {
    id: 'kb_privacy',
    title: 'Data Protection & Confidentiality',
    titleSw: 'Ulinzi wa Data na Faragha',
    category: 'Privacy',
    content:
      'ACC Justice Desk aligns with the Kenya Data Protection Act, 2019. Your National ID is encrypted at rest, internal investigation notes are hidden from external parties, and public transparency statistics suppress any county/category count below 5.',
    contentSw:
      'Mfumo wa ACC Justice Desk unazingatia Sheria ya Ulinzi wa Data ya Kenya ya 2019. Nambari yako ya kitambulisho huhifadhiwa kwa usimbaji fiche, na takwimu za umma huficha idadi yoyote iliyo chini ya 5.',
  },
];

const SYNTHETIC_TEMPLATES_BY_CAT: Record<
  ComplaintCategory,
  { en: string[]; sw: string[]; mixed: string[]; amtRange: [number, number] }
> = {
  client_funds: {
    en: [
      'I instructed {ADV} to act in the sale of my plot in {COUNTY}. The buyer paid KES {AMT} into the firm client account six months ago, yet the advocate has failed to remit my proceeds despite repeated demands.',
      'Following a motor accident compensation judgment, the insurer settled KES {AMT} through {FIRM}. The advocate has withheld the payout for eight months and stopped answering calls.',
    ],
    sw: [
      'Wakili {ADV} alipokea pesa za mauzo ya shamba letu katika kaunti ya {COUNTY} kiasi cha KES {AMT}, lakini kwa miezi saba amekataa kutupatia fedha zetu.',
      'Nilishinda kesi ya fidia na bima ililipa KES {AMT} kupitia {FIRM}. Wakili amezuia pesa hizo bila maelezo.',
    ],
    mixed: [
      'My advocate {ADV} received KES {AMT} ya land sale huko {COUNTY} since March lakini amekataa kurelease client funds zangu.',
    ],
    amtRange: [250000, 3800000],
  },
  negligence: {
    en: [
      'Due to {ADV} failing to file the defence within the statutory period, an ex-parte judgment of KES {AMT} was entered against me without my knowledge.',
      '{FIRM} registered a land transfer with an erroneous title number and ignored rectification notices for over a year.',
    ],
    sw: [
      'Wakili {ADV} alikosa kuwasilisha utetezi mahakamani kwa wakati na kusababisha hukumu ya KES {AMT} kutolewa dhidi yangu.',
    ],
    mixed: [
      '{ADV} alisahau kufile appeal before deadline ikapita na sasa auctioneers wanadai KES {AMT}.',
    ],
    amtRange: [120000, 1900000],
  },
  delay: {
    en: [
      'I paid a deposit of KES {AMT} to {ADV} 18 months ago to process letters of administration for our late father’s estate in {COUNTY}, and no grant application has been filed.',
      'My conveyancing matter at {FIRM} has stalled for 14 months with zero written updates despite full payment of stamp duty.',
    ],
    sw: [
      'Nimelipa KES {AMT} kwa {ADV} ili ashughulikie kesi ya mirathi katika kaunti ya {COUNTY} lakini miezi kumi na minane imepita bila hatua yoyote.',
    ],
    mixed: [
      'Kesi yangu ya succession na {FIRM} imedelay kwa mwaka mmoja na nusu after kulipa KES {AMT}.',
    ],
    amtRange: [45000, 450000],
  },
  abandonment: {
    en: [
      'After receiving legal fees of KES {AMT}, {ADV} failed to attend three consecutive court mentions in {COUNTY} and closed their chambers without notice.',
    ],
    sw: [
      'Baada ya kulipwa ada ya KES {AMT}, wakili {ADV} alipotea na hakufika mahakamani mara tatu mfululizo.',
    ],
    mixed: [
      '{ADV} alichukua retainer ya KES {AMT} then akaacha kuingia kortini na simu hazishiki.',
    ],
    amtRange: [30000, 300000],
  },
  fees: {
    en: [
      '{ADV} deducted an arbitrary 35% fee amounting to KES {AMT} from my settlement without any written fee agreement or taxed bill of costs.',
    ],
    sw: [
      'Wakili {ADV} alikata ada kubwa ya KES {AMT} bila makubaliano ya maandishi wala risiti rasmi.',
    ],
    mixed: [
      '{FIRM} walicharge extra fees za KES {AMT} bila itemized bill au agreement.',
    ],
    amtRange: [50000, 800000],
  },
  conflict: {
    en: [
      '{ADV} previously represented our family company in {COUNTY} and is now acting for the opposing purchaser in the exact same boundary dispute.',
    ],
    sw: [
      'Wakili {ADV} alikuwa mwakilishi wetu awali lakini sasa anamtetea mlalamikiwa katika mzozo uleule wa ardhi.',
    ],
    mixed: [
      '{ADV} alikua lawyer wetu kwa contract hii sasa anarepresent opponent upande mwingine.',
    ],
    amtRange: [0, 500000],
  },
  confidentiality: {
    en: [
      '{ADV} shared confidential financial disclosures from my matrimonial matter with third parties outside court proceedings.',
    ],
    sw: [
      'Wakili {ADV} alifichua taarifa za siri za familia yangu kwa watu wasiohusika na kesi.',
    ],
    mixed: [
      '{ADV} alileak confidential documents zangu kwa mtu wa nje bila ruhusa.',
    ],
    amtRange: [0, 100000],
  },
  misleading: {
    en: [
      '{ADV} sent me a purported court order and assured me the title deed was ready in {COUNTY}, only for the registry to confirm no transfer was ever lodged.',
    ],
    sw: [
      'Wakili {ADV} alinipa barua bandia ya mahakama akinidanganya kesi imekwisha ilhali haikuwahi kusikilizwa.',
    ],
    mixed: [
      '{ADV} alinishow fake court order akisema title iko ready kumbe hakuna kitu ilifanywa.',
    ],
    amtRange: [80000, 1200000],
  },
  conduct: {
    en: [
      'During a client meeting in {COUNTY}, {ADV} used threatening language and refused to return my original title deed unless I withdrew my request for an accounting.',
    ],
    sw: [
      'Wakili {ADV} alinitolea vitisho ofisini kwake na kukataa kunirudishia hati miliki yangu ya asili.',
    ],
    mixed: [
      '{ADV} alinitreat na vitisho na kukataa kurudisha original title deed yangu.',
    ],
    amtRange: [0, 200000],
  },
  unclear: {
    en: ['General inquiry regarding advocate conduct.'],
    sw: ['Malalamiko ya jumla kuhusu wakili.'],
    mixed: ['Shida na lawyer wangu.'],
    amtRange: [0, 0],
  },
};

export function createInitialDatabase(): DatabaseState {
  const users = buildUsers();
  const advocates = buildAdvocates();
  const auditLog: AuditLogEntry[] = [];
  const smsLogs: SmsLogEntry[] = [];
  const cases: CaseRecord[] = [];
  const aiOutputs: CaseAiOutputRecord[] = [];
  const benchmarkCases: BenchmarkCase[] = [];

  // 1. Create Showcase Case #1: Mary Wanjiku (Kiswahili widow land-sale proceeds case)
  const maryCreated = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const maryAdv = advocates[0]; // Adv. Kamau Njoroge (repeat advocate)
  const maryCase: CaseRecord = {
    id: 'case_mary_001',
    reference: 'ACC-2026-000142',
    complainantId: 'usr_complainant_mary',
    complainantName: 'Mary Wanjiku Mwangi',
    complainantPhone: '+254712345001',
    complainantEmail: 'mary.wanjiku@example.ke',
    preferredLang: 'sw',
    contactChannel: 'sms',
    vulnerableFlag: true,
    advocateId: maryAdv.id,
    advocateName: maryAdv.name,
    advocatePcNumber: maryAdv.pcNumber,
    advocateFirm: maryAdv.firm,
    county: 'Kiambu',
    category: 'client_funds',
    status: 'intake_review',
    narrative:
      'Mimi ni mjane kutoka Kiambu. Mnamo tarehe 14 Aprili 2026, nilimpa Wakili Kamau Njoroge wa Njoroge & Associates mamlaka ya kuuza kipande changu cha ardhi (Kiambu/Ruiru/8841). Mnunuzi alilipa KES 2,450,000 moja kwa moja kwenye akaunti ya mteja ya wakili tarehe 20 Mei 2026. Hadi leo wakili huyo hajaniwasilisha fedha hizo na amekuwa akiahirisha mikutano huku mnunuzi akitishia kunifukuza. Kuna tarehe ya mahakama wiki ijayo ELC E114/2026.',
    narrativeEn:
      'I am a widow from Kiambu. On 14 April 2026, I instructed Advocate Kamau Njoroge of Njoroge & Associates to handle the sale of my land parcel (Kiambu/Ruiru/8841). The buyer paid KES 2,450,000 directly into the advocate’s client account on 20 May 2026. To date, the advocate has not remitted my proceeds, keeps postponing meetings, and the buyer is threatening eviction. There is an imminent court mention next week in ELC E114/2026.',
    remediesSought: ['Refund of client funds', 'Disciplinary referral'],
    amountKes: 2450000,
    urgencyFlags: ['client_money_at_risk', 'court_deadline_imminent', 'vulnerable_complainant', 'ongoing_harm'],
    completeness: 94,
    priority: 'High',
    riskScore: 100,
    riskBreakdown: [],
    assignedToId: 'usr_intake_1',
    assignedToName: 'Amina Hassan Mohamed',
    dueAt: computeSlaDueAt('intake_review', DEFAULT_SLA_RULES),
    slaBreached: false,
    createdAt: maryCreated,
    updatedAt: maryCreated,
    intakeAi: {
      category: 'client_funds',
      categoryConfidence: 0.96,
      urgencyFlags: ['client_money_at_risk', 'court_deadline_imminent', 'vulnerable_complainant', 'ongoing_harm'],
      entities: {
        advocateName: 'Kamau Njoroge',
        firm: 'Njoroge & Associates',
        amountKes: 2450000,
        dates: ['2026-04-14', '2026-05-20'],
        courtCaseNumbers: ['ELC E114/2026'],
        locations: ['Kiambu', 'Ruiru'],
      },
      englishTranslation:
        'I am a widow from Kiambu. On 14 April 2026, I instructed Advocate Kamau Njoroge of Njoroge & Associates to sell my land parcel Kiambu/Ruiru/8841. The buyer paid KES 2,450,000 into the advocate client account on 20 May 2026. To date the advocate has withheld the proceeds while an eviction threat and court date ELC E114/2026 are pending.',
      missingInformation: ['Bank/RTGS deposit slip confirmation from buyer'],
      followUpQuestions: ['Je, una nakala ya risiti ya benki au M-Pesa kutoka kwa mnunuzi?'],
      completenessScore: 94,
      model: 'gemini-4-hydrogen',
      promptVersion: 'acc-v1.2',
      fallbackUsed: false,
    },
    summaryAi: {
      summary:
        'Complainant Mary Wanjiku Mwangi (a widow in Kiambu) alleges that Advocate Kamau Njoroge received KES 2,450,000 in land sale proceeds for parcel Kiambu/Ruiru/8841 on 20 May 2026 and has failed to remit the funds despite repeated requests. An eviction threat and pending ELC E114/2026 mention create urgent prejudice.',
      allegations: [
        { point: 'Buyer remitted KES 2,450,000 to advocate client account on 20 May 2026.', source: '[narrative]' },
        { point: 'Signed sale engagement instruction dated 14 April 2026 confirms agency mandate.', source: '[doc:doc_mary_1]' },
        { point: 'M-Pesa deposit trace shows KES 250,000 initial booking fee acknowledged.', source: '[doc:doc_mary_2]' },
      ],
      advocateDefences: [],
      chronology: [
        { date: '2026-04-14', event: 'Engagement letter executed for sale of Kiambu/Ruiru/8841.', source: '[doc:doc_mary_1]' },
        { date: '2026-05-20', event: 'Purchase balance of KES 2,450,000 reportedly paid into client account.', source: '[narrative]' },
      ],
      contradictions: [],
      keyAmountsKes: [
        { label: 'Land Sale Proceeds Withheld', amount: 2450000 },
        { label: 'Initial M-Pesa Legal Fee Paid', amount: 45000 },
      ],
      suggestedNextSteps: [
        'Admit complaint immediately and issue statutory 14-day Notice to Show Cause to Adv. Kamau Njoroge.',
        'Request certified client account bank statement for May–November 2026.',
      ],
      model: 'gemini-4-hydrogen',
      promptVersion: 'acc-v1.2',
    },
    advocateResponse: null,
    extensionRequests: [],
    documents: [
      {
        id: 'doc_mary_1',
        caseId: 'case_mary_001',
        title: 'Signed Engagement Letter (Synthetic Sample)',
        fileName: 'engagement_letter_ruiru_8841.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 184320,
        uploadedBy: 'Mary Wanjiku Mwangi',
        uploadedByRole: 'complainant',
        shareableWithAdvocate: true,
        visibility: 'all',
        scanStatus: 'clean',
        ocrText:
          'SYNTHETIC SAMPLE ENGAGEMENT LETTER — 14 April 2026. Client: Mary Wanjiku Mwangi. Advocate: Kamau Njoroge, Njoroge & Associates. Matter: Sale of LR Kiambu/Ruiru/8841 for KES 2,450,000. Agreed legal fee: KES 45,000.',
        version: 1,
        createdAt: maryCreated,
      },
      {
        id: 'doc_mary_2',
        caseId: 'case_mary_001',
        title: 'M-Pesa Fee Payment Statement (Synthetic Sample)',
        fileName: 'mpesa_statement_mary_wanjiku.png',
        mimeType: 'image/png',
        sizeBytes: 94210,
        uploadedBy: 'Mary Wanjiku Mwangi',
        uploadedByRole: 'complainant',
        shareableWithAdvocate: true,
        visibility: 'all',
        scanStatus: 'clean',
        ocrText:
          'SYNTHETIC M-PESA CONFIRMATION: UGT48291KL Confirmed. Ksh45,000.00 paid to Njoroge & Associates Advocates on 14/04/2026 at 11:22 AM.',
        version: 1,
        createdAt: maryCreated,
      },
    ],
    events: [
      {
        id: 'evt_mary_1',
        caseId: 'case_mary_001',
        timestamp: maryCreated,
        actorId: 'usr_complainant_mary',
        actorName: 'Mary Wanjiku Mwangi',
        actorRole: 'complainant',
        type: 'status_change',
        summary: 'Complaint submitted via Smart Wizard (Kiswahili) — Ref ACC-2026-000142',
        visibility: 'all',
      },
      {
        id: 'evt_mary_2',
        caseId: 'case_mary_001',
        timestamp: maryCreated,
        actorId: 'usr_intake_1',
        actorName: 'Amina Hassan Mohamed',
        actorRole: 'intake_officer',
        type: 'status_change',
        summary: 'Routed to Intake Review queue (3-day SLA started)',
        visibility: 'all',
      },
    ],
    messages: [
      {
        id: 'msg_mary_1',
        caseId: 'case_mary_001',
        senderId: 'usr_complainant_mary',
        senderName: 'Mary Wanjiku Mwangi',
        senderRole: 'complainant',
        recipientSide: 'staff',
        body: 'Tafadhali nisaidieni haraka, mnunuzi anatishia kufika shambani wiki ijayo.',
        createdAt: maryCreated,
      },
    ],
    tasks: [
      {
        id: 'tsk_mary_1',
        caseId: 'case_mary_001',
        title: 'Verify buyer RTGS payment confirmation and repeat-advocate history',
        assigneeId: 'usr_intake_1',
        assigneeName: 'Amina Hassan Mohamed',
        dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        completed: false,
        createdAt: maryCreated,
      },
    ],
    facts: [
      {
        id: 'fct_mary_1',
        caseId: 'case_mary_001',
        who: 'Adv. Kamau Njoroge',
        what: 'Executed conveyancing retainer for Kiambu/Ruiru/8841',
        when: '2026-04-14',
        amountKes: 45000,
        sourceDoc: 'doc_mary_1',
      },
      {
        id: 'fct_mary_2',
        caseId: 'case_mary_001',
        who: 'Njoroge & Associates Client Account',
        what: 'Purchase proceeds deposited by buyer; remittance outstanding',
        when: '2026-05-20',
        amountKes: 2450000,
        sourceDoc: 'narrative',
      },
    ],
    hearings: [],
    decision: null,
  };
  cases.push(maryCase);

  // Add a near-duplicate / repeat-advocate history against Adv. Kamau Njoroge (index 0), Adv. Ochieng Otieno (index 1), Adv. Muthoni Kariuki (index 2)
  const activeStatuses: CaseStatus[] = [
    'submitted',
    'intake_review',
    'info_requested',
    'admitted',
    'advocate_notified',
    'response_received',
    'under_investigation',
    'hearing',
    'decision',
    'decision_issued',
    'appealed',
  ];

  // Generate 49 active/in-flight synthetic cases + 100 closed precedent cases = 150 total!
  for (let i = 2; i <= 150; i++) {
    const isClosed = i > 50;
    const cat = CATEGORIES[(i - 2) % CATEGORIES.length];
    const tplGroup = SYNTHETIC_TEMPLATES_BY_CAT[cat];
    const langRoll = i % 10;
    const lang: 'en' | 'sw' | 'mixed' = langRoll < 6 ? 'en' : langRoll < 9 ? 'sw' : 'mixed';
    const langCode: 'en' | 'sw' = lang === 'sw' ? 'sw' : 'en';

    // Concentrate repeat complaints on advocates 0, 1, 2 for realistic pattern detection
    const advIdx =
      i <= 6 ? 0 : i <= 11 ? 1 : i <= 16 ? 2 : (i * 7) % advocates.length;
    const adv = advocates[advIdx];
    const county = COUNTIES[(i * 3) % COUNTIES.length];
    const amtMin = tplGroup.amtRange[0];
    const amtMax = tplGroup.amtRange[1];
    const amountKes =
      amtMax > 0 ? Math.round((amtMin + ((i * 9301) % (amtMax - amtMin + 1))) / 1000) * 1000 : null;

    const templates = tplGroup[lang];
    const rawTpl = templates[i % templates.length];
    const narrative = rawTpl
      .replace(/\{ADV\}/g, adv.name)
      .replace(/\{FIRM\}/g, adv.firm)
      .replace(/\{COUNTY\}/g, county)
      .replace(/\{AMT\}/g, amountKes ? amountKes.toLocaleString() : '0');

    const enTpl = tplGroup.en[i % tplGroup.en.length];
    const narrativeEn =
      lang === 'en'
        ? narrative
        : enTpl
            .replace(/\{ADV\}/g, adv.name)
            .replace(/\{FIRM\}/g, adv.firm)
            .replace(/\{COUNTY\}/g, county)
            .replace(/\{AMT\}/g, amountKes ? amountKes.toLocaleString() : '0');

    const daysAgo = isClosed ? 35 + ((i * 5) % 280) : (i % 38);
    const createdAt = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
    const status: CaseStatus = isClosed ? 'closed' : activeStatuses[i % activeStatuses.length];
    const closedAt = isClosed
      ? new Date(new Date(createdAt).getTime() + (22 + (i % 65)) * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const flags: UrgencyFlag[] = [];
    if (cat === 'client_funds') flags.push('client_money_at_risk');
    if (i % 7 === 0) flags.push('court_deadline_imminent');
    if (i % 9 === 0) flags.push('vulnerable_complainant');
    if (i % 5 === 0) flags.push('ongoing_harm');

    const findingOptions: ('substantiated' | 'partly_substantiated' | 'unsubstantiated')[] = [
      'substantiated',
      'partly_substantiated',
      'unsubstantiated',
    ];
    const finding = findingOptions[i % 3];

    const c: CaseRecord = {
      id: `case_syn_${i}`,
      reference: `ACC-2026-${String(i + 141).padStart(6, '0')}`,
      complainantId: i % 4 === 0 ? 'usr_complainant_peter' : i === 3 ? 'usr_complainant_mary' : `usr_syn_${i}`,
      complainantName:
        i % 4 === 0
          ? 'Peter Omondi Otieno'
          : i === 3
          ? 'Mary Wanjiku Mwangi'
          : `Citizen Complainant ${i}`,
      complainantPhone: `+2547${String(20000000 + i).slice(0, 8)}`,
      complainantEmail: `citizen${i}@example.ke`,
      preferredLang: langCode,
      contactChannel: 'sms',
      vulnerableFlag: flags.includes('vulnerable_complainant'),
      advocateId: adv.id,
      advocateName: adv.name,
      advocatePcNumber: adv.pcNumber,
      advocateFirm: adv.firm,
      county,
      category: cat,
      status,
      narrative,
      narrativeEn,
      remediesSought:
        cat === 'client_funds' || cat === 'fees'
          ? ['Refund of client funds', 'Formal explanation']
          : ['Formal explanation', 'Disciplinary referral'],
      amountKes,
      urgencyFlags: flags,
      completeness: 68 + (i % 28),
      priority: 'Medium',
      riskScore: 0,
      riskBreakdown: [],
      assignedToId: status === 'submitted' ? null : i % 2 === 0 ? 'usr_officer_1' : 'usr_intake_1',
      assignedToName: status === 'submitted' ? null : i % 2 === 0 ? 'Brian Kiprop Bett' : 'Amina Hassan Mohamed',
      dueAt: isClosed ? null : computeSlaDueAt(status, DEFAULT_SLA_RULES, new Date(createdAt)),
      slaBreached: !isClosed && daysAgo > 16 && (status === 'advocate_notified' || status === 'intake_review'),
      createdAt,
      updatedAt: closedAt || createdAt,
      closedAt,
      advocateResponse:
        ['response_received', 'under_investigation', 'hearing', 'decision', 'decision_issued', 'closed'].includes(status)
          ? {
              id: `resp_${i}`,
              caseId: `case_syn_${i}`,
              advocateId: adv.id,
              advocateName: adv.name,
              plea: i % 3 === 0 ? 'partially_admit' : i % 2 === 0 ? 'deny' : 'admit',
              narrative: `Formal written response from ${adv.firm}: We acknowledge instructions in this matter and submit reconciliation records showing statutory disbursements and correspondence with the client.`,
              proposedSettlement: cat === 'client_funds' ? 'Installment remittance schedule within 21 days.' : undefined,
              submittedAt: new Date(new Date(createdAt).getTime() + 8 * 24 * 60 * 60 * 1000).toISOString(),
            }
          : null,
      extensionRequests:
        status === 'advocate_notified' && i % 2 === 0
          ? [
              {
                id: `ext_${i}`,
                caseId: `case_syn_${i}`,
                requestedDays: 7,
                reason: 'Awaiting archived bank ledger statements from branch.',
                status: 'pending',
                requestedAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
              },
            ]
          : [],
      documents: [
        {
          id: `doc_syn_${i}`,
          caseId: `case_syn_${i}`,
          title: 'Client Instruction / Payment Record (Synthetic)',
          fileName: `record_${i}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 120400,
          uploadedBy: `Citizen Complainant ${i}`,
          uploadedByRole: 'complainant',
          shareableWithAdvocate: true,
          visibility: 'all',
          scanStatus: 'clean',
          ocrText: `Synthetic exhibit for ${adv.name} in ${county} County (${cat}).`,
          version: 1,
          createdAt,
        },
      ],
      events: [
        {
          id: `evt_syn_${i}_1`,
          caseId: `case_syn_${i}`,
          timestamp: createdAt,
          actorId: `usr_syn_${i}`,
          actorName: `Citizen Complainant ${i}`,
          actorRole: 'complainant',
          type: 'status_change',
          summary: `Complaint submitted (${langCode.toUpperCase()})`,
          visibility: 'all',
        },
      ],
      messages: [],
      tasks: [],
      facts: [],
      hearings:
        status === 'hearing' || (isClosed && i % 5 === 0)
          ? [
              {
                id: `hrg_${i}`,
                caseId: `case_syn_${i}`,
                title: `Panel Hearing — ${adv.name}`,
                scheduledAt: new Date(Date.now() + (isClosed ? -40 : 4) * 24 * 60 * 60 * 1000).toISOString(),
                location: 'ACC Hearing Room 2, Nairobi (Hybrid)',
                panelChair: 'Comm. Grace Nyambura Karanja',
                status: isClosed ? 'completed' : 'scheduled',
                minutes: isClosed ? 'Both parties attended. Reconciliation exhibits examined.' : undefined,
                outcome: isClosed ? `Finding: ${finding}` : undefined,
              },
            ]
          : [],
      decision:
        ['decision', 'decision_issued', 'closed', 'appealed'].includes(status)
          ? {
              id: `dec_${i}`,
              caseId: `case_syn_${i}`,
              finding,
              orders:
                finding === 'unsubstantiated'
                  ? ['Complaint dismissed; file marked closed.']
                  : [
                      'Admonishment / compliance directive issued to Respondent Advocate.',
                      amountKes ? `Order to account and refund verified balance of KES ${Math.round(amountKes * 0.85).toLocaleString()}.` : 'Order to deliver client file within 14 days.',
                    ],
              reasons: `Based on documentary exhibits and party submissions, the Commission finds the complaint ${finding.replace('_', ' ')}.`,
              draftedBy: 'Brian Kiprop Bett',
              draftedAt: createdAt,
              approvedBy: status === 'decision' ? undefined : 'Comm. Grace Nyambura Karanja',
              approvedAt: status === 'decision' ? undefined : closedAt || createdAt,
              letterText: `COMMISSION DETERMINATION — Ref ACC-2026-${String(i + 141).padStart(6, '0')}\nFinding: ${finding.toUpperCase()}`,
              status: status === 'decision' ? 'draft' : 'issued',
            }
          : null,
    };

    cases.push(c);

    if (i <= 51) {
      benchmarkCases.push({
        id: `bench_${i - 1}`,
        narrative,
        language: lang,
        groundTruthCategory: cat,
        amountKes,
      });
    }
  }

  // Compute explainable risk scores across all cases now that full 12-month history exists
  for (const c of cases) {
    const scored = calculateRiskScore(c, cases);
    c.riskScore = scored.riskScore;
    c.priority = scored.priority;
    c.riskBreakdown = scored.riskBreakdown;
  }

  // Seed AI feedback metrics for analytics dashboard ("AI accepted vs edited vs rejected")
  for (let k = 1; k <= 34; k++) {
    aiOutputs.push({
      id: `ai_out_${k}`,
      caseId: cases[k % 20].id,
      module: k % 3 === 0 ? 'summary' : k % 4 === 0 ? 'draft_letter' : 'intake',
      model: 'gemini-4-hydrogen',
      promptVersion: 'acc-v1.2',
      confidence: 0.88,
      outputJson: { category: cases[k % 20].category },
      feedbackStatus: k <= 24 ? 'accepted' : k <= 31 ? 'edited' : 'rejected',
      feedbackActor: 'Amina Hassan Mohamed',
      createdAt: new Date(Date.now() - k * 3600_000).toISOString(),
    });
  }

  // Seed initial hash-chained audit log entries
  appendAuditEntry(auditLog, {
    actorId: 'system',
    actorName: 'ACC System Bootstrap',
    actorRole: 'system',
    action: 'SYSTEM_INIT',
    targetType: 'database',
    targetId: 'acc_cms',
    summary: 'Initialized ACC Justice Desk with 150 synthetic cases and 40 advocate register records.',
    timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
  });
  appendAuditEntry(auditLog, {
    actorId: 'usr_complainant_mary',
    actorName: 'Mary Wanjiku Mwangi',
    actorRole: 'complainant',
    action: 'COMPLAINT_SUBMITTED',
    targetType: 'case',
    targetId: 'ACC-2026-000142',
    summary: 'Citizen filed Kiswahili complaint with 2 evidence files; AI intake completed.',
    timestamp: maryCreated,
  });
  appendAuditEntry(auditLog, {
    actorId: 'usr_intake_1',
    actorName: 'Amina Hassan Mohamed',
    actorRole: 'intake_officer',
    action: 'RISK_SCORED',
    targetType: 'case',
    targetId: 'ACC-2026-000142',
    summary: 'Explainable risk score computed: 100 (High) — repeat advocate alert triggered.',
    timestamp: maryCreated,
  });

  smsLogs.push({
    id: 'sms_init_1',
    toPhone: '+254712345001',
    recipientName: 'Mary Wanjiku Mwangi',
    caseReference: 'ACC-2026-000142',
    message:
      'ACC Justice Desk: Tumepokea malalamiko yako (Kumb: ACC-2026-000142). Tutakujulisha baada ya uchambuzi ndani ya siku 3 za kazi.',
    channel: 'sms',
    sentAt: maryCreated,
  });

  return {
    users,
    advocates,
    cases,
    aiOutputs,
    auditLog,
    slaRules: DEFAULT_SLA_RULES,
    templates: DEFAULT_TEMPLATES,
    kbPassages: DEFAULT_KB_PASSAGES,
    smsLogs,
    otps: {},
    benchmarkCases,
    nextCaseSeq: 292,
  };
}
