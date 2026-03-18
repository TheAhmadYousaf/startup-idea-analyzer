exports.handler = async (event, context) => {
    // Only allow POST requests
    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            body: JSON.stringify({ error: 'Method Not Allowed' }),
        };
    }

    let body;
    try {
        body = JSON.parse(event.body);
    } catch (e) {
        return {
            statusCode: 400,
            body: JSON.stringify({ error: 'Invalid JSON body' }),
        };
    }

    const { idea } = body;
    console.log("🛠️ Netlify Function Triggered: /api/validate");
    console.log("💡 Processing idea:", idea ? idea.substring(0, 50) + "..." : "EMPTY");

    if (!idea) {
        return {
            statusCode: 400,
            body: JSON.stringify({ error: 'Business idea is required.' }),
        };
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        console.error("❌ API Key is missing from Environment Variables!");
        return {
            statusCode: 500,
            body: JSON.stringify({ error: 'API key not configured on server.' }),
        };
    }

    const prompt = `You are an experienced startup analyst and venture capitalist. Analyse the following business idea and return a structured JSON response ONLY — no markdown fences, no extra text.

Business Idea:
"${idea}"

Return exactly this JSON shape (all fields are strings unless noted):
{
  "verdict": "GO" | "NO-GO" | "MAYBE",
  "verdictTitle": "short punchy verdict line (max 10 words)",
  "verdictSummary": "2-3 sentence overall assessment",
  "strengths": ["strength 1", "strength 2", "strength 3", "strength 4"],
  "weaknesses": ["weakness 1", "weakness 2", "weakness 3", "weakness 4"],
  "targetAudience": ["audience segment 1", "segment 2", "segment 3"],
  "marketOpportunity": ["opportunity point 1", "point 2", "point 3"],
  "viabilityScore": <integer 1-100>
}`;

    try {
        console.log("📡 Calling Gemini API...");
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        temperature: 0.7,
                        maxOutputTokens: 2048,
                        response_mime_type: "application/json"
                    }
                })
            }
        );

        console.log("📡 Gemini Response Status:", response.status);

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            console.error("❌ Gemini API Error:", errData);
            return {
                statusCode: response.status,
                body: JSON.stringify({ error: errData.error?.message || 'Gemini API Error' }),
            };
        }

        const data = await response.json();

        if (!data.candidates || data.candidates.length === 0) {
            console.error("🚨 Zero candidates returned from Gemini.");
            return {
                statusCode: 500,
                body: JSON.stringify({ error: 'Gemini returned no results.' }),
            };
        }

        const raw = data.candidates[0].content?.parts?.[0]?.text || '';
        console.log("✅ Gemini Success. Data length:", raw.length);

        // Validate that it is valid JSON
        const parsed = JSON.parse(raw);

        return {
            statusCode: 200,
            body: JSON.stringify(parsed),
        };

    } catch (error) {
        console.error('🚨 Internal Function Error:', error);
        return {
            statusCode: 500,
            body: JSON.stringify({ error: 'Internal Server Error: ' + error.message }),
        };
    }
};
