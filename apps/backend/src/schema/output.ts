import { z } from 'zod';

export const SearchResponseSchema = z.object({
  answer: z.string().describe("The direct answer to the user's question"),
  sources: z.array(z.object({
    title: z.string().default("Unknown Source"),
    url: z.string().default(""),
    snippet: z.string().describe("A brief snippet from the source. Use empty string if not available.").default("")
  })).describe("List of sources used to generate the answer").default([])
});

export const RAGResponseSchema = z.object({
  answer: z.string().describe("The answer based on internal documents"),
  metadata: z.array(z.object({
    source: z.string().default("Unknown"),
    page: z.number().describe("Page number. Use 0 if not available.").default(0),
    content: z.string().describe("Relevant content snippet. Use empty string if not available.").default("")
  })).describe("Metadata about the documents used").default([])
});

export const CodingResponseSchema = z.object({
  explanation: z.string().describe("Explanation of the code or solution"),
  code: z.string().describe("The generated code snippet").default(""),
  language: z.string().describe("The programming language of the code").default("plaintext"),
  verification: z.string().describe("Result of code execution or verification. Use 'Not verified' if not run.").default("Not verified")
});

export const GeneralResponseSchema = z.object({
  content: z.string().describe("The response content")
});

export const DatabaseResponseSchema = z.object({
  explanation: z.string().describe("Explanation of the data or query"),
  data: z.string().describe("The retrieved data from the database (as a JSON string). Use empty string if no data.").default(""),
  query: z.string().describe("The SQL query executed. Use 'N/A' if no query was run.").default("N/A")
});

export const AnalysisResponseSchema = z.object({
  insights: z.array(z.string()).describe("Key insights derived from the data").default([]),
  summary: z.string().describe("A summary of the analysis"),
  data: z.string().describe("The data used for analysis (as a JSON string). Use empty string if no data.").default("")
});

export const RouterResponseSchema = z.object({
  reasoning: z.string().describe("Brief explanation of why this route was chosen"),
  route: z.enum(["database", "coding", "search", "analysis", "rag", "general"]).describe("The category to route the request to"),
  data_scope: z.enum(["internal", "external"]).describe("Whether the request is for internal business data or external public info"),
  confidence: z.number().min(0).max(1).describe("Confidence score for the routing decision")
});
