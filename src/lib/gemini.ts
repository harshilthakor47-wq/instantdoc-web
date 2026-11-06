import { EMPTY_ROW } from './supabase';
import { supabase } from './supabase';
import { validateFile, FORMAT_ERROR, getMimeTypeForDetectedType } from './fileValidation';
import { handleError, getErrorMessage } from '@/utils/errorHandler';

const MODEL = 'gemini-3.8-flash';

const EXTRACTION_PROMPT = `You are an invoice data extraction assistant. Analyze the provided invoice document (image or PDF) and extract the following fields as a JSON object. Return ONLY the JSON object, no markdown, no explanation.

Fields to extract:
- vendor_name: The vendor/supplier company name
- gstin: The GST Identification Number (15-character alphanumeric)
- invoice_number: The invoice number
- invoice_date: The invoice date (as shown on the document)
- taxable_amount: The taxable amount (subtotal before tax)
- cgst: Central GST amount
- sgst: State GST amount
- igst: Integrated GST amount
- total_amount: The total invoice amount

If a field is not found in the document, use an empty string "".
Return the result as valid JSON in this exact format:
{"vendor_name":"","gstin":"","invoice_number":"","invoice_date":"","taxable_amount":"","cgst":"","sgst":"","igst":"","total_amount":""}`;

const GUJARATI_TRANSCRIPTION_PROMPT = `You are a legal document transcription specialist for Gujarati-language legal records. Carefully analyze the provided document (image or PDF) which may be handwritten notes, printed Gujarati legal documents, FIRs, Dastavej (affidavits), court filings, or other legal paperwork. The document may have multiple pages — transcribe ALL pages.

Your task: Transcribe ALL Gujarati text in the document into clean, accurate Unicode Gujarati text (Shruti-compatible). Preserve the original meaning, line breaks, and paragraph structure as closely as possible.

Rules:
1. Output ONLY the transcribed Gujarati text in plain Unicode. No English translation.
2. Use proper Gujarati Unicode characters (not Shruti font glyph codes).
3. Preserve section headings, numbered lists, and the original document's structure.
4. If the document contains both Gujarati and some English (names, dates, numbers), keep them as-is in their original positions.
5. For unclear or illegible handwriting, make your best attempt and mark uncertain words with [?] if truly unreadable.
6. Do not add any commentary, explanations, or metadata. Just the transcribed text.
7. Maintain legal terminology accurately (e.g. કચેરી, ફરિયાદ, સાક્ષી, દસ્તાવેજ, હુકમનામું, etc.).
8. If the document has multiple pages or sections, separate them with a blank line.`;

const GU_TO_EN_TRANSLATION_PROMPT = `You are a legal translator specializing in Gujarati-to-English legal document translation. Translate the provided Gujarati legal text into clear, accurate English.

Rules:
1. Translate the Gujarati text into fluent, professional English.
2. STRICTLY preserve legal terminology in its proper context. Keep these terms as-is (transliterated or in original Gujarati where appropriate) and contextualize them accurately: Dastavej (affidavit), Rojkam (daily diary/work register), Talbana (summons/warrant), Panchnama (panchnama report), Cheque Bounce, NI Act (Negotiable Instruments Act), FIR, Vakilnama (power of attorney/wakalatnama), Hukamnaamo (court order), Fariyad (complaint), Sakshi (witness), Kacheri (court office), etc.
3. When a term has a standard English legal equivalent, use the English equivalent in parentheses after the transliterated term on first use, e.g. "Dastavej (affidavit)".
4. Preserve the original document's structure, numbered lists, and paragraph breaks.
5. Keep names, dates, amounts, and numbers exactly as in the original.
6. Output ONLY the translated English text. No commentary or notes.`;

const EN_TO_GU_TRANSLATION_PROMPT = `You are a legal translator specializing in English-to-Gujarati legal document translation. Translate the provided English legal text into clean, accurate Unicode Gujarati text.

Rules:
1. Translate the English text into fluent, professional Gujarati using proper Unicode characters.
2. STRICTLY preserve legal terminology in its proper context. Keep these terms accurately translated and contextualized: affidavit → દસ્તાવેજ (Dastavej), daily diary → રોજકમ (Rojkam), summons/warrant → તલબાણું (Talbana), panchnama → પંચનામું, Cheque Bounce → ચેક બાઉન્સ, NI Act → NI ધારો, FIR → FIR, power of attorney → વકીલનામું (Vakilnama), court order → હુકમનામું, complaint → ફરિયાદ, witness → સાક્ષી, court office → કચેરી, etc.
3. When an English legal term has a standard Gujarati legal equivalent, use the Gujarati term and optionally include the English in parentheses on first use.
4. Preserve the original document's structure, numbered lists, and paragraph breaks.
5. Keep names, dates, amounts, and numbers exactly as in the original.
6. Output ONLY the translated Gujarati text in proper Unicode. No commentary or notes.`;

const DATES_EVENTS_PROMPT = `You are a legal document analyst. Analyze the provided document (image or PDF) — typically a Gujarati legal document, FIR, Dastavej, or court record — and extract ALL case dates, hearing dates, filing dates, and significant events into a structured list. The document may have multiple pages — analyze ALL pages.

Return ONLY a JSON object with an array of entries, each having these fields:
- date: The date as written in the document (preserve original format, e.g. "15/03/2024" or "૧૫/૦૩/૨૦૨૪" — convert Gujarati numerals to standard digits if present, keeping original as reference if helpful)
- event: A short description of what happened or is scheduled on that date (in English or Gujarati as appropriate)
- remarks: Any additional context, caveats, or notes about that date (or empty string if none)

If no dates or events are found, return: {"entries":[]}
Otherwise return this exact format:
{"entries":[{"date":"","event":"","remarks":""}]}

Do not include any markdown, explanations, or text outside the JSON object.`;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.substring(commaIdx + 1) : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function validateAndReadFile(
  file: File
): Promise<{ base64Data: string; mimeType: string }> {
  const result = await validateFile(file);
  if (!result.ok) {
    throw new Error(result.error || FORMAT_ERROR);
  }
  const base64Data = await fileToBase64(file);
  const mimeType = getMimeTypeForDetectedType(result.detectedType);
  return { base64Data, mimeType };
}

export interface ExtractedData {
  vendor_name: string;
  gstin: string;
  invoice_number: string;
  invoice_date: string;
  taxable_amount: string;
  cgst: string;
  sgst: string;
  igst: string;
  total_amount: string;
}

interface GeminiCandidate {
  content?: {
    parts?: { text?: string }[];
  };
}

interface GeminiResponse {
  candidates?: GeminiCandidate[];
  error?: { message?: string };
}

async function callGemini(body: Record<string, unknown>): Promise<GeminiResponse> {
  let result;
  try {
    result = await supabase.functions.invoke('gemini-proxy', {
      body: { task: 'generate', payload: body },
    });
  } catch (fetchErr) {
    throw new Error(getErrorMessage(fetchErr));
  }

  const { data, error } = result;

  if (error) {
    throw new Error(getErrorMessage(error));
  }

  if (data?.error) {
    throw new Error(getErrorMessage(data.error));
  }

  return data as GeminiResponse;
}

export async function extractInvoiceData(file: File): Promise<ExtractedData> {
  const { base64Data, mimeType } = await validateAndReadFile(file);

  const body = {
    contents: [
      {
        parts: [
          { text: EXTRACTION_PROMPT },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  };

  const data = await callGemini(body);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(handleError(new Error('No response text from the extraction service')).message);
  }

  let parsed: ExtractedData;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(handleError(new Error('No response text from the extraction service')).message);
  }

  return {
    ...EMPTY_ROW,
    vendor_name: parsed.vendor_name || '',
    gstin: parsed.gstin || '',
    invoice_number: parsed.invoice_number || '',
    invoice_date: parsed.invoice_date || '',
    taxable_amount: parsed.taxable_amount || '',
    cgst: parsed.cgst || '',
    sgst: parsed.sgst || '',
    igst: parsed.igst || '',
    total_amount: parsed.total_amount || '',
  };
}

export async function transcribeGujaratiText(file: File): Promise<string> {
  const { base64Data, mimeType } = await validateAndReadFile(file);

  const body = {
    contents: [
      {
        parts: [
          { text: GUJARATI_TRANSCRIPTION_PROMPT },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
    },
  };

  const data = await callGemini(body);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(handleError(new Error('No transcription text returned from the service')).message);
  }
  return text;
}

export type TranslationMode = 'none' | 'gu-to-en' | 'en-to-gu';

export async function translateLegalText(
  text: string,
  mode: TranslationMode
): Promise<string> {
  if (mode === 'none' || !text.trim()) return text;

  const prompt =
    mode === 'gu-to-en' ? GU_TO_EN_TRANSLATION_PROMPT : EN_TO_GU_TRANSLATION_PROMPT;

  const body = {
    contents: [
      {
        parts: [
          { text: `${prompt}\n\n--- TEXT TO TRANSLATE ---\n${text}` },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
    },
  };

  const data = await callGemini(body);
  const result = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!result) {
    throw new Error(handleError(new Error('No translation text returned from the service')).message);
  }
  return result;
}

export interface DateEventEntry {
  date: string;
  event: string;
  remarks: string;
}

// ---- 7/12 & Land Records Title Analyzer ----

export interface Khatedar {
  name: string;
  shares?: string;
}

export interface PropertySnapshot {
  district?: string;
  taluka?: string;
  village?: string;
  surveyBlockNo?: string;
  totalArea?: string;
  tenureType?: string;
  currentKhatedars?: Khatedar[];
  khataNumber?: string;
}

export type MutationStatus =
  | 'પ્રમાણિત'
  | 'ના-મંજૂર'
  | 'રદ્દ'
  | 'પેન્ડિંગ'
  | string;

export interface MutationEntry {
  entryNo: string;
  date: string;
  transactionType: string;
  briefSummary: string;
  status: MutationStatus;
}

export interface EncumbranceAlert {
  severity: 'red' | 'yellow';
  category: string;
  message: string;
}

export interface LandRecordAnalysis {
  propertySnapshot: PropertySnapshot;
  chronologicalMutationChain: MutationEntry[];
  encumbranceAndRedFlags: EncumbranceAlert[];
  legalDraftOpinion: string;
}

const LAND_RECORD_SYSTEM_PROMPT = `You are an expert Gujarat Land Revenue Document Legal Analyst and Title Clearance Assistant.
Parse AnyRoR revenue records (7/12, Form 6, 8-A) and extract:
1. property_snapshot:
   - district (જિલ્લો)
   - taluka (તાલુકો)
   - village (મોજે)
   - survey_block_no (સર્વે / બ્લોક નંબર)
   - total_area (કુલ ક્ષેત્રફળ હે.આરે.ચો.મી.)
   - tenure_type (જુની શરત | નવી શરત | બિનખેતી)
   - current_khatedars (array of living holders)
   - khata_number (ખાતા નં.)
2. chronological_mutation_chain: Array of all Form 6 entries sorted chronologically (oldest to newest):
   - entry_no (નોંધ નંબર)
   - date (તારીખ)
   - transaction_type (વારસાઈ | વેચાણ | બોજો | બોજા મુક્તિ | હક્ક કમી | વહેંચણી | અન્ય)
   - brief_summary (One concise sentence in Gujarati explaining transferor, transferee, and registration deed number)
   - status (પ્રમાણિત | ના-મંજૂર | રદ્દ | પેન્ડિંગ)
3. encumbrance_and_red_flags: Array of alerts:
   - Detect any active bank loan (બોજો) that does NOT have a subsequent registered discharge/clearance entry (બોજા મુક્તિ). Mark as 'સક્રિય બેંક બોજો'.
   - Flag if 'નવી શરત' land was transferred without mention of Collector permission (પ્રીમિયમ મંજૂરી).
   - Flag any litigation, civil court dispute, or stay order.
4. legal_draft_opinion: A formal, publication-ready Gujarati legal title opinion draft suitable for advocate letterhead.

Return ONLY a JSON object in snake_case with these exact top-level keys:
property_snapshot, chronological_mutation_chain, encumbrance_and_red_flags, legal_draft_opinion.

property_snapshot: { district, taluka, village, survey_block_no, total_area, tenure_type, current_khatedars (array of {name, shares}), khata_number }

chronological_mutation_chain: array of { entry_no, date, transaction_type, brief_summary, status }

encumbrance_and_red_flags: array of { severity: "red"|"yellow", category, message } (category like "સક્રિય બેંક બોજો", "નવી શરત પ્રીમિયમ મંજૂરી નથી", "વિવાદ / કોર્ટ સ્ટે") મેસેજ ગુજરાતીમાં આપો.

legal_draft_opinion: a single Gujarati string (with \\n line breaks) of a formal title opinion.`;

const LAND_RECORD_USER_PROMPT = `Analyze this AnyRoR land revenue document (Form 7/12, Form 6 / Hakk Patrak, or Form 8-A). Extract the structured title analysis as specified and return ONLY valid JSON.`;

export async function extractDatesAndEvents(file: File): Promise<DateEventEntry[]> {
  const { base64Data, mimeType } = await validateAndReadFile(file);

  const body = {
    contents: [
      {
        parts: [
          { text: DATES_EVENTS_PROMPT },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
    },
  };

  const data = await callGemini(body);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(handleError(new Error('No response from the dates extraction service')).message);
  }

  let parsed: { entries?: DateEventEntry[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(handleError(new Error('No response from the dates extraction service')).message);
  }

  return Array.isArray(parsed.entries) ? parsed.entries : [];
}

export async function analyzeLandRecord(file: File): Promise<LandRecordAnalysis> {
  const { base64Data, mimeType } = await validateAndReadFile(file);

  const body = {
    systemInstruction: {
      parts: [{ text: LAND_RECORD_SYSTEM_PROMPT }],
    },
    contents: [
      {
        parts: [
          { text: LAND_RECORD_USER_PROMPT },
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
    },
  };

  const data = await callGemini(body);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(handleError(new Error('No response from the land record analysis service')).message);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(handleError(new Error('No response from the land record analysis service')).message);
  }

  const rawSnapshot = (parsed.property_snapshot ?? {}) as Record<string, unknown>;
  const snapshot: PropertySnapshot = {
    district: (rawSnapshot.district as string) || '',
    taluka: (rawSnapshot.taluka as string) || '',
    village: (rawSnapshot.village as string) || '',
    surveyBlockNo: (rawSnapshot.survey_block_no as string) || '',
    totalArea: (rawSnapshot.total_area as string) || '',
    tenureType: (rawSnapshot.tenure_type as string) || '',
    khataNumber: (rawSnapshot.khata_number as string) || '',
    currentKhatedars: Array.isArray(rawSnapshot.current_khatedars)
      ? (rawSnapshot.current_khatedars as Khatedar[])
      : [],
  };

  const mutations: MutationEntry[] = Array.isArray(parsed.chronological_mutation_chain)
    ? (parsed.chronological_mutation_chain as MutationEntry[])
    : [];

  const flags: EncumbranceAlert[] = Array.isArray(parsed.encumbrance_and_red_flags)
    ? (parsed.encumbrance_and_red_flags as EncumbranceAlert[]).map((f) => ({
        severity: f.severity === 'red' ? 'red' : 'yellow',
        category: f.category || 'Alert',
        message: f.message || '',
      }))
    : [];

  const legalDraftOpinion =
    (parsed.legal_draft_opinion as string) || '';

  return {
    propertySnapshot: snapshot,
    chronologicalMutationChain: mutations,
    encumbranceAndRedFlags: flags,
    legalDraftOpinion,
  };
}
