import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { initVectorStore } from '../rag';

export const retrieveDocuments = tool(
  async ({ query }, config: any) => {
    config.writer?.("📚 Searching knowledge base...");

    const vectorStore = await initVectorStore();
    const results = await vectorStore.similaritySearch(query, 4);

    if (results.length === 0) {
      return "No relevant documents found in the knowledge base.";
    }

    const formattedResults = results
      .map((doc, i) => {
        const source = doc.metadata.source || "Unknown";
        const page = doc.metadata.loc?.pageNumber || doc.metadata.page || "N/A";
        return `[Document ${i + 1}] (Source: ${source}, Page: ${page})\n${doc.pageContent}`;
      })
      .join("\n\n---\n\n");

    config.writer?.(`✅ Found ${results.length} relevant snippets`);

    return `Retrieved Information:\n\n${formattedResults}`;
  },
  {
    name: "retrieve_documents",
    description: "Search the internal knowledge base for documents, PDFs, and text files to answer questions.",
    schema: z.object({
      query: z.string().describe("The search query to find relevant documents"),
    }),
  }
);
