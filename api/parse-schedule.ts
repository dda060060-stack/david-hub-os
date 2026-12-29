import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI, Type } from '@google/genai';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
// ~2 Mo decoded binary is ~2.76 MB in base64 characters
const MAX_BASE64_LENGTH = 2_800_000;

// Lightweight per-instance anti-spam rate limiter (max 6 req/min and 20 req/hour per IP).
// NOTE: This in-memory limiter protects a single warm serverless instance; it does not replace
// a distributed store (e.g. Vercel KV / Upstash Redis) under high multi-region traffic.
const RATE_LIMIT_MINUTE_MAX = 6;
const RATE_LIMIT_HOUR_MAX = 20;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const ipHits = new Map<string, number[]>();

function isAllowedOrigin(headerValue: string | undefined): boolean {
  if (!headerValue) return true; // allow absent Origin/Referer (e.g. direct test clients)
  try {
    const parsed = new URL(headerValue);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'david-hub-os.vercel.app' ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

function getClientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (raw && typeof raw === 'string') {
    const first = raw.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const prev = (ipHits.get(ip) ?? []).filter((ts) => now - ts < HOUR_MS);
  const lastMinute = prev.filter((ts) => now - ts < MINUTE_MS);

  if (lastMinute.length >= RATE_LIMIT_MINUTE_MAX) {
    ipHits.set(ip, prev);
    const oldest = lastMinute[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((MINUTE_MS - (now - oldest)) / 1000)),
    };
  }
  if (prev.length >= RATE_LIMIT_HOUR_MAX) {
    ipHits.set(ip, prev);
    const oldest = prev[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((HOUR_MS - (now - oldest)) / 1000)),
    };
  }

  prev.push(now);
  ipHits.set(ip, prev);
  return { allowed: true };
}

interface RawBusySlot {
  dayIndex?: unknown;
  startHour?: unknown;
  endHour?: unknown;
  label?: unknown;
}

export interface ParsedBusySlot {
  dayIndex: number;
  startHour: number;
  endHour: number;
  label: string;
}

function sanitizeBusySlots(raw: unknown): ParsedBusySlot[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: ParsedBusySlot[] = [];

  for (const item of raw as RawBusySlot[]) {
    if (!item || typeof item !== 'object') continue;
    const dayIndex = Math.round(Number(item.dayIndex));
    const startHour = Math.floor(Number(item.startHour));
    const endHour = Math.ceil(Number(item.endHour));

    if (
      !Number.isFinite(dayIndex) ||
      !Number.isFinite(startHour) ||
      !Number.isFinite(endHour)
    ) {
      continue;
    }

    if (dayIndex < 0 || dayIndex > 6) continue;

    const clampedStart = Math.max(7, Math.min(21, startHour));
    const clampedEnd = Math.max(clampedStart + 1, Math.min(22, endHour));
    if (clampedEnd <= clampedStart) continue;

    const label =
      typeof item.label === 'string' && item.label.trim().length > 0
        ? item.label.trim().slice(0, 80)
        : 'Cours';

    const dedupeKey = `${dayIndex}-${clampedStart}-${clampedEnd}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    cleaned.push({
      dayIndex,
      startHour: clampedStart,
      endHour: clampedEnd,
      label,
    });
  }

  cleaned.sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    if (a.startHour !== b.startHour) return a.startHour - b.startHour;
    return a.endHour - b.endHour;
  });

  return cleaned;
}

function stripDataUrlPrefix(input: string): string {
  const commaIdx = input.indexOf(',');
  if (input.startsWith('data:') && commaIdx !== -1) {
    return input.slice(commaIdx + 1).trim();
  }
  return input.trim();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Méthode non autorisée. Utilisez POST.' });
  }

  const originHeader =
    (typeof req.headers.origin === 'string' ? req.headers.origin : undefined) ||
    (typeof req.headers.referer === 'string' ? req.headers.referer : undefined);
  if (!isAllowedOrigin(originHeader)) {
    return res.status(403).json({ error: 'Origine non autorisée.' });
  }

  const rate = checkRateLimit(getClientIp(req));
  if (!rate.allowed) {
    if (rate.retryAfterSec) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
    }
    return res.status(429).json({
      error:
        'Trop de scans en peu de temps. Patientez quelques instants ou cochez vos disponibilités manuellement.',
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Le service d'analyse IA n'est pas encore configuré sur le serveur.",
    });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  let body: { imageBase64?: unknown; mimeType?: unknown };
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
  }

  const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64 : '';
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({
      error: 'Format image non supporté. Utilisez JPEG, PNG ou WebP.',
    });
  }

  const cleanBase64 = stripDataUrlPrefix(rawBase64);
  if (!cleanBase64 || cleanBase64.length < 32) {
    return res.status(400).json({ error: "Aucune image valide n'a été envoyée." });
  }

  if (cleanBase64.length > MAX_BASE64_LENGTH) {
    return res.status(413).json({
      error: 'Image trop volumineuse (maximum 2 Mo). Recadrez ou compressez la capture.',
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: [
                "Analyse cette image d'emploi du temps (universitaire, scolaire ou professionnel).",
                "Extrais uniquement les créneaux de cours, TP, TD, examens ou occupations visibles.",
                'Règles strictes :',
                '- dayIndex : 0 = Lundi, 1 = Mardi, 2 = Mercredi, 3 = Jeudi, 4 = Vendredi, 5 = Samedi, 6 = Dimanche.',
                '- startHour : entier entre 7 et 21.',
                '- endHour : entier entre 8 et 22, strictement supérieur à startHour.',
                '- Arrondis aux heures pleines couvertes par le bloc (ex. 08h30–10h15 → startHour: 8, endHour: 11 ; 08h00–10h00 → startHour: 8, endHour: 10).',
                '- Ignore les cases blanches/libres, les pauses déjeuner vides et les récréations.',
                "- Si l'image n'est pas un emploi du temps lisible, renvoie busySlots: [] avec une note explicative en français.",
                "- label : nom court de la matière ou de l'occupation (sans données personnelles comme un nom d'étudiant ou matricule).",
              ].join('\n'),
            },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            busySlots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayIndex: { type: Type.INTEGER },
                  startHour: { type: Type.INTEGER },
                  endHour: { type: Type.INTEGER },
                  label: { type: Type.STRING },
                },
                required: ['dayIndex', 'startHour', 'endHour', 'label'],
              },
            },
            notes: {
              type: Type.STRING,
            },
          },
          required: ['busySlots'],
        },
      },
    });

    const text = response.text?.trim() || '';
    if (!text) {
      return res.status(200).json({
        busySlots: [],
        notes: "Aucun texte exploitable n'a été retourné par l'analyse.",
      });
    }

    let parsed: { busySlots?: unknown; notes?: unknown };
    try {
      parsed = JSON.parse(text);
    } catch {
      return res.status(200).json({
        busySlots: [],
        notes: "La réponse de l'IA n'a pas pu être interprétée. Réessayez avec une capture plus nette.",
      });
    }

    const busySlots = sanitizeBusySlots(parsed.busySlots);
    const notes =
      typeof parsed.notes === 'string' && parsed.notes.trim().length > 0
        ? parsed.notes.trim().slice(0, 300)
        : undefined;

    return res.status(200).json({ busySlots, notes });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const statusMatch =
      (err as { status?: number; code?: number })?.status ??
      (err as { status?: number; code?: number })?.code;

    if (
      statusMatch === 429 ||
      message.includes('429') ||
      message.toLowerCase().includes('quota') ||
      message.toLowerCase().includes('resource_exhausted')
    ) {
      return res.status(429).json({
        error:
          'Quota IA temporairement atteint, réessayez dans une minute ou cochez manuellement.',
      });
    }

    console.error('[api/parse-schedule] Gemini error:', message);
    return res.status(502).json({
      error: "Impossible d'analyser cette image pour le moment. Vérifiez qu'elle est lisible ou cochez manuellement.",
    });
  }
}
