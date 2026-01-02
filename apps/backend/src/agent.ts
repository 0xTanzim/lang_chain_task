import { HumanMessage } from 'langchain';
import { sqlAgent } from './tools/database';

async function runAgent(query: string) {
  console.log(`\n🚀 Query: "${query}"`);
  console.log("--------------------------------------------------");

  const result = await sqlAgent.stream({
    messages: [
      new HumanMessage(query)
    ]
  }, {
    streamMode: ["updates", 'custom', 'messages']
  });

  let finalAnswer = "";

  for await (const [mode, chunk] of result) {
    if (mode === 'custom') {
      // Custom writer output (thoughts/progress)
      process.stdout.write(`\n[Thought] ${chunk}\n`);
    } else if (mode === 'messages') {
      const msg = chunk[0];
      // Only stream AI message content
      if (msg.getType() === 'ai' && msg.content) {
        const content = typeof msg.content === 'string'
          ? msg.content
          : JSON.stringify(msg.content);

        // If it's a tool call, we don't want to print the raw JSON to the user
        if (!msg.additional_kwargs?.tool_calls) {
          process.stdout.write(content);
          finalAnswer += content;
        }
      }
    }
  }

  console.log("\n\n==================================================");
  console.log("✅ FINAL ANSWER");
  console.log("==================================================");
  console.log(finalAnswer.trim() || "The agent completed its task but didn't provide a summary. Please check the logs above.");
  console.log("==================================================\n");
}

// Example usage
const query = process.argv[2] || "Top 10 students by enrollment";
await runAgent(query);
