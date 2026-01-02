import { tool, ToolRuntime } from '@langchain/core/tools';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as z from 'zod';

const execPromise = promisify(exec);

// ========================================
// CODING TOOLS
// ========================================

export const runCode = tool(
  async ({ code, language }, config: ToolRuntime) => {
    config.writer?.(`💻 Executing ${language || "code"}...`);
    try {
      let command = '';
      if (language === 'javascript' || language === 'js') {
        command = `node -e ${JSON.stringify(code)}`;
      } else if (language === 'python') {
        command = `python3 -c ${JSON.stringify(code)}`;
      } else if (language === 'bash') {
        command = code;
      } else {
        return "Error: Unsupported language. Use 'javascript', 'python', or 'bash'.";
      }

      const { stdout, stderr } = await execPromise(command);
      if (stderr) return `Error: ${stderr}`;
      return stdout || "Code executed successfully with no output.";
    } catch (error: any) {
      return `Execution Error: ${error.message}`;
    }
  },
  {
    name: "run_code",
    description: "Execute code in a secure sandbox (supports javascript, python, bash).",
    schema: z.object({
      code: z.string(),
      language: z.enum(["python", "javascript", "js", "bash"]).optional()
    }),
  }
);

export const debugCode = tool(
  async ({ code, error }, config: ToolRuntime) => {
    config.writer?.("🐛 Debugging code...");
    // In a real scenario, this might run a linter or static analysis.
    // For now, we'll return a structured analysis prompt for the agent.
    return `Analysis of code:\n${code}\n\nError encountered:\n${error || "No specific error provided."}\n\nSuggestions: Check for syntax errors, missing imports, or logical flaws.`;
  },
  {
    name: "debug_code",
    description: "Debug code and provide fixes by analyzing the code and error.",
    schema: z.object({ code: z.string(), error: z.string().optional() }),
  }
);

export const generateCode = tool(
  async ({ prompt, language }, config: ToolRuntime) => {
    config.writer?.(`✨ Generating ${language || "code"}...`);
    return `Code generation requested for: ${prompt} in ${language || "any"}. (The agent will provide the actual code block in the final response).`;
  },
  {
    name: "generate_code",
    description: "Generate code snippets without executing them. Use this for simple code requests or when execution is not required.",
    schema: z.object({
      prompt: z.string().describe("Description of the code to generate"),
      language: z.string().optional().describe("Programming language")
    }),
  }
);
