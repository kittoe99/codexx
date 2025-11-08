# Codex Web Designer

An autonomous website design and development agent powered by OpenAI Agents SDK and GPT-5 with GitHub integration.

## Features

- 🎨 **Autonomous Web Designer**: AI agent specialized in HTML, CSS, JavaScript, TypeScript, React, and Next.js
- 🔧 **GitHub Integration**: Direct access to 35+ GitHub operations via MCP tools
- 💬 **Modern Chat Interface**: Beautiful, responsive UI with real-time updates
- 📝 **Large File Support**: Read and edit files of any size (bypasses MCP limits)
- 🚀 **Smart Workflows**: Autonomous tool selection, branch management, and PR creation
- 💾 **Session Management**: Maintains conversation context across interactions

## Agent Capabilities

The Codex Web Designer agent can:
- Read, write, create, and edit files in GitHub repositories
- Create branches and pull requests
- Search code and manage issues
- Follow project conventions (framework, package manager, build commands)
- Validate builds, tests, and lints
- Make autonomous decisions about tool usage

## Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- OpenAI API key with Agents SDK access
- GitHub Personal Access Token

## Installation

1. **Navigate to the project directory**:
   ```bash
   cd agent-app
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **API Keys**:
   The application is pre-configured with API keys in `config.js`.
   
   ⚠️ **IMPORTANT**: Change these keys before deploying or sharing!
   
   To update keys later:
   - Edit `config.js` directly, or
   - Copy `config.example.js` to `config.js` and add your keys

## Running the Application

1. **Start the server**:
   ```bash
   npm start
   ```

2. **Open your browser**:
   Navigate to `http://localhost:3000`

3. **Start designing**:
   The agent is ready to help with website design and development tasks!

## Project Structure

```
agent-app/
├── agent.js           # Codex Web Designer agent with system instructions
├── server.js          # Express server with API endpoints
├── github.js          # Large file GitHub API utilities
├── config.js          # API keys configuration (gitignored)
├── config.example.js  # Configuration template
├── package.json       # Dependencies and scripts
├── public/
│   ├── index.html    # Main chat interface
│   ├── app.js        # Chat frontend logic
│   ├── large-file.html  # Large file editor UI
│   └── large-file.js    # File editor logic
├── .gitignore        # Git ignore rules
└── README.md         # This file
```

## API Endpoints

### POST `/api/chat`
Send a message to the Codex Web Designer agent.

**Request**:
```json
{
  "message": "Create a responsive landing page with purple theme",
  "sessionId": "optional-session-id"
}
```

**Response**:
```json
{
  "response": "Agent's response with plan and actions",
  "sessionId": "session-id"
}
```

### POST `/api/reset`
Reset a conversation session.

### POST `/api/github/read`
Read large GitHub files (bypasses MCP size limits).

**Request**:
```json
{
  "owner": "username",
  "repo": "repository",
  "path": "index.html",
  "ref": "main"
}
```

### POST `/api/github/write`
Write large GitHub files using Git Data API.

**Request**:
```json
{
  "owner": "username",
  "repo": "repository",
  "branch": "main",
  "path": "index.html",
  "message": "Update landing page",
  "contentText": "<!DOCTYPE html>..."
}
```

## Usage Examples

Try asking the agent:
- "Create a modern landing page with a purple gradient theme"
- "Update the navigation bar in index.html to be responsive"
- "Add a contact form component with validation"
- "Create a new React component for the hero section"
- "Fix the CSS layout issues in the mobile view"
- "Read the index.html file from kittoe99/codex repository"

## Large File Editor

Access the large file editor at `http://localhost:3000/large-file.html` to:
- Load files of any size from GitHub repositories
- Edit content directly in the browser
- Commit changes back to GitHub
- Bypass MCP tool size limitations

## Agent System Instructions

The Codex Web Designer follows these principles:

### Role & Scope
- Implements website and UI/UX requests across modern web technologies
- Operates autonomously within specified repositories and branches
- Respects project conventions and structure

### Tool Decision Rules
1. Information requests → use readFile or listFiles
2. Minor edits → use writeFile or updateFile
3. New features → use createFile + commitChanges + createPullRequest
4. Validation → run build/tests/lints

### Guardrails
- Never writes outside allowed paths
- Never exposes credentials or secrets
- Uses full overwrite mode for file updates
- Validates changes when possible

### Behavior Flow
1. Interpret request
2. Plan (identify files and tools)
3. Execute (read context, apply edits, commit)
4. Verify (run tests/builds)
5. Report (summarize changes)

## Security Notes

⚠️ **Important**: API keys are stored in `config.js` (gitignored).

**Before deploying or sharing:**
1. Change all API keys in `config.js`
2. Never commit `config.js` to version control
3. Rotate tokens regularly
4. Use minimal required permissions
5. Consider environment variables for production

## Troubleshooting

### Port already in use
Change the port in `config.js`:
```javascript
server: { port: 3001 }
```

### Agent not responding
1. Verify OpenAI API key is valid
2. Check GitHub token has proper permissions
3. Review server logs for errors

### Large file operations failing
1. Ensure GitHub token has repo write access
2. Check file path and branch name are correct
3. Verify repository exists and is accessible

## Development

To customize the agent:
1. Edit system instructions in `agent.js`
2. Add/remove GitHub tools in `allowedTools` array
3. Modify UI in `public/index.html` and `public/app.js`
4. Extend GitHub API utilities in `github.js`

## License

MIT

## Support

For issues or questions, check the OpenAI Agents SDK documentation or create an issue in your repository.
