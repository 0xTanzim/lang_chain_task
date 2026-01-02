import { awaitAllCallbacks } from "@langchain/core/callbacks/promises";
import { HumanMessage } from '@langchain/core/messages';
import { superAgentX } from './graph';


  const drawableGraph = await superAgentX.getGraphAsync();
  console.log("Drawable Graph:", drawableGraph.drawMermaid());



async function runAgent(query: string) {
  console.log(`\n🚀 Query: "${query}"`);
  console.log("--------------------------------------------------");

  const drawableGraph = await superAgentX.getGraphAsync();
  console.log("Drawable Graph:", drawableGraph);
  const subGraph = await superAgentX.getSubgraphsAsync();
  console.log("\n \nSubgraph:", subGraph);


  try {
    const result = await superAgentX.stream({
      messages: [
        new HumanMessage(query)
      ],

    }, {
      streamMode: ["updates", 'custom', 'messages'],
      configurable: {
        thread_id: 'agent-cli-session',
      }
    });

    let finalAnswer = "";

    for await (const [mode, chunk] of result) {
      if (mode === 'custom') {
        process.stdout.write(`\n[Thought] ${chunk}\n`);
      } else if (mode === 'updates') {
        const update = chunk as any;
        const nodeName = Object.keys(update)[0];
        if (update[nodeName] && update[nodeName].finalResult) {
          finalAnswer = update[nodeName].finalResult;
        }
      } else if (mode === 'messages') {
        const [msg, metadata] = chunk;
      }
    }

    console.log("\n\n==================================================");
    console.log("✅ FINAL ANSWER");
    console.log("==================================================");
    console.log(finalAnswer.trim() || "The agent completed its task but didn't provide a summary. Please check the logs above.");
    console.log("==================================================\n");
  } catch (error) {
    console.error("\n❌ Error running agent:", error);
  } finally {
    await awaitAllCallbacks();
    process.exit(0);
  }
}

// Example usage
const query = process.argv[2] || "What is machine learning";
// await runAgent(query);
