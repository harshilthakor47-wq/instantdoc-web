// Gemini proxy edge function.
// Reads the GEMINI_API_KEY from server-side secrets so it is never
// exposed to the browser. Document bytes live only in request memory
// and are discarded when the function returns — nothing is persisted.
//
// Server-side defense-in-depth: validates that the inline_data payload
// starts with the correct magic bytes for PDF, JPEG, or PNG before
// forwarding to the Gemini API. Rejects anything else with 400.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MODEL = "gemini-3.8-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
]);

const MAGIC_BYTES: Record<string, number[]> = {
  "application/pdf": [0x25, 0x50, 0x44, 0x46],
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/jpg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
};

function base64ToBytes(b64: string, maxBytes: number): Uint8Array {
  const bin = atob(b64);
  const len = Math.min(bin.length, maxBytes);
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return arr;
}

function matchesMagicBytes(data: Uint8Array, expected: number[]): boolean {
  if (data.length < expected.length) return false;
  return expected.every((b, i) => data[i] === b);
}

interface InlineData {
  mime_type?: string;
  data?: string;
}

interface GeminiPart {
  text?: string;
  inline_data?: InlineData;
}

interface GeminiContent {
  parts?: GeminiPart[];
}

interface ProxyBody {
  task: string;
  payload: Record<string, unknown>;
}

const FORMAT_ERROR = "Invalid file format. Please upload an authentic PDF, JPG, or PNG document.";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "AI service is not configured." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = (await req.json()) as ProxyBody;
    if (!body?.task || !body?.payload) {
      return new Response(
        JSON.stringify({ error: "Invalid request: task and payload required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const contents = (body.payload as { contents?: GeminiContent[] }).contents;
    if (Array.isArray(contents)) {
      for (const content of contents) {
        if (!content?.parts) continue;
        for (const part of content.parts) {
          if (!part.inline_data) continue;
          const mimeType = part.inline_data.mime_type;
          if (!mimeType || !ALLOWED_MIME_TYPES.has(mimeType)) {
            return new Response(
              JSON.stringify({ error: FORMAT_ERROR }),
              { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
          const rawBase64 = part.inline_data.data;
          if (!rawBase64) {
            return new Response(
              JSON.stringify({ error: FORMAT_ERROR }),
              { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
          const expected = MAGIC_BYTES[mimeType];
          const header = base64ToBytes(rawBase64, expected.length);
          if (!matchesMagicBytes(header, expected)) {
            return new Response(
              JSON.stringify({ error: FORMAT_ERROR }),
              { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }
        }
      }
    }

    const upstream = await fetch(`${ENDPOINT}?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body.payload),
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      let message = `AI service error (${upstream.status})`;
      try {
        const errJson = JSON.parse(text);
        message = errJson?.error?.message || message;
      } catch {
        // keep default
      }
      return new Response(
        JSON.stringify({ error: message }),
        { status: upstream.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return new Response(
        JSON.stringify({ error: "Malformed upstream response." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
