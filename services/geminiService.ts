
import { GoogleGenAI, Type } from "@google/genai";
import { Molecule, BondType } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const MOLECULE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    formula: { type: Type.STRING },
    description: { type: Type.STRING },
    score: { type: Type.NUMBER, description: "Performance score from 0-100 relative to the target goal." },
    stability: { type: Type.STRING, description: "stable, volatile, highly-reactive, or theoretical" },
    warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
    properties: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          value: { type: Type.STRING },
          unit: { type: Type.STRING },
          reliability: { type: Type.NUMBER }
        }
      }
    },
    atoms: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          element: { type: Type.STRING },
        },
        required: ["id", "element"],
      },
    },
    bonds: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          source: { type: Type.STRING },
          target: { type: Type.STRING },
          type: { type: Type.STRING },
        },
        required: ["source", "target", "type"],
      },
    },
  },
  required: ["name", "formula", "atoms", "bonds"],
};

export async function discoverMolecule(goal: string, previousBest?: Molecule): Promise<Molecule> {
  const prompt = `
    Role: Senior Computational Chemist & Material Scientist.
    Context: You are operating an automated discovery loop.
    Research Goal: "${goal}"
    
    ${previousBest ? `Previous Best Performance: ${previousBest.name} (${previousBest.formula}) with a score of ${previousBest.score}/100.` : 'Initial discovery phase. Propose a viable starting candidate.'}
    
    Instructions:
    1. Reason through the molecular requirements (e.g., resonance structures, electron-withdrawing groups, steric hindrance).
    2. Propose a structural iteration that specifically targets improving the Performance Score.
    3. Ensure all atoms satisfy their standard valency (C:4, N:3, O:2, H:1, etc.).
    4. Provide 3-5 estimated chemical properties.
    
    Generate the new molecule structure in JSON format.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: MOLECULE_SCHEMA,
        thinkingConfig: { thinkingBudget: 8000 }
      },
    });

    const data = JSON.parse(response.text || '{}');
    if (!data.atoms || data.atoms.length === 0) throw new Error("Invalid structure generated");
    return data as Molecule;
  } catch (error) {
    console.error("Gemini Discovery Error:", error);
    throw error;
  }
}

export async function validateAndAnalyze(molecule: Molecule, goal?: string): Promise<Molecule> {
  const prompt = `
    Analyze this user-defined chemical structure${goal ? ` in the context of: "${goal}"` : ''}:
    Atoms: ${JSON.stringify(molecule.atoms)}
    Bonds: ${JSON.stringify(molecule.bonds)}
    
    Provide a detailed IUPAC-style analysis, stability prediction, and performance scoring.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: MOLECULE_SCHEMA,
      thinkingConfig: { thinkingBudget: 4000 }
    },
  });

  return JSON.parse(response.text || '{}') as Molecule;
}

export async function interpretSketch(base64Image: string): Promise<Molecule> {
  const prompt = "Interpret this hand-drawn chemical diagram. Identify all atoms and bonds. Convert to formal graph notation.";
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: [
      { text: prompt },
      { inlineData: { mimeType: "image/png", data: base64Image } }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: MOLECULE_SCHEMA,
    },
  });

  return JSON.parse(response.text || '{}') as Molecule;
}

export async function interpretShorthand(shorthand: string): Promise<Molecule> {
  const prompt = `Convert this IUPAC name or notation into a full molecular graph: "${shorthand}".`;
  
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: MOLECULE_SCHEMA,
    },
  });

  return JSON.parse(response.text || '{}') as Molecule;
}

export async function generateEquationChallenge(): Promise<{ equation: string; balanced: string }> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: "Create a stoichiometry challenge. JSON: {equation, balanced}",
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          equation: { type: Type.STRING },
          balanced: { type: Type.STRING },
        },
      },
    },
  });
  return JSON.parse(response.text || '{}');
}

export async function checkEquation(unbalanced: string, userBalanced: string): Promise<{ correct: boolean; feedback: string }> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Original: ${unbalanced}. User Balanced: ${userBalanced}. Verify coefficients.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          correct: { type: Type.BOOLEAN },
          feedback: { type: Type.STRING },
        },
      },
    },
  });
  return JSON.parse(response.text || '{}');
}
