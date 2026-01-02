
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import fs from 'fs/promises';
import path from 'path';
import { embeddings } from '../model/embedding';

export async function initVectorStore() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is not set');
  }
  const store = await PGVectorStore.initialize(embeddings, {
    postgresConnectionOptions: {
      connectionString: process.env.DATABASE_URL
    },
    tableName: "documents",
    columns: {
      idColumnName: "id",
      vectorColumnName: "vector",
      contentColumnName: "content",
      metadataColumnName: "metadata",
    },
  });
  return store;
}

async function indexDocuments(documents: Document[]) {
  if (documents.length === 0) {
    console.log("⚠️  No documents to index.");
    return;
  }

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  const splits = await splitter.splitDocuments(documents);
  const vectorStore = await initVectorStore();

  await vectorStore.addDocuments(splits);
  console.log(`✅ Indexed ${splits.length} document chunks`);

  // Close the connection explicitly
  try {
    if (vectorStore._client) {
      await vectorStore._client.end();
    }
  } catch (err) {
    // Ignore errors when closing
  }
}

// ========================================
// DOCUMENT LOADERS
// ========================================

// Load PDF from file system
export async function loadPDF(filePath: string) {
  console.log(`📄 Loading PDF: ${filePath}`);
  const loader = new PDFLoader(filePath);
  const docs = await loader.load();
  return docs;
}

// Load Text from file system (Custom Loader)
export async function loadText(filePath: string) {
  console.log(`📝 Loading Text: ${filePath}`);
  const content = await fs.readFile(filePath, 'utf-8');
  return [new Document({
    pageContent: content,
    metadata: { source: path.basename(filePath) }
  })];
}

// Index all files in a directory
export async function indexPublicFolder() {
  // Use import.meta.url to get the directory of the current file, then navigate to the public folder
  const currentDir = path.dirname(new URL(import.meta.url).pathname);
  const publicDir = path.resolve(currentDir, '../../public');

  console.log(`📂 Looking for public folder at: ${publicDir}`);

  const files = await fs.readdir(publicDir);

  let allDocs: Document[] = [];

  for (const file of files) {
    const filePath = path.join(publicDir, file);
    if (file.endsWith('.pdf')) {
      const docs = await loadPDF(filePath);
      allDocs = allDocs.concat(docs);
    } else if (file.endsWith('.txt')) {
      const docs = await loadText(filePath);
      allDocs = allDocs.concat(docs);
    }
  }

  if (allDocs.length > 0) {
    await indexDocuments(allDocs);
  }
}
