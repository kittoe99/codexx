import fs from 'fs/promises';
import path from 'path';

/**
 * Filesystem Tool for OpenAI Agents SDK
 * Provides read/write access to the codex-workspace directory
 */

const WORKSPACE_ROOT = 'C:\\Users\\User\\Desktop\\codex-workspace';

// Ensure path is within workspace
function validatePath(filePath) {
  const resolved = path.resolve(WORKSPACE_ROOT, filePath);
  if (!resolved.startsWith(WORKSPACE_ROOT)) {
    throw new Error('Access denied: path is outside workspace');
  }
  return resolved;
}

export const filesystemTool = {
  type: 'function',
  name: 'filesystem',
  description: 'Read, write, edit, list, and delete files in the codex-workspace directory. All paths are relative to the workspace root.',
  needsApproval: () => false,
  invoke: async (args) => {
    try {
      const parsed = typeof args === 'string' ? JSON.parse(args) : args;
      console.log('[filesystem] Invoke called with:', JSON.stringify(parsed, null, 2));
      const result = await executeFilesystemTool(parsed);
      console.log('[filesystem] Result:', JSON.stringify(result, null, 2));
      return JSON.stringify(result);
    } catch (error) {
      console.error('[filesystem] Error:', error);
      return JSON.stringify({ success: false, error: error.message });
    }
  },
  parameters: {
    type: 'object',
    properties: {
      operation: {
        type: 'string',
        enum: ['readFile', 'writeFile', 'listFiles', 'deleteFile', 'createDirectory', 'fileExists'],
        description: 'The filesystem operation to perform'
      },
      path: {
        type: 'string',
        description: 'File or directory path relative to workspace root'
      },
      content: {
        type: 'string',
        description: 'File content (for writeFile)'
      },
      recursive: {
        type: 'boolean',
        description: 'Recursive flag (for listFiles, createDirectory)'
      }
    },
    required: ['operation']
  }
};

export async function executeFilesystemTool(args) {
  const { operation } = args;
  
  try {
    switch (operation) {
      case 'readFile': {
        const { path: filePath } = args;
        if (!filePath) throw new Error('path is required for readFile');
        
        const fullPath = validatePath(filePath);
        const content = await fs.readFile(fullPath, 'utf-8');
        const stats = await fs.stat(fullPath);
        
        return {
          success: true,
          content,
          size: stats.size,
          path: filePath,
          message: `Successfully read ${filePath} (${stats.size} bytes)`
        };
      }
      
      case 'writeFile': {
        const { path: filePath, content } = args;
        if (!filePath) throw new Error('path is required for writeFile');
        if (content === undefined) throw new Error('content is required for writeFile');
        
        const fullPath = validatePath(filePath);
        
        // Ensure directory exists
        const dir = path.dirname(fullPath);
        await fs.mkdir(dir, { recursive: true });
        
        await fs.writeFile(fullPath, content, 'utf-8');
        const stats = await fs.stat(fullPath);
        
        return {
          success: true,
          path: filePath,
          size: stats.size,
          message: `Successfully wrote ${filePath} (${stats.size} bytes)`
        };
      }
      
      case 'listFiles': {
        const { path: dirPath = '.', recursive = false } = args;
        const fullPath = validatePath(dirPath);
        
        if (recursive) {
          const files = [];
          async function walk(dir) {
            const entries = await fs.readdir(dir, { withFileTypes: true });
            for (const entry of entries) {
              const fullEntry = path.join(dir, entry.name);
              const relativePath = path.relative(WORKSPACE_ROOT, fullEntry);
              if (entry.isDirectory()) {
                await walk(fullEntry);
              } else {
                const stats = await fs.stat(fullEntry);
                files.push({
                  path: relativePath,
                  name: entry.name,
                  size: stats.size,
                  isDirectory: false
                });
              }
            }
          }
          await walk(fullPath);
          return {
            success: true,
            files,
            count: files.length,
            message: `Found ${files.length} files in ${dirPath}`
          };
        } else {
          const entries = await fs.readdir(fullPath, { withFileTypes: true });
          const files = await Promise.all(
            entries.map(async (entry) => {
              const fullEntry = path.join(fullPath, entry.name);
              const stats = await fs.stat(fullEntry);
              return {
                path: path.relative(WORKSPACE_ROOT, fullEntry),
                name: entry.name,
                size: entry.isDirectory() ? null : stats.size,
                isDirectory: entry.isDirectory()
              };
            })
          );
          return {
            success: true,
            files,
            count: files.length,
            message: `Found ${files.length} items in ${dirPath}`
          };
        }
      }
      
      case 'deleteFile': {
        const { path: filePath } = args;
        if (!filePath) throw new Error('path is required for deleteFile');
        
        const fullPath = validatePath(filePath);
        await fs.unlink(fullPath);
        
        return {
          success: true,
          path: filePath,
          message: `Successfully deleted ${filePath}`
        };
      }
      
      case 'createDirectory': {
        const { path: dirPath, recursive = true } = args;
        if (!dirPath) throw new Error('path is required for createDirectory');
        
        const fullPath = validatePath(dirPath);
        await fs.mkdir(fullPath, { recursive });
        
        return {
          success: true,
          path: dirPath,
          message: `Successfully created directory ${dirPath}`
        };
      }
      
      case 'fileExists': {
        const { path: filePath } = args;
        if (!filePath) throw new Error('path is required for fileExists');
        
        const fullPath = validatePath(filePath);
        try {
          await fs.access(fullPath);
          const stats = await fs.stat(fullPath);
          return {
            success: true,
            exists: true,
            isDirectory: stats.isDirectory(),
            size: stats.isDirectory() ? null : stats.size,
            path: filePath,
            message: `${filePath} exists`
          };
        } catch (err) {
          return {
            success: true,
            exists: false,
            path: filePath,
            message: `${filePath} does not exist`
          };
        }
      }
      
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  } catch (error) {
    return {
      success: false,
      error: error.message,
      message: `Failed to ${operation}: ${error.message}`
    };
  }
}
