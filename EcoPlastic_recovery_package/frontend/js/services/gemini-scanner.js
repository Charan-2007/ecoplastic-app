// EcoPlastic — Gemini 3.8 Flash Multimodal Waste Scanner (Upgraded from gemini-2.5-flash with gemini-3.5-flash-lite fallback)
// Client-side image compression, plastic verification & structured polymer classification

export const SCANNER_CONFIG = {
  PRIMARY_MODEL: 'gemini-3.8-flash',
  FALLBACK_MODEL: 'gemini-3.5-flash-lite',
  MODEL: 'gemini-3.8-flash',
  MODELS: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
  MAX_RETRIES_PER_MODEL: 2,
  MAX_WIDTH: 1024,
  MAX_HEIGHT: 1024,
  JPEG_QUALITY: 0.8,
  ALLOWED_POLYMERS: ['PET', 'HDPE', 'LDPE', 'PP', 'PS', 'Other'],
  CLEANLINESS_GRADES: ['Clean / Rinsed', 'Light Residue', 'Contaminated / Needs Washing']
};

class GeminiApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
    this.details = details;
  }
}

/**
 * Call Gemini API with automatic retry and model fallback:
 * Primary: gemini-3.8-flash
 * Fallback: gemini-3.5-flash-lite (triggered on HTTP 503 or 429)
 */
async function callGeminiWithFallback(apiKey, payload) {
  let lastError = null;

  for (const model of SCANNER_CONFIG.MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    for (let attempt = 1; attempt <= SCANNER_CONFIG.MAX_RETRIES_PER_MODEL; attempt++) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (response.ok) {
          const data = await response.json();
          return { data, modelUsed: model };
        }

        let errDetails = '';
        try {
          const errBody = await response.json();
          errDetails = errBody?.error?.message || response.statusText;
        } catch (_) {
          try {
            errDetails = await response.text();
          } catch (_) {}
        }

        const msg = `Gemini API error (${response.status}): ${errDetails || response.statusText || 'Request failed'}`;
        const apiError = new GeminiApiError(msg, response.status, errDetails);
        lastError = apiError;

        // Only retry or fallback on temporary overload (503) or rate limit (429)
        if (response.status === 503 || response.status === 429) {
          if (attempt < SCANNER_CONFIG.MAX_RETRIES_PER_MODEL) {
            await new Promise((r) => setTimeout(r, 200 * attempt));
          }
          continue;
        }

        // For non-retryable errors (400, 401, 403, etc.), fail immediately without fallback
        throw apiError;
      } catch (err) {
        if (err.name === 'GeminiApiError') {
          if (err.status !== 503 && err.status !== 429) {
            throw err;
          }
          lastError = err;
        } else {
          lastError = err;
          if (attempt < SCANNER_CONFIG.MAX_RETRIES_PER_MODEL) {
            await new Promise((r) => setTimeout(r, 200 * attempt));
          }
        }
      }
    }
  }

  throw lastError || new Error('All Gemini models and retries failed.');
}

/**
 * Retrieve user-configured Gemini API key from window config or localStorage
 */
export function getStoredApiKey() {
  if (typeof window === 'undefined') return null;
  return (
    window.ECOPLASTIC_CONFIG?.GEMINI_API_KEY ||
    localStorage.getItem('gemini_api_key') ||
    localStorage.getItem('GEMINI_API_KEY') ||
    null
  );
}

/**
 * Save user Gemini API key to localStorage
 */
export function setStoredApiKey(key) {
  if (typeof window === 'undefined') return;
  if (!key || typeof key !== 'string' || !key.trim()) {
    localStorage.removeItem('gemini_api_key');
    localStorage.removeItem('GEMINI_API_KEY');
  } else {
    localStorage.setItem('gemini_api_key', key.trim());
  }
}

/**
 * Clear stored API key
 */
export function clearStoredApiKey() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('gemini_api_key');
  localStorage.removeItem('GEMINI_API_KEY');
}

/**
 * Check if a non-empty API key is present
 */
export function hasConfiguredApiKey() {
  const key = getStoredApiKey();
  return Boolean(key && key.trim().length > 10);
}

/**
 * Map polymer type to resin identification code
 */
function getResinCode(polymer) {
  switch (polymer) {
    case 'PET': return 1;
    case 'HDPE': return 2;
    case 'LDPE': return 4;
    case 'PP': return 5;
    case 'PS': return 6;
    default: return 7;
  }
}

/**
 * Compresses an image client-side via HTML5 Canvas
 * Strips EXIF metadata, downsizes to max 1024x1024, and outputs JPEG Base64
 */
export async function compressImage(file, maxWidth = SCANNER_CONFIG.MAX_WIDTH, maxHeight = SCANNER_CONFIG.MAX_HEIGHT, quality = SCANNER_CONFIG.JPEG_QUALITY) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      return reject(new Error('Selected file must be an image (JPEG, PNG, WebP)'));
    }

    const originalSizeBytes = file.size;
    const reader = new FileReader();

    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const base64Data = dataUrl.split(',')[1];
        const compressedSizeBytes = Math.round((base64Data.length * 3) / 4);

        resolve({
          dataUrl,
          base64: base64Data,
          mimeType,
          width,
          height,
          originalSizeBytes,
          compressedSizeBytes,
          compressionRatio: Number((compressedSizeBytes / originalSizeBytes).toFixed(2))
        });
      };
      img.onerror = () => reject(new Error('Failed to decode image file'));
      img.src = e.target.result;
    };

    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Scans a compressed image with Gemini 3.8 Flash (with automatic 3.5 Flash Lite fallback)
 * Returns structured JSON:
 *   - isPlastic: boolean (false if screenshot, non-plastic, face, etc.)
 *   - detectedObject: string
 *   - plasticType: string or null
 *   - resinCode: number or null
 *   - cleanlinessGrade: string or null
 *   - contaminationFlags: string[]
 *   - confidenceScore: number
 *   - instructions: string
 */
export async function scanRecyclableImage(compressedImage, options = {}) {
  const apiKey = options.apiKey || getStoredApiKey();

  // If no API key is configured, explicitly report NO_API_KEY error
  if (!apiKey) {
    return {
      success: false,
      errorType: 'NO_API_KEY',
      message: 'No Gemini API key configured. Please enter your Google AI Studio API key in Scanner Settings.',
      isPlastic: false,
      scannedAt: new Date().toISOString()
    };
  }

  // If device is offline, explicitly report OFFLINE error
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      success: false,
      errorType: 'OFFLINE',
      message: 'Device is offline. Gemini multimodal analysis requires an active internet connection.',
      isPlastic: false,
      scannedAt: new Date().toISOString()
    };
  }

  const prompt = `You are an expert waste sorting and recycling assistant for EcoPlastic community depots.
Analyze this image carefully.

FIRST: Determine whether this image depicts real, physical plastic waste (such as bottles, containers, jugs, bags, caps, packaging, or scrap plastic).
- Physical plastic waste item => isPlastic: true
- Screenshots of apps or websites, UI controls, illustrations, drawings, photos of text/paper/documents, photos of humans/faces, animals, landscapes, or non-plastic items (metal cans, glass jars, bare food, organic waste, ceramic) => isPlastic: false

SECOND: Return a JSON object with EXACTLY these fields:
1. "isPlastic": boolean. Set to true ONLY if physical plastic waste is visible. Otherwise false.
2. "detectedObject": string. A concise, accurate description of what is actually shown in the image (e.g. "Web Application Screenshot", "Smartphone UI", "Human Face", "Cardboard Box", "Clear PET Water Bottle", "HDPE Milk Jug", "PP Food Container", "Aluminum Can").
3. "plasticType": string or null. If isPlastic is true, must be one of ["PET", "HDPE", "LDPE", "PP", "PS", "Other"]. If isPlastic is false, must be null.
4. "resinCode": integer or null. The Resin Identification Code (1 for PET, 2 for HDPE, 3 for PVC/Other, 4 for LDPE, 5 for PP, 6 for PS, 7 for Other). If isPlastic is false, must be null.
5. "cleanlinessGrade": string or null. If isPlastic is true, must be one of ["Clean / Rinsed", "Light Residue", "Contaminated / Needs Washing"]. If isPlastic is false, must be null.
6. "contaminationFlags": array of strings. Labels of any foreign materials, attachments, or residues (e.g. ["food_residue", "paper_label", "liquid_inside", "metal_cap"]). If none or if not plastic, return [].
7. "confidenceScore": number between 0.0 and 1.0 indicating confidence in this assessment.
8. "instructions": string. If isPlastic is true, provide practical depot preparation instructions (e.g. "Rinse container thoroughly and flatten to conserve space."). If isPlastic is false, state clearly why this item cannot be deposited (e.g. "No plastic item detected — please upload a clear photo of plastic waste.").

Respond ONLY with valid JSON. Do not include markdown code block backticks or commentary outside the JSON.`;

  const payload = {
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: compressedImage.mimeType,
              data: compressedImage.base64
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 512,
      responseMimeType: "application/json"
    }
  };

  try {
    const { data, modelUsed } = await callGeminiWithFallback(apiKey, payload);
    const providerName = modelUsed === 'gemini-3.5-flash-lite' ? 'Gemini-3.5-Flash-Lite' : 'Gemini-3.8-Flash';

    const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!candidate) {
      return {
        success: false,
        errorType: 'EMPTY_RESPONSE',
        message: 'Gemini API returned an empty response. Please re-take or re-upload your photo.',
        isPlastic: false,
        scannedAt: new Date().toISOString()
      };
    }

    let parsed;
    try {
      parsed = JSON.parse(candidate);
    } catch (parseErr) {
      const match = candidate.match(/\{[\s\S]*\}/);
      if (match) {
        parsed = JSON.parse(match[0]);
      } else {
        return {
          success: false,
          errorType: 'PARSE_ERROR',
          message: 'Unable to parse structured JSON from Gemini response.',
          rawOutput: candidate,
          isPlastic: false,
          scannedAt: new Date().toISOString()
        };
      }
    }

    const isPlastic = Boolean(parsed.isPlastic);
    const detectedObject = parsed.detectedObject || (isPlastic ? 'Plastic Item' : 'Non-plastic Item');

    if (!isPlastic) {
      return {
        success: true,
        isPlastic: false,
        provider: providerName,
        modelUsed,
        detectedObject,
        confidenceScore: typeof parsed.confidenceScore === 'number' ? Math.min(1, Math.max(0, parsed.confidenceScore)) : 0.9,
        instructions: parsed.instructions || 'No plastic item detected — please upload a clear photo of plastic waste.',
        scannedAt: new Date().toISOString()
      };
    }

    // Physical plastic detected
    const normalizedType = SCANNER_CONFIG.ALLOWED_POLYMERS.includes(parsed.plasticType)
      ? parsed.plasticType
      : 'Other';

    const normalizedCleanliness = SCANNER_CONFIG.CLEANLINESS_GRADES.includes(parsed.cleanlinessGrade)
      ? parsed.cleanlinessGrade
      : 'Clean / Rinsed';

    const resin = typeof parsed.resinCode === 'number'
      ? parsed.resinCode
      : getResinCode(normalizedType);

    return {
      success: true,
      isPlastic: true,
      provider: providerName,
      modelUsed,
      detectedObject,
      plasticType: normalizedType,
      resinCode: resin,
      commonItemName: detectedObject || `${normalizedType} Plastic Item`,
      cleanlinessGrade: normalizedCleanliness,
      contaminationFlags: Array.isArray(parsed.contaminationFlags) ? parsed.contaminationFlags : [],
      confidenceScore: typeof parsed.confidenceScore === 'number' ? Math.min(1, Math.max(0, parsed.confidenceScore)) : 0.92,
      instructions: parsed.instructions || 'Rinse container thoroughly and remove any non-plastic attachments before depot drop-off.',
      scannedAt: new Date().toISOString()
    };
  } catch (err) {
    if (err.name === 'GeminiApiError' || typeof err.status === 'number') {
      return {
        success: false,
        errorType: 'API_ERROR',
        status: err.status,
        message: err.message,
        isPlastic: false,
        scannedAt: new Date().toISOString()
      };
    }
    return {
      success: false,
      errorType: 'NETWORK_ERROR',
      message: `Network or runtime error connecting to Gemini API: ${err.message}`,
      isPlastic: false,
      scannedAt: new Date().toISOString()
    };
  }
}
