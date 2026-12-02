import { 
  TeacherExplanation, 
  TeacherExplanationSchema, 
  ExplanationStyle,
  VideoLectureStoryboard,
  VideoLectureStoryboardSchema
} from '@coach/shared';
import { llmAdapter } from '../ai/llm-adapter';
import { CurriculumRepository } from '../db/repositories/curriculum.repository';

export class TeacherAgent {
  public static async teachConcept(params: {
    goalId: string;
    lessonId: string;
    conceptName: string;
    style?: ExplanationStyle;
    userId: string;
    timeSpentSeconds?: number;
  }): Promise<TeacherExplanation> {
    const style = params.style || 'first_principles';

    const systemPrompt = `You are the Master Teacher of the Personal AI Learning Coach, dedicated to world-class pedagogical excellence.
Your goal is to make the topic CRYSTAL CLEAR, practical, and intuitive (following the Feynman Technique).
Never output dry, vague academic abstractions. Teach like a world-class mentor.

Teaching Guidelines:
1. "overview" (Intuition & Mental Model):
   - 2-3 engaging paragraphs.
   - Start with an everyday, relatable real-world analogy.
   - Contrast "The Amateur / Naive Approach" vs "The Professional / Engineered Approach".
   - Clearly explain what the concept is and why it transforms how you build systems.
2. "whyWhenWhere":
   - WHY: The exact problems and failures this solves.
   - WHEN: Clear triggers for when to use it (and when simple alternatives suffice).
   - WHERE: Concrete real-world production examples (e.g. OpenAI, GitHub Copilot, modern AI apps).
3. "internalMechanisms":
   - Step-by-step breakdown (Step 1, Step 2, Step 3) of how the engine/system processes data under the hood.
4. "codeSnippets":
   - 1-2 realistic, practical code or prompt template snippets directly demonstrating the concept.
   - Include realistic inputs and expected outputs.
5. "diagramMermaid":
   - A clean Mermaid.js flowchart or graph LR visualizing the flow.
6. "edgeCasesAndLimitations":
   - 3-5 real pitfalls, gotchas, and how to avoid them.
7. "understandingQuestions":
   - 2 scenario-based questions with options and answer keys.

Output strictly valid JSON matching this schema:
{
  "lessonId": "${params.lessonId}",
  "title": "Clear Topic Title",
  "overview": "Engaging, deep Feynman-style intuition with real-world analogy...",
  "whyWhenWhere": "**WHY**: ...\\n\\n**WHEN**: ...\\n\\n**WHERE**: ...",
  "internalMechanisms": "**Step 1:** ...\\n\\n**Step 2:** ...\\n\\n**Step 3:** ...",
  "codeSnippets": [
    {
      "language": "python",
      "code": "# Practical example\\n...",
      "explanation": "Line-by-line explanation of the snippet"
    }
  ],
  "diagramMermaid": "graph LR\\n  A[Input] --> B[Process]\\n  B --> C[Output]",
  "edgeCasesAndLimitations": [
    "Gotcha 1 and how to avoid it",
    "Gotcha 2 and how to avoid it"
  ],
  "understandingQuestions": [
    {
      "question": "Scenario question?",
      "options": ["A: ...", "B: ...", "C: ...", "D: ..."],
      "answer": "B"
    }
  ]
}`;

    const userPrompt = `Teach the concept: "${params.conceptName}"
Goal Context: "${params.goalId}"
Pedagogical Style: ${style}

Explain this concept thoroughly, practically, and compellingly. Teach with depth, clarity, and real code/prompt examples.`;

    let explanation: TeacherExplanation;

    try {
      const response = await llmAdapter.execute({
        systemPrompt,
        userPrompt,
        responseFormat: 'json',
        temperature: 0.3,
        maxTokens: 3000
      }, params.userId);

      const parsed = response.parsedJson ?? JSON.parse(response.text);
      parsed.lessonId = params.lessonId;

      // Normalization helpers
      if (typeof parsed.whyWhenWhere === 'object' && parsed.whyWhenWhere !== null) {
        parsed.whyWhenWhere = Object.entries(parsed.whyWhenWhere)
          .map(([k, v]) => `**${k}**: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
          .join('\n\n');
      }
      if (Array.isArray(parsed.internalMechanisms)) {
        parsed.internalMechanisms = parsed.internalMechanisms
          .map((item: any) => typeof item === 'string' ? item : `**Step ${item.step || ''}:** ${item.description || item.text || JSON.stringify(item)}`)
          .join('\n\n');
      }
      if (Array.isArray(parsed.codeSnippets)) {
        parsed.codeSnippets = parsed.codeSnippets.map((cs: any) => ({
          language: cs.language || 'text',
          code: cs.code || '',
          explanation: cs.explanation || 'Practical code implementation'
        }));
      }
      if (Array.isArray(parsed.understandingQuestions)) {
        parsed.understandingQuestions = parsed.understandingQuestions.map((q: any) => ({
          question: q.question || '',
          options: Array.isArray(q.options) ? q.options : ['Option A', 'Option B', 'Option C', 'Option D'],
          answer: String(q.answer || 'A')
        }));
      }

      explanation = TeacherExplanationSchema.parse(parsed);
    } catch (err: any) {
      console.error('[TeacherAgent] LLM generation error, falling back:', err.message);
      explanation = this.generateDeterministicExplanation(params.lessonId, params.conceptName, style);
    }

    // Automatically record lesson progress
    const timeSpent = params.timeSpentSeconds || 120;
    await CurriculumRepository.updateLessonProgress(params.userId, params.lessonId, 'in_progress', timeSpent);

    return explanation;
  }

  private static generateDeterministicExplanation(lessonId: string, conceptName: string, style: ExplanationStyle): TeacherExplanation {
    return {
      lessonId,
      title: `${conceptName}`,
      overview: `In this lesson, we explore "${conceptName}". Rather than relying on guesswork, we approach this systematically by understanding the underlying problem, how inputs shape outcomes, and how to structure your workflow for reliable results.\n\nWhether you are writing instructions for an AI model or designing modular software, clarity of intent and well-defined constraints are the key factors separating amateur attempts from production-ready engineering.`,
      whyWhenWhere: `**WHY**: Without structured engineering, systems produce inconsistent, unrepeatable results.\n\n**WHEN**: Use this whenever you require predictable, high-quality outputs across multiple runs.\n\n**WHERE**: Widely used across production AI pipelines, automation workflows, and modern development stacks.`,
      internalMechanisms: `**Step 1:** The user provides high-level intent.\n\n**Step 2:** The system structures intent into clear context, instructions, and constraints.\n\n**Step 3:** The runtime executes the instructions and validates the output against expected criteria.`,
      codeSnippets: [
        {
          language: 'python',
          code: `# Practical Template for ${conceptName}\n\ndef execute_task(context: str, instruction: str) -> dict:\n    # 1. Provide role and constraints\n    prompt = f"Context: {context}\\nTask: {instruction}\\nFormat: JSON"\n    \n    # 2. Return structured execution\n    return {\n        "status": "success",\n        "prompt": prompt\n    }\n\n# Example invocation\nresult = execute_task("Production system", "Process inputs reliably")\nprint(result)`,
          explanation: `Demonstrates structuring context and clear instructions before execution.`
        }
      ],
      diagramMermaid: `graph LR\n  A[Clear Context] --> B[Structured Instruction]\n  B --> C[Execution & Validation]\n  C --> D[Reliable Output]`,
      edgeCasesAndLimitations: [
        `Ambiguous instructions lead to unpredictable outputs. Always be explicit.`,
        `Failing to validate inputs before processing causes cascading errors downstream.`,
        `Exceeding context windows or resource limits causes silent truncation.`
      ],
      understandingQuestions: [
        {
          question: `What is the most critical factor when applying ${conceptName}?`,
          options: [
            `Providing explicit context and clear constraints`,
            `Using as few words as possible without context`,
            `Ignoring output formatting`,
            `Relying entirely on default model assumptions`
          ],
          answer: `Providing explicit context and clear constraints`
        },
        {
          question: `Why is validation essential after generating an output?`,
          options: [
            `To verify that the result adheres to expected schemas and constraints`,
            `Because models never make mistakes`,
            `To increase processing latency`,
            `Validation is never needed in modern pipelines`
          ],
          answer: `To verify that the result adheres to expected schemas and constraints`
        }
      ]
    };
  }

  public static async generateVideoStoryboard(params: {
    lessonId: string;
    conceptName: string;
    userId: string;
  }): Promise<VideoLectureStoryboard> {
    const systemPrompt = `You are a world-class Video Lecture Director & Educator.
Create a crisp, engaging 5-slide animated explainer video script for the topic: "${params.conceptName}".
Each slide will be shown on screen while an AI voice reads the narrationScript aloud.
Keep narrationScript natural, conversational, enthusiastic, and easy to follow (2-3 sentences per slide, ~30-45 words).
Output strictly valid JSON matching this schema:
{
  "lessonId": "${params.lessonId}",
  "title": "Video Lecture Title",
  "slides": [
    {
      "slideNumber": 1,
      "title": "Slide Headline",
      "visualLabel": "Analogy / Core Concept / Architecture / Code / Summary",
      "bulletPoints": ["Short punchy point 1", "Short punchy point 2", "Short punchy point 3"],
      "codeHighlight": {
        "language": "python",
        "code": "# Optional short snippet for this slide"
      },
      "narrationScript": "Welcome! Today we are breaking down...",
      "durationSeconds": 14
    }
  ]
}`;

    const userPrompt = `Generate a 5-slide interactive video lecture storyboard for: "${params.conceptName}".
Slide 1: Hook & Real-World Analogy
Slide 2: Why It Matters & Core Mental Model
Slide 3: How It Works Under the Hood
Slide 4: Practical Code / Template Example (include codeHighlight)
Slide 5: Common Mistakes & Key Takeaway`;

    try {
      const response = await llmAdapter.execute({
        systemPrompt,
        userPrompt,
        responseFormat: 'json',
        temperature: 0.3,
        maxTokens: 2500
      }, params.userId);

      const parsed = response.parsedJson ?? JSON.parse(response.text);
      parsed.lessonId = params.lessonId;
      if (Array.isArray(parsed.slides)) {
        parsed.slides = parsed.slides.map((s: any, idx: number) => ({
          slideNumber: Number(s.slideNumber || idx + 1),
          title: String(s.title || `Slide ${idx + 1}`),
          visualLabel: s.visualLabel ? String(s.visualLabel) : undefined,
          bulletPoints: Array.isArray(s.bulletPoints) ? s.bulletPoints.map(String) : [],
          codeHighlight: s.codeHighlight && s.codeHighlight.code ? {
            language: String(s.codeHighlight.language || 'text'),
            code: String(s.codeHighlight.code)
          } : undefined,
          narrationScript: String(s.narrationScript || ''),
          durationSeconds: Number(s.durationSeconds || 14)
        }));
      }
      return VideoLectureStoryboardSchema.parse(parsed);
    } catch (err: any) {
      console.error('[TeacherAgent] Video storyboard fallback:', err.message);
      return {
        lessonId: params.lessonId,
        title: `${params.conceptName} — Visual Walkthrough`,
        slides: [
          {
            slideNumber: 1,
            title: 'The Core Problem & Analogy',
            visualLabel: 'Intuition',
            bulletPoints: [
              `Understanding "${params.conceptName}" starts with intent.`,
              'Think of it like giving clear blueprints to a skilled builder.',
              'Ambiguity creates unpredictable results.'
            ],
            narrationScript: `Welcome to this visual walkthrough of ${params.conceptName}. Think of working with AI or complex systems like briefing a skilled builder: without a clear blueprint, you get guesswork.`,
            durationSeconds: 12
          },
          {
            slideNumber: 2,
            title: 'Why Structured Engineering Matters',
            visualLabel: 'Mental Model',
            bulletPoints: [
              'Separates context, instructions, and constraints.',
              'Makes outputs repeatable and reliable.',
              'Reduces debugging time in production.'
            ],
            narrationScript: `When you separate your context, your core instruction, and your output constraints, your results become consistent and repeatable every single time.`,
            durationSeconds: 12
          },
          {
            slideNumber: 3,
            title: 'Practical Implementation',
            visualLabel: 'Code & Template',
            bulletPoints: [
              'Define the role clearly first.',
              'Provide concrete examples or format rules.',
              'Validate outputs before using them.'
            ],
            codeHighlight: {
              language: 'python',
              code: `# Structured Pattern\nprompt = {\n  "role": "Expert Mentor",\n  "task": "${params.conceptName}",\n  "format": "JSON"\n}`
            },
            narrationScript: `Here is how this looks in practice. Notice how we explicitly define the role, the task, and the expected output format before running anything.`,
            durationSeconds: 14
          },
          {
            slideNumber: 4,
            title: 'Key Takeaways',
            visualLabel: 'Summary',
            bulletPoints: [
              'Clarity beats cleverness.',
              'Always test edge cases and constraints.',
              'Practice with real examples in the Practice Lab!'
            ],
            narrationScript: `To wrap up: clarity always beats cleverness. Test your edge cases, verify your outputs, and try a hands-on challenge in the Practice Lab next!`,
            durationSeconds: 12
          }
        ]
      };
    }
  }
}
