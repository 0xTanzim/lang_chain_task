
import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { embeddings } from '../model/embedding';
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf"



async function indexDocuments(documents: Document[]) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  const splits = await splitter.splitDocuments(documents);

  const vectorStore = await PGVectorStore.initialize(embeddings, {
    postgresConnectionOptions: {
      connectionString: process.env.DATABASE_URL
    },
    tableName: "documents",
  });

  await vectorStore.addDocuments(splits);
  console.log(`✅ Indexed ${splits.length} document chunks`);
}



// ========================================
// DOCUMENT LOADERS
// ========================================


// Load PDF from file system
export async function loadPDF(filePath: string) {
  console.log(`📄 Loading PDF: ${filePath}`);
  const loader = new PDFLoader(filePath);
  const docs = await loader.load();
  console.log(`✅ Loaded ${docs.length} pages from PDF`);
  return docs;
}
