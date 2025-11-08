import { runAgentWorkflow } from './agent.js';

async function test() {
  try {
    console.log('Testing agent with file upload simulation...');
    const message = 'Create a simple HTML file called test.html with a heading';
    const result = await runAgentWorkflow(message, []);
    console.log('Success!');
    console.log('Output:', result.output);
  } catch (error) {
    console.error('FULL ERROR:', error);
    console.error('Message:', error.message);
    console.error('Stack:', error.stack);
  }
  process.exit(0);
}

test();
