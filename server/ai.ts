import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdvocateRecord,
  BenchmarkCase,
  CaseRecord,
  CaseSummaryResult,
  ComplaintCategory,
  IntakeAnalysisResult,
  KbPassage,
  LetterTemplate,
  UrgencyFlag,
} from '../src/types/acc.ts';
import { redactPiiForAi } from './security.ts';

const MODEL_NAME = 'gemini-4-hydrogen';
const PROMPT_VERSION = 'acc-v1.2';

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key.trim() === '' || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_CATEGORIES: ComplaintCategory[] = [
  'client_funds',
  'negligence',
  'delay',
  'abandonment',
  'fees',
  'conflict',
  'confidentiality',
  'misleading',
  'conduct',
  'unclear',
];

const VALID_FLAGS: UrgencyFlag[] = [
  'client_money_at_risk',
  'court_deadline_imminent',
  'vulnerable_complainant',
  'ongoing_harm',
];

// Deterministic rule-based fallback so every workflow works cleanly even when AI service is unavailable
export function deterministicIntakeFallback(narrative: string): IntakeAnalysisResult {
  const lower = narrative.toLowerCase();
  let category: ComplaintCategory = 'unclear';
  let confidence = 0.72;

  if (/(land|sale|proceeds|fedha|pesa|mlipa|mpesa|m-pesa|withheld|refund|client account|ardhi|mauzo|ameweka pesa|hakunipa)/.test(lower)) {
    category = 'client_funds';
    confidence = 0.91;
  } else if (/(time-barred|statute|negligen|missed deadline|wrong advice|uzembe|makosa ya kitaaluma)/.test(lower)) {
    category = 'negligence';
    confidence = 0.86;
  } else if (/(delay|years|months|no update|kimya|kuchelewa|miezi|miaka|hajashughulikia)/.test(lower)) {
    category = 'delay';
    confidence = 0.85;
  } else if (/(abandon|unreachable|closed office|disappeared|alipotea|hajapatikana|aliacha kesi)/.test(lower)) {
    category = 'abandonment';
    confidence = 0.84;
  } else if (/(overcharg|fee|bill|invoice|ada kubwa|gharama|risiti)/.test(lower)) {
    category = 'fees';
    confidence = 0.85;
  } else if (/(conflict|both sides|opposing|mgongano wa maslahi)/.test(lower)) {
    category = 'conflict';
    confidence = 0.83;
  } else if (/(secret|confidential|disclosed|siri|alifichua)/.test(lower)) {
    category = 'confidentiality';
    confidence = 0.82;
  } else if (/(forged|misled|lied|fake|uongo|udanganyifu|kugushi)/.test(lower)) {
    category = 'misleading';
    confidence = 0.84;
  } else if (/(rude|harass|threat|conduct|matusi|vitisho|tabia)/.test(lower)) {
    category = 'conduct';
    confidence = 0.8;
  }

  const urgencyFlags: UrgencyFlag[] = [];
  if (category === 'client_funds' || /(withheld|money|kes|shilling|pesa|fedha)/.test(lower)) {
    urgencyFlags.push('client_money_at_risk');
  }
  if (/(deadline|hearing next|tomorrow|tarehe ya mahakama|siku chache|auction)/.test(lower)) {
    urgencyFlags.push('court_deadline_imminent');
  }
  if (/(widow|mjane|elderly|mzee|orphan|disability|ulemavu|mgonjwa)/.test(lower)) {
    urgencyFlags.push('vulnerable_complainant');
  }
  if (/(ongoing|evict|auction|still holding|inaendelea|bado)/.test(lower)) {
    urgencyFlags.push('ongoing_harm');
  }

  const amountMatch = narrative.match(/(?:kes|ksh|shs?\.?)\s*([\d,]{3,})/i) || narrative.match(/([\d,]{5,})\s*(?:kes|shillings?)/i);
  const amountKes = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : null;

  const isSw = /(wakili|pesa|ardhi|mahakama|mjane|tafadhali|aliuza|hajani|shilingi|kesi|mimi)/.test(lower);
  const missing: string[] = [];
  if (!amountKes && (category === 'client_funds' || category === 'fees')) {
    missing.push(isSw ? 'Kiasi kamili cha fedha kwa KES' : 'Exact monetary amount in KES');
  }
  if (!/(202\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mwezi|tarehe)/i.test(lower)) {
    missing.push(isSw ? 'Tarehe au mwezi tukio lilipotokea' : 'Specific dates when the incident occurred');
  }
  if (!/(receipt|agreement|statement|letter|risiti|mkataba|barua|mpesa)/i.test(lower)) {
    missing.push(isSw ? 'Ushahidi wa maandishi au risiti za malipo' : 'Supporting receipts, engagement letter, or M-Pesa statement');
  }

  const followUps = isSw
    ? [
        'Je, una barua ya makubaliano (engagement letter) au risiti ya malipo?',
        'Tukio hili lilitokea tarehe gani na katika kaunti gani?',
        'Je, uliwasiliana na wakili huyo kwa maandishi kudai maelezo au fedha zako?',
      ].slice(0, Math.max(1, missing.length))
    : [
        'Do you have a signed engagement letter, fee note, or M-Pesa payment receipt?',
        'On what approximate dates did you instruct the advocate and discover the issue?',
        'Have you sent a written demand or message to the advocate?',
      ].slice(0, Math.max(1, missing.length));

  const completeness = Math.min(96, Math.max(38, 86 - missing.length * 14 + (amountKes ? 8 : 0)));

  return {
    category,
    categoryConfidence: confidence,
    urgencyFlags,
    entities: {
      advocateName: null,
      firm: null,
      amountKes: Number.isFinite(amountKes) ? amountKes : null,
      dates: [],
      courtCaseNumbers: narrative.match(/\b[A-Z]{2,5}\s*(?:NO\.?|E?\d+\/\d{4})\b/gi) ?? [],
      locations: narrative.match(/\b(?:Nairobi|Kiambu|Mombasa|Kisumu|Nakuru|Eldoret|Thika|Machakos|Nyeri|Kilifi)\b/gi) ?? [],
    },
    englishTranslation: isSw
      ? '[Translated summary from Kiswahili/mixed narrative — confirm exact wording with complainant] ' +
        narrative
      : null,
    missingInformation: missing,
    followUpQuestions: followUps,
    completenessScore: completeness,
    model: 'acc-rule-fallback',
    promptVersion: PROMPT_VERSION,
    fallbackUsed: true,
  };
}

export async function analyzeIntakeWithAi(narrative: string): Promise<IntakeAnalysisResult> {
  const ai = getAiClient();
  if (!ai) {
    return deterministicIntakeFallback(narrative);
  }

  const sanitized = redactPiiForAi(narrative);
  const systemInstruction = `You are an intake assistant for Kenya's Advocates Complaints Commission (ACC). You read a complaint narrative written by a member of the public (English, Kiswahili or mixed) and extract structured information.
Rules:
- Be neutral; do not decide whether the advocate is guilty; do not give legal advice.
- Use ONLY facts stated in the narrative and use null when something is not stated; never invent.
- Do not use ethnicity, gender, religion or region to influence category or urgency.
- Categories allowed: client_funds, negligence, delay, abandonment, fees, conflict, confidentiality, misleading, conduct, unclear.
- Urgency flags allowed: client_money_at_risk, court_deadline_imminent, vulnerable_complainant, ongoing_harm.
- Output ONLY valid JSON matching the schema.`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Analyze this citizen complaint narrative:\n\n"""${sanitized}"""`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              categoryConfidence: { type: Type.NUMBER },
              urgencyFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
              entities: {
                type: Type.OBJECT,
                properties: {
                  advocateName: { type: Type.STRING, nullable: true },
                  firm: { type: Type.STRING, nullable: true },
                  amountKes: { type: Type.NUMBER, nullable: true },
                  dates: { type: Type.ARRAY, items: { type: Type.STRING } },
                  courtCaseNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
                  locations: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              englishTranslation: { type: Type.STRING, nullable: true },
              missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
              followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              completenessScore: { type: Type.NUMBER },
            },
          },
        },
      });

      const raw = JSON.parse((response.text ?? '{}').trim());
      const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : 'unclear';
      const urgencyFlags = Array.isArray(raw.urgencyFlags)
        ? raw.urgencyFlags.filter((f: unknown): f is UrgencyFlag => VALID_FLAGS.includes(f as UrgencyFlag))
        : [];
      return {
        category,
        categoryConfidence: Math.min(1, Math.max(0, Number(raw.categoryConfidence ?? 0.75))),
        urgencyFlags,
        entities: {
          advocateName: raw.entities?.advocateName ?? null,
          firm: raw.entities?.firm ?? null,
          amountKes: typeof raw.entities?.amountKes === 'number' ? raw.entities.amountKes : null,
          dates: Array.isArray(raw.entities?.dates) ? raw.entities.dates.slice(0, 6) : [],
          courtCaseNumbers: Array.isArray(raw.entities?.courtCaseNumbers) ? raw.entities.courtCaseNumbers.slice(0, 5) : [],
          locations: Array.isArray(raw.entities?.locations) ? raw.entities.locations.slice(0, 5) : [],
        },
        englishTranslation: raw.englishTranslation || null,
        missingInformation: Array.isArray(raw.missingInformation) ? raw.missingInformation.slice(0, 5) : [],
        followUpQuestions: Array.isArray(raw.followUpQuestions) ? raw.followUpQuestions.slice(0, 3) : [],
        completenessScore: Math.min(100, Math.max(10, Math.round(Number(raw.completenessScore ?? 70)))),
        model: MODEL_NAME,
        promptVersion: PROMPT_VERSION,
        fallbackUsed: false,
      };
    } catch {
      if (attempt === 1) {
        return deterministicIntakeFallback(narrative);
      }
    }
  }
  return deterministicIntakeFallback(narrative);
}

export async function generateCaseSummaryWithAi(c: CaseRecord): Promise<CaseSummaryResult> {
  const ai = getAiClient();
  const docsContext = c.documents
    .map((d) => `[doc:${d.id}] (${d.title}): ${d.ocrText || d.fileName}`)
    .join('\n');
  const advResp = c.advocateResponse
    ? `Advocate Response (${c.advocateResponse.plea}): ${c.advocateResponse.narrative}`
    : 'No advocate response recorded yet.';

  if (!ai) {
    return {
      summary: `Matter ${c.reference} concerns an allegation of ${c.category.replace('_', ' ')} involving ${c.advocateName} (${c.advocateFirm}) in ${c.county} County. ${c.amountKes ? `The claimed monetary value is KES ${c.amountKes.toLocaleString()}. ` : ''}${c.advocateResponse ? `The advocate has filed a "${c.advocateResponse.plea}" response.` : 'The Commission is awaiting or reviewing formal response documentation.'}`,
      allegations: [
        { point: (c.narrativeEn || c.narrative).slice(0, 180), source: '[narrative]' },
      ],
      advocateDefences: c.advocateResponse
        ? [{ point: c.advocateResponse.narrative.slice(0, 180), source: '[advocate_response]' }]
        : [],
      chronology: [
        { date: c.createdAt.slice(0, 10), event: 'Complaint submitted to ACC Justice Desk', source: '[narrative]' },
        ...c.documents.map((d) => ({
          date: d.createdAt.slice(0, 10),
          event: `Document filed: ${d.title}`,
          source: `[doc:${d.id}]`,
        })),
      ],
      contradictions: c.advocateResponse
        ? [
            {
              topic: 'Liability & Accounting',
              complainantSays: 'Asserts instructions/funds remain unresolved as stated in complaint.',
              advocateSays: c.advocateResponse.narrative.slice(0, 140),
            },
          ]
        : [],
      keyAmountsKes: c.amountKes ? [{ label: 'Claimed Amount', amount: c.amountKes }] : [],
      suggestedNextSteps: [
        'Verify original bank/M-Pesa transaction references against client account ledger.',
        'Confirm statutory notice delivery and response deadline compliance.',
      ],
      model: 'acc-rule-fallback',
      promptVersion: PROMPT_VERSION,
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Case Reference: ${c.reference}\nCategory: ${c.category}\nAmount KES: ${c.amountKes ?? 'Not specified'}\n[narrative]: ${redactPiiForAi(c.narrativeEn || c.narrative)}\n${advResp}\nDocuments:\n${docsContext}`,
      config: {
        systemInstruction: `You prepare neutral case summaries for ACC staff. Use only the provided case text and documents. Every key point must cite its source as [doc:<id>] or [narrative]. If the complainant and advocate accounts conflict, show both. Never recommend an outcome. Summary must be under 150 words. Output ONLY valid JSON.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            allegations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: { point: { type: Type.STRING }, source: { type: Type.STRING } },
              },
            },
            advocateDefences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: { point: { type: Type.STRING }, source: { type: Type.STRING } },
              },
            },
            chronology: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  event: { type: Type.STRING },
                  source: { type: Type.STRING },
                },
              },
            },
            contradictions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  complainantSays: { type: Type.STRING },
                  advocateSays: { type: Type.STRING },
                },
              },
            },
            keyAmountsKes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: { label: { type: Type.STRING }, amount: { type: Type.NUMBER } },
              },
            },
            suggestedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim());
    return {
      summary: parsed.summary || 'Summary pending review.',
      allegations: Array.isArray(parsed.allegations) ? parsed.allegations : [],
      advocateDefences: Array.isArray(parsed.advocateDefences) ? parsed.advocateDefences : [],
      chronology: Array.isArray(parsed.chronology) ? parsed.chronology : [],
      contradictions: Array.isArray(parsed.contradictions) ? parsed.contradictions : [],
      keyAmountsKes: Array.isArray(parsed.keyAmountsKes) ? parsed.keyAmountsKes : [],
      suggestedNextSteps: Array.isArray(parsed.suggestedNextSteps) ? parsed.suggestedNextSteps : [],
      model: MODEL_NAME,
      promptVersion: PROMPT_VERSION,
    };
  } catch {
    return {
      summary: `Matter ${c.reference} (${c.category}) involving ${c.advocateName}. Review attached documents and narrative for complete chronology.`,
      allegations: [{ point: (c.narrativeEn || c.narrative).slice(0, 180), source: '[narrative]' }],
      advocateDefences: c.advocateResponse
        ? [{ point: c.advocateResponse.narrative.slice(0, 180), source: '[advocate_response]' }]
        : [],
      chronology: [{ date: c.createdAt.slice(0, 10), event: 'Complaint submitted', source: '[narrative]' }],
      contradictions: [],
      keyAmountsKes: c.amountKes ? [{ label: 'Claimed Amount', amount: c.amountKes }] : [],
      suggestedNextSteps: ['Review evidence bundle and verify document authenticity.'],
      model: 'acc-rule-fallback',
      promptVersion: PROMPT_VERSION,
    };
  }
}

export async function answerHelpChatWithAi(
  query: string,
  lang: 'en' | 'sw',
  kbPassages: KbPassage[]
): Promise<{ reply: string; sources: string[]; refused: boolean; model: string }> {
  const lower = query.toLowerCase();
  const isLegalAdviceAsk = /(will i win|guarantee|should i sue|can i sue|is my lawyer guilty|nitaishinda|je nitashinda|ushauri wa kisheria)/.test(lower);

  // Retrieve top passages by keyword overlap
  const words = lower.split(/\s+/).filter((w) => w.length > 2);
  const scored = kbPassages
    .map((p) => {
      const hay = `${p.title} ${p.titleSw} ${p.content} ${p.contentSw}`.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (hay.includes(w)) score += 1;
      }
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const topPassages = scored.filter((s) => s.score > 0).map((s) => s.p);
  const contextPassages = topPassages.length > 0 ? topPassages : kbPassages.slice(0, 3);

  const ai = getAiClient();
  if (!ai) {
    if (isLegalAdviceAsk) {
      return {
        reply:
          lang === 'sw'
            ? 'Samahani, siwezi kutoa ushauri wa kisheria au kutabiri matokeo ya kesi. Ninaweza kukusaidia tu kuhusu utaratibu wa kuwasilisha malalamiko kwa ACC. Source: ACC Mandate & Scope'
            : 'I cannot give legal advice or predict the outcome of a case. I can only explain how to file or track a complaint with the ACC. Source: ACC Mandate & Scope',
        sources: ['ACC Mandate & Scope'],
        refused: true,
        model: 'acc-rag-fallback',
      };
    }
    const best = contextPassages[0];
    return {
      reply:
        (lang === 'sw' ? best.contentSw : best.content) +
        `\n\nSource: ${lang === 'sw' ? best.titleSw : best.title}`,
      sources: [lang === 'sw' ? best.titleSw : best.title],
      refused: false,
      model: 'acc-rag-fallback',
    };
  }

  const contextText = contextPassages
    .map((p) => `TITLE: ${lang === 'sw' ? p.titleSw : p.title}\nTEXT: ${lang === 'sw' ? p.contentSw : p.content}`)
    .join('\n\n---\n\n');

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `CONTEXT:\n${contextText}\n\nUSER QUESTION (${lang}): ${query}`,
      config: {
        systemInstruction: `You are the ACC Help Assistant. Answer ONLY using the CONTEXT passages provided. If the answer is not in the context, say you do not know and suggest contacting the ACC or using the contact form. Do not give legal advice, predict outcomes, or comment on individual cases. Keep answers short and in plain language; reply in the user's language (${lang === 'sw' ? 'Kiswahili' : 'English'}). End with "Source: <title>" for the passage(s) used.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = (response.text ?? '').trim();
    return {
      reply: text || (lang === 'sw' ? contextPassages[0].contentSw : contextPassages[0].content),
      sources: contextPassages.map((p) => (lang === 'sw' ? p.titleSw : p.title)),
      refused: isLegalAdviceAsk,
      model: MODEL_NAME,
    };
  } catch {
    const best = contextPassages[0];
    return {
      reply: `${lang === 'sw' ? best.contentSw : best.content}\n\nSource: ${lang === 'sw' ? best.titleSw : best.title}`,
      sources: [lang === 'sw' ? best.titleSw : best.title],
      refused: false,
      model: 'acc-rag-fallback',
    };
  }
}

export async function draftLetterWithAi(
  template: LetterTemplate,
  c: CaseRecord,
  advocate?: AdvocateRecord | null
): Promise<{ draftText: string; model: string }> {
  const filled = template.body
    .replace(/\{\{REFERENCE\}\}/g, c.reference)
    .replace(/\{\{DATE\}\}/g, new Date().toISOString().slice(0, 10))
    .replace(/\{\{COMPLAINANT_NAME\}\}/g, c.complainantName)
    .replace(/\{\{ADVOCATE_NAME\}\}/g, c.advocateName)
    .replace(/\{\{ADVOCATE_PC\}\}/g, c.advocatePcNumber || advocate?.pcNumber || '[TO BE CONFIRMED BY OFFICER]')
    .replace(/\{\{ADVOCATE_FIRM\}\}/g, c.advocateFirm || advocate?.firm || '[TO BE CONFIRMED BY OFFICER]')
    .replace(/\{\{CATEGORY\}\}/g, c.category.replace('_', ' '))
    .replace(/\{\{AMOUNT_KES\}\}/g, c.amountKes ? `KES ${c.amountKes.toLocaleString()}` : '[TO BE CONFIRMED BY OFFICER]')
    .replace(/\{\{DUE_DATE\}\}/g, c.dueAt ? c.dueAt.slice(0, 10) : '[TO BE CONFIRMED BY OFFICER]')
    .replace(/\{\{SUMMARY\}\}/g, (c.narrativeEn || c.narrative).slice(0, 280));

  const ai = getAiClient();
  if (!ai) {
    return { draftText: filled, model: 'acc-template-fallback' };
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `TEMPLATE:\n${template.body}\n\nCASE FACTS:\nReference: ${c.reference}\nComplainant: ${c.complainantName}\nAdvocate: ${c.advocateName} (${c.advocatePcNumber})\nFirm: ${c.advocateFirm}\nCategory: ${c.category}\nAmount KES: ${c.amountKes ?? 'Not stated'}\nDue Date: ${c.dueAt ? c.dueAt.slice(0, 10) : 'Not set'}\nFacts: ${redactPiiForAi(c.narrativeEn || c.narrative)}\nAdvocate Response: ${c.advocateResponse ? c.advocateResponse.narrative : 'None yet'}`,
      config: {
        systemInstruction: `You draft formal letters for the Advocates Complaints Commission (ACC) of Kenya from a TEMPLATE and CASE FACTS. Keep the template wording where possible, fill placeholders only from the facts, use a formal and neutral tone. Mark any missing fact as [TO BE CONFIRMED BY OFFICER]. Begin with "DRAFT FOR HUMAN REVIEW — ACC JUSTICE DESK".`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return { draftText: (response.text ?? filled).trim(), model: MODEL_NAME };
  } catch {
    return { draftText: filled, model: 'acc-template-fallback' };
  }
}

export async function explainSimilarCaseWithAi(
  currentCase: CaseRecord,
  pastCase: { reference: string; category: string; amountKes: number | null; narrativeExcerpt: string }
): Promise<string> {
  const ai = getAiClient();
  const fallback = `Both ${currentCase.reference} and ${pastCase.reference} involve allegations classified under ${currentCase.category.replace('_', ' ')} with comparable procedural facts. This comparison is provided solely for consistency reference and does not prescribe an outcome.`;
  if (!ai) return fallback;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `CURRENT CASE (${currentCase.reference}, ${currentCase.category}): ${redactPiiForAi((currentCase.narrativeEn || currentCase.narrative).slice(0, 260))}\nPAST CASE (${pastCase.reference}, ${pastCase.category}): ${pastCase.narrativeExcerpt}`,
      config: {
        systemInstruction: `In two sentences, explain neutrally why the PAST CASE is similar to the CURRENT CASE (facts and category only). Do not suggest the outcome should be the same.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return (response.text ?? fallback).trim();
  } catch {
    return fallback;
  }
}

export function evaluateBenchmarkSet(cases: BenchmarkCase[]): {
  total: number;
  correct: number;
  accuracyPercent: number;
  byLanguage: Record<string, { total: number; correct: number }>;
  samples: { id: string; groundTruth: string; predicted: string; match: boolean; language: string }[];
} {
  let correct = 0;
  const byLanguage: Record<string, { total: number; correct: number }> = {
    en: { total: 0, correct: 0 },
    sw: { total: 0, correct: 0 },
    mixed: { total: 0, correct: 0 },
  };
  const samples = cases.map((bc) => {
    const res = deterministicIntakeFallback(bc.narrative);
    const match = res.category === bc.groundTruthCategory;
    if (match) correct += 1;
    byLanguage[bc.language].total += 1;
    if (match) byLanguage[bc.language].correct += 1;
    return {
      id: bc.id,
      groundTruth: bc.groundTruthCategory,
      predicted: res.category,
      match,
      language: bc.language,
    };
  });
  return {
    total: cases.length,
    correct,
    accuracyPercent: Number(((correct / Math.max(1, cases.length)) * 100).toFixed(1)),
    byLanguage,
    samples: samples.slice(0, 12),
  };
}
