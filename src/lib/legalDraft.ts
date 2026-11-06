import { supabase } from './supabase';
import { handleError, getErrorMessage } from '@/utils/errorHandler';
import type { LegalTemplate } from './templates';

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

export async function generateLegalDraft(
  template: LegalTemplate,
  fieldValues: Record<string, string>,
  language: 'en' | 'gu'
): Promise<string> {
  const fieldLines = template.fields
    .map((f) => `${f.label}: ${fieldValues[f.key] || '[NOT PROVIDED]'}`)
    .join('\n');

  const langInstruction =
    language === 'gu'
      ? '\n\nIMPORTANT: Generate the entire document in formal Gujarati legal language using proper Unicode Gujarati. Use standard Gujarati legal terminology (કચેરી, ફરિયાદ, સાક્ષી, દસ્તાવેજ, હુકમનામું, etc.). Keep the court structure format but in Gujarati.'
      : '';

  const fullPrompt = `${template.promptTemplate}\n\n${fieldLines}${langInstruction}`;

  const body = {
    contents: [
      {
        parts: [{ text: fullPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.3,
    },
  };

  const data = await callGemini(body);
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(
      handleError(new Error('No document text returned from the drafting service')).message
    );
  }
  return text;
}

export async function autoFillFields(
  template: LegalTemplate,
  roughNotes: string
): Promise<Record<string, string>> {
  const fieldList = template.fields
    .map((f) => `- ${f.key}: ${f.label} (${f.type === 'textarea' ? 'detailed text' : 'short value'})`)
    .join('\n');

  const prompt = `You are a legal assistant. The user has pasted rough notes (possibly from WhatsApp or voice transcription) about a case. Extract the relevant information and map it to the template fields below.

Template: ${template.title}

Fields to extract:
${fieldList}

Return ONLY a valid JSON object with the field keys as properties and extracted values as string values. If a field cannot be found in the notes, use an empty string "". Do not include any markdown, explanation, or text outside the JSON.

--- ROUGH NOTES ---
${roughNotes}`;

  const body = {
    contents: [
      {
        parts: [{ text: prompt }],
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
    throw new Error(
      handleError(new Error('Could not extract fields from the notes. Please fill manually.')).message
    );
  }

  let parsed: Record<string, string>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(
      handleError(new Error('Could not parse the extracted fields. Please fill manually.')).message
    );
  }

  const result: Record<string, string> = {};
  for (const field of template.fields) {
    result[field.key] = (parsed[field.key] || '').toString().trim();
  }
  return result;
}
