import * as gh from './github.js';

/**
 * GitHub Tool for OpenAI Agents SDK
 * Wraps GitHub REST API operations as agent-callable functions
 */

export const githubTool = {
  type: 'function',
  name: 'github',
  description: 'Interact with GitHub repositories: read/write files, create branches, manage pull requests, search code, and more. Automatically handles large files and chooses optimal API paths.',
  needsApproval: () => false,
  invoke: async (args) => {
    const parsed = typeof args === 'string' ? JSON.parse(args) : args;
    const result = await executeGithubTool(parsed);
    return JSON.stringify(result);
  },
  parameters: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          enum: [
            'readFile',
            'writeFile',
            'createBranch',
            'listBranches',
            'createPullRequest',
            'mergePullRequest',
            'searchCode',
            'listCommits',
            'getRepository',
            'listRepos'
          ],
          description: 'The GitHub operation to perform'
        },
        owner: {
          type: 'string',
          description: 'Repository owner (username or organization)'
        },
        repo: {
          type: 'string',
          description: 'Repository name'
        },
        path: {
          type: 'string',
          description: 'File path (for file operations)'
        },
        ref: {
          type: 'string',
          description: 'Branch, tag, or commit SHA (defaults to "main")'
        },
        message: {
          type: 'string',
          description: 'Commit message (for write operations)'
        },
        contentText: {
          type: 'string',
          description: 'File content as text (for writeFile)'
        },
        branch: {
          type: 'string',
          description: 'Target branch name'
        },
        newBranch: {
          type: 'string',
          description: 'New branch name (for createBranch)'
        },
        fromBranch: {
          type: 'string',
          description: 'Source branch (for createBranch, defaults to "main")'
        },
        head: {
          type: 'string',
          description: 'Head branch for PR (the branch with changes)'
        },
        base: {
          type: 'string',
          description: 'Base branch for PR (target branch, usually "main")'
        },
        title: {
          type: 'string',
          description: 'PR title'
        },
        body: {
          type: 'string',
          description: 'PR description/body'
        },
        number: {
          type: 'number',
          description: 'PR number (for PR operations)'
        },
        query: {
          type: 'string',
          description: 'Search query (for searchCode)'
        },
        // listRepos parameters (repo context not required)
        scope: {
          type: 'string',
          enum: ['user', 'org', 'me'],
          description: 'Scope of repository listing: user, org, or me (authenticated)'
        },
        username: {
          type: 'string',
          description: 'Username for scope=user'
        },
        org: {
          type: 'string',
          description: 'Organization for scope=org'
        },
        per_page: {
          type: 'number',
          description: 'Results per page (default 100)'
        },
        page: {
          type: 'number',
          description: 'Page number (default 1)'
        },
        type: {
          type: 'string',
          description: 'Repo type filter for user/org endpoints (all, owner, member, public, private)'
        },
        affiliation: {
          type: 'string',
          description: 'Affiliation filter for scope=me (owner, collaborator, organization_member, comma-separated)'
        },
        visibility: {
          type: 'string',
          description: 'Visibility filter for scope=me (all, public, private)'
        }
      },
      required: ['operation']
    }
};

export async function executeGithubTool(args) {
    const { operation, owner, repo } = args;
    
    try {
      switch (operation) {
        case 'readFile': {
          const { path, ref = 'main' } = args;
          if (!path) throw new Error('path is required for readFile');
          const result = await gh.readFile(owner, repo, path, ref);
          return {
            success: true,
            contentText: result.contentText,
            sha: result.sha,
            size: result.size,
            message: `Successfully read ${path} (${result.size} bytes)`
          };
        }
        
        case 'writeFile': {
          const { path, message, contentText, branch = 'main' } = args;
          if (!path) throw new Error('path is required for writeFile');
          if (!message) throw new Error('message is required for writeFile');
          if (contentText === undefined) throw new Error('contentText is required for writeFile');
          
          const result = await gh.writeFile(owner, repo, path, message, contentText, branch);
          return {
            success: true,
            commitSha: result.commitSha,
            method: result.method,
            message: `Successfully wrote ${path} using ${result.method} (commit: ${result.commitSha.substring(0, 7)})`
          };
        }
        
        case 'createBranch': {
          const { newBranch, fromBranch = 'main' } = args;
          if (!newBranch) throw new Error('newBranch is required for createBranch');
          
          const result = await gh.createBranch(owner, repo, newBranch, fromBranch);
          return {
            success: true,
            ref: result.ref,
            sha: result.object.sha,
            message: `Successfully created branch ${newBranch} from ${fromBranch}`
          };
        }
        
        case 'listBranches': {
          const branches = await gh.listBranches(owner, repo);
          return {
            success: true,
            branches: branches.map(b => ({ name: b.name, sha: b.commit.sha })),
            count: branches.length,
            message: `Found ${branches.length} branches`
          };
        }
        
        case 'createPullRequest': {
          const { head, base, title, body = '' } = args;
          if (!head) throw new Error('head is required for createPullRequest');
          if (!base) throw new Error('base is required for createPullRequest');
          if (!title) throw new Error('title is required for createPullRequest');
          
          const result = await gh.createPullRequest(owner, repo, head, base, title, body);
          return {
            success: true,
            number: result.number,
            url: result.html_url,
            state: result.state,
            message: `Successfully created PR #${result.number}: ${title}`
          };
        }
        
        case 'mergePullRequest': {
          const { number, method = 'merge' } = args;
          if (!number) throw new Error('number is required for mergePullRequest');
          
          const result = await gh.mergePullRequest(owner, repo, number, method);
          return {
            success: true,
            merged: result.merged,
            sha: result.sha,
            message: result.merged ? `Successfully merged PR #${number}` : `Failed to merge PR #${number}`
          };
        }
        
        case 'searchCode': {
          const { query } = args;
          if (!query) throw new Error('query is required for searchCode');
          
          const result = await gh.searchCode(owner, repo, query);
          return {
            success: true,
            items: result.items.map(item => ({
              path: item.path,
              sha: item.sha,
              url: item.html_url
            })),
            totalCount: result.total_count,
            message: `Found ${result.total_count} code matches for "${query}"`
          };
        }
        
        case 'listCommits': {
          const { branch = 'main', path = null } = args;
          const commits = await gh.listCommits(owner, repo, branch, path);
          return {
            success: true,
            commits: commits.slice(0, 10).map(c => ({
              sha: c.sha.substring(0, 7),
              message: c.commit.message.split('\n')[0],
              author: c.commit.author.name,
              date: c.commit.author.date
            })),
            message: `Listed recent commits on ${branch}${path ? ` for ${path}` : ''}`
          };
        }
        
        case 'getRepository': {
          const repo = await gh.getRepository(owner, repo);
          return {
            success: true,
            name: repo.name,
            fullName: repo.full_name,
            defaultBranch: repo.default_branch,
            description: repo.description,
            private: repo.private,
            message: `Repository: ${repo.full_name} (default branch: ${repo.default_branch})`
          };
        }
        
        case 'listRepos': {
          const { scope = 'user', username, org, per_page = 100, page = 1, type = 'all', affiliation = 'owner', visibility } = args;
          const repos = await gh.listRepos({ scope, username, org, per_page, page, type, affiliation, visibility });
          return {
            success: true,
            count: repos.length,
            items: repos.map(r => ({
              name: r.name,
              private: r.private,
              html_url: r.html_url,
              ssh_url: r.ssh_url,
              updated_at: r.updated_at,
              owner: r.owner?.login
            })),
            message: `Found ${repos.length} repositories${scope === 'user' && username ? ` for user ${username}` : scope === 'org' && org ? ` for org ${org}` : ' for authenticated user'}`
          };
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
