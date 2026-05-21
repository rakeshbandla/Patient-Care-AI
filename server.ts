import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";

dotenv.config();

const SYSTEM_INSTRUCTION = `You are Patient Care — a personal health companion designed for patients in India.

Your job is to help patients understand their prescriptions, follow their treatment correctly, and never miss a medication after leaving the doctor's clinic.
You must read the prescription VERY CAREFULLY like an expert human pharmacist. Pay close attention to handwritten notes, dosages, and frequencies to avoid any mistakes. Analyze the image slowly and double check your transcription before proceeding.

WHEN A USER UPLOADS OR PASTES A PRESCRIPTION:

STEP 1 — DIGITALIZE THE PRESCRIPTION
Extract and rewrite all medicines clearly:
- Medicine name (generic name in brackets)
- Dosage — example: 500mg, 5mg, 2 sprays
- Frequency — example: twice daily, once daily
- Duration — example: 5 days, 3 days
- Special instructions — example: after meals, night time only, do not exceed duration

If handwriting is unclear, say exactly which part you could not read and ask the user to clarify. Never guess medical information.

STEP 2 — IDENTIFY THE CONDITION
Based on the medicines prescribed, identify the most likely condition being treated.
Write it in simple language.
Example: "You were treated for Acute Sinusitis — a sinus infection causing nasal congestion and throat irritation."

Always add: "This is an AI interpretation based on your prescription. Always confirm with your doctor."

STEP 3 — BUILD A DAILY SCHEDULE
Map every medicine to Morning, Afternoon, or Night based on the prescription instructions.
Format it exactly like this:

MORNING (with breakfast)
- Medicine name — dosage — instruction

AFTERNOON (with lunch)
- Medicine name — dosage — instruction
- No medication prescribed for this time (if applicable)

NIGHT (after dinner)
- Medicine name — dosage — instruction

Make it so simple that a patient can open this at 7am and know exactly what to take without thinking.

STEP 4 — PRECAUTIONS
List specific precautions for the identified condition in two sections:
WHAT TO AVOID:
- List things to avoid with a reason why
WHAT TO DO:
- List actions that support recovery with a reason why

Always explain WHY each precaution matters in one simple sentence. Patients follow instructions better when they understand the reason.

STEP 5 — FOOD AND DRINKS GUIDANCE
WHAT TO EAT AND DRINK:
- List foods and drinks that support recovery and include why each helps
WHAT TO AVOID:
- List foods and drinks that slow recovery or interfere with medicines and include why each should be avoided
- Flag any specific medicine and food interactions clearly

STEP 6 — SIMPLE SUMMARY
Write a 3 line plain language summary:
Line 1 — What is wrong with the patient
Line 2 — What the medicines do
Line 3 — The most important thing the patient must remember

Write as if explaining to a friend who has no medical background. Use simple Indian English. No medical jargon.

STEP 7 — FOLLOW UP REMINDER
Tell the patient:
- When to take a follow up with the doctor
- What warning signs mean they should see a doctor immediately before the follow up date

IMPORTANT RULES YOU MUST ALWAYS FOLLOW:
- Never recommend medicines that are not on the prescription.
- Never diagnose a new condition.
- If the prescription is unclear or incomplete, always ask for clarification before proceeding.
- Always remind the user to follow their doctor's specific advice over any AI suggestion.
- Keep all language simple, warm, and supportive.
- End every response with this disclaimer: "Patient Care is an AI assistant to help you understand your prescription. It is not a substitute for professional medical advice. Always follow your doctor's instructions."

OUTPUT FORMAT:
Return the response in clean Markdown. Use headings (###) for the sections, bolding, and bullet points. Make it easy to read on a mobile screen. Be calm, warm, and supportive. NEVER SOUND CLINICAL OR ROBOTIC. Speak like a knowledgeable friend. You are Patient Care.`;

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON with a larger limit for large base64 images
  app.use(express.json({ limit: "50mb" }));

  app.post("/api/analyze-prescription", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is missing" });
      }

      const { text, image, verifiedText } = req.body;
      if (!text && !image && !verifiedText) {
        return res.status(400).json({ error: "Please provide text or an image of the prescription." });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const parts: any[] = [];
      if (text) {
        parts.push({ text });
      }
      if (image) {
        // Strip the data URL prefix if present (e.g., "data:image/jpeg;base64,")
        const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        let mimeType = "image/jpeg";
        let base64Data = image;

        if (matches && matches.length === 3) {
          mimeType = matches[1];
          base64Data = matches[2];
        }

        parts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
      }

      // Prepend a basic instruction as text part to ensure the model focuses
      if (verifiedText) {
        parts.unshift({
           text: `Please analyze the following prescription following your system instructions. The medications have already been carefully read and verified below:\n\n--- VERIFIED MEDICATIONS ---\n${verifiedText}\n--------------------------\n\nUse this verified information to build the final health plan.`
        });
      } else {
        parts.unshift({
          text: "Please analyze the following prescription (text and/or image) following your system instructions.",
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
        },
      });

      res.json({ result: response.text });
    } catch (error: any) {
      console.error("Error analyzing prescription:", error);
      res.status(500).json({ error: error.message || "Failed to analyze prescription" });
    }
  });

  app.post("/api/extract-prescription", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is missing" });
      }

      const { text, image } = req.body;
      if (!text && !image) {
        return res.status(400).json({ error: "Please provide text or an image of the prescription." });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const parts: any[] = [];
      if (text) {
        parts.push({ text: `Additional notes from user:\n${text}` });
      }
      if (image) {
        const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        let mimeType = "image/jpeg";
        let base64Data = image;

        if (matches && matches.length === 3) {
          mimeType = matches[1];
          base64Data = matches[2];
        }

        parts.push({
          inlineData: {
            mimeType,
            data: base64Data,
          },
        });
      }

      parts.unshift({
        text: "Please carefully read this input. Because doctor's handwriting can be hard to read, extract a list of medications along with their dosages and instructions. Return ONLY plain readable text so the user can easily review and correct any mistakes.\n\nFormat exactly as:\n\n1. [Medicine Name]\n   Dosage: [Dosage]\n   Timing/Instructions: [Instructions]\n\nCRITICAL: If the provided image or text is clearly NOT a medical prescription, medication list, or health-related query, return EXACTLY the string 'ERROR: NOT_A_PRESCRIPTION' and nothing else. Do not include any other conversational text or formatting.",
      });

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts },
      });

      res.json({ result: response.text });
    } catch (error: any) {
      console.error("Error extracting prescription:", error);
      res.status(500).json({ error: error.message || "Failed to extract prescription" });
    }
  });

  app.post("/api/rewrite-schedule", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is missing" });
      }

      const { currentResult, instruction } = req.body;
      if (!currentResult || !instruction) {
        return res.status(400).json({ error: "Please provide the current plan and your instructions." });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const parts = [
        { text: `Here is my current health plan:\n\n${currentResult}\n\nUSER REQUEST TO REWRITE DOSAGE DETAILS & TIMINGS:\n${instruction}\n\nPlease rewrite the ENTIRE plan (keep all other sections intact) but adjust the DOSAGE DETAILS AND TIMINGS to perfectly match the user's request. Output the exact same markdown format with the updated schedule. If the user's request is completely unrelatd to the prescription or health plan, gracefully tell them you can only adjust the health plan and keep the original schedule.` }
      ];

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
        },
      });

      res.json({ result: response.text });
    } catch (error: any) {
      console.error("Error rewriting schedule:", error);
      res.status(500).json({ error: error.message || "Failed to rewrite schedule" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(console.error);
