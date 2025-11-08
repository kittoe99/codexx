import { executeFilesystemTool } from './filesystem-tool.js';

async function test() {
  try {
    console.log('Testing filesystem tool...');
    
    // Test writeFile
    const writeResult = await executeFilesystemTool({
      operation: 'writeFile',
      path: 'test.txt',
      content: 'Hello from test!'
    });
    console.log('Write result:', JSON.stringify(writeResult, null, 2));
    
    // Test readFile
    const readResult = await executeFilesystemTool({
      operation: 'readFile',
      path: 'test.txt'
    });
    console.log('Read result:', JSON.stringify(readResult, null, 2));
    
    // Test listFiles
    const listResult = await executeFilesystemTool({
      operation: 'listFiles',
      path: '.'
    });
    console.log('List result:', JSON.stringify(listResult, null, 2));
    
  } catch (err) {
    console.error('ERROR:', err.message);
    console.error('Stack:', err.stack);
  }
  process.exit(0);
}

test();
