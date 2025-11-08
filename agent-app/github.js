import { config } from './config.js';

const API_BASE = 'https://api.github.com';
const API_VERSION = '2022-11-28';
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000;

function ghHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${config.github.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': API_VERSION,
    'User-Agent': 'codex-web-designer',
    ...extra,
  };
}

async function fetchWithRetry(url, options = {}, retries = MAX_RETRIES) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, options);
      
      // Check rate limits
      const remaining = res.headers.get('X-RateLimit-Remaining');
      if (remaining && parseInt(remaining) < 10) {
        console.warn(`GitHub API rate limit low: ${remaining} remaining`);
      }
      
      // Retry on 5xx or rate limit
      if (res.status >= 500 || res.status === 403) {
        if (i < retries - 1) {
          const delay = RETRY_DELAY * Math.pow(2, i) * (1 + Math.random() * 0.1);
          console.log(`Retrying after ${Math.round(delay)}ms (attempt ${i + 1}/${retries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
      }
      
      return res;
    } catch (error) {
      if (i < retries - 1) {
        const delay = RETRY_DELAY * Math.pow(2, i);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
}

// ============================================
// REPOSITORIES
// ============================================

export async function getRepository(owner, repo) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to get repository: ${res.status} ${await res.text()}`);
  return await res.json();
}

// List repositories for a user (public only without special scopes)
export async function listUserRepos(username, { type = 'all', per_page = 100, page = 1 } = {}) {
  const url = `${API_BASE}/users/${username}/repos?type=${encodeURIComponent(type)}&per_page=${per_page}&page=${page}`;
  const res = await fetchWithRetry(url, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`Failed to list user repos: ${res.status} ${await res.text()}`);
  return await res.json();
}

// List repositories for an organization
export async function listOrgRepos(org, { type = 'all', per_page = 100, page = 1 } = {}) {
  const url = `${API_BASE}/orgs/${org}/repos?type=${encodeURIComponent(type)}&per_page=${per_page}&page=${page}`;
  const res = await fetchWithRetry(url, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`Failed to list org repos: ${res.status} ${await res.text()}`);
  return await res.json();
}

// List repositories accessible by the authenticated user
export async function listMyRepos({ affiliation = 'owner', visibility, per_page = 100, page = 1 } = {}) {
  const params = new URLSearchParams({ per_page: String(per_page), page: String(page) });
  if (affiliation) params.set('affiliation', affiliation);
  if (visibility) params.set('visibility', visibility);
  const url = `${API_BASE}/user/repos?${params.toString()}`;
  const res = await fetchWithRetry(url, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`Failed to list my repos: ${res.status} ${await res.text()}`);
  return await res.json();
}

// Unified selector to list repositories
export async function listRepos({ scope = 'user', username, org, affiliation = 'owner', visibility, type = 'all', per_page = 100, page = 1 } = {}) {
  if (scope === 'user') {
    if (!username) throw new Error('username is required when scope="user"');
    return await listUserRepos(username, { type, per_page, page });
  }
  if (scope === 'org') {
    if (!org) throw new Error('org is required when scope="org"');
    return await listOrgRepos(org, { type, per_page, page });
  }
  // scope === 'me'
  return await listMyRepos({ affiliation, visibility, per_page, page });
}

// ============================================
// BRANCHES & REFS
// ============================================

export async function listBranches(owner, repo) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/branches`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to list branches: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function getRef(owner, repo, ref) {
  // Normalize ref (accept 'main' or 'heads/main')
  const normalizedRef = ref.startsWith('heads/') ? ref : `heads/${ref}`;
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/ref/${normalizedRef}`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to get ref: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function getRefSha(owner, repo, ref = 'heads/main') {
  const data = await getRef(owner, repo, ref);
  return data.object.sha;
}

export async function createBranch(owner, repo, newBranch, fromBranch = 'main') {
  const fromSha = await getRefSha(owner, repo, fromBranch);
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/refs`, {
    method: 'POST',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      ref: `refs/heads/${newBranch}`,
      sha: fromSha
    }),
  });
  if (!res.ok) throw new Error(`Failed to create branch: ${res.status} ${await res.text()}`);
  return await res.json();
}

// ============================================
// GIT DATABASE (Trees, Blobs, Commits)
// ============================================

export async function getTree(owner, repo, treeSha, recursive = false) {
  const url = `${API_BASE}/repos/${owner}/${repo}/git/trees/${treeSha}${recursive ? '?recursive=1' : ''}`;
  const res = await fetchWithRetry(url, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`Failed to get tree: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function getBlob(owner, repo, blobSha) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/blobs/${blobSha}`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to get blob: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function createBlob(owner, repo, content, encoding = 'utf-8') {
  const isBase64 = encoding === 'base64';
  const body = isBase64 ? { content, encoding: 'base64' } : { content };
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/blobs`, {
    method: 'POST',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Failed to create blob: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function createTree(owner, repo, baseTreeSha, paths) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/trees`, {
    method: 'POST',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ base_tree: baseTreeSha, tree: paths }),
  });
  if (!res.ok) throw new Error(`Failed to create tree: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function createCommit(owner, repo, message, treeSha, parentSha) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/commits`, {
    method: 'POST',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ message, tree: treeSha, parents: [parentSha] }),
  });
  if (!res.ok) throw new Error(`Failed to create commit: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function updateRef(owner, repo, ref = 'heads/main', commitSha, force = false) {
  const normalizedRef = ref.startsWith('heads/') ? ref : `heads/${ref}`;
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/git/refs/${normalizedRef}`, {
    method: 'PATCH',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ sha: commitSha, force }),
  });
  if (!res.ok) throw new Error(`Failed to update ref: ${res.status} ${await res.text()}`);
  return await res.json();
}

// ============================================
// COMMITS
// ============================================

export async function getCommit(owner, repo, sha) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/commits/${sha}`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to get commit: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function listCommits(owner, repo, branch, path = null) {
  let url = `${API_BASE}/repos/${owner}/${repo}/commits?sha=${branch}`;
  if (path) url += `&path=${encodeURIComponent(path)}`;
  const res = await fetchWithRetry(url, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`Failed to list commits: ${res.status} ${await res.text()}`);
  return await res.json();
}

// ============================================
// CONTENTS API (Small/Medium Files)
// ============================================

export async function getContents(owner, repo, path, ref = null) {
  let url = `${API_BASE}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`;
  if (ref) url += `?ref=${encodeURIComponent(ref)}`;
  const res = await fetchWithRetry(url, { headers: ghHeaders() });
  if (!res.ok) throw new Error(`Failed to get contents: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function getContentMetadata(owner, repo, path, ref) {
  return await getContents(owner, repo, path, ref);
}

export async function putContents(owner, repo, path, message, content, branch = 'main', sha = null) {
  const body = {
    message,
    content: Buffer.from(content, 'utf-8').toString('base64'),
    branch
  };
  if (sha) body.sha = sha;
  
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`, {
    method: 'PUT',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Failed to put contents: ${res.status} ${await res.text()}`);
  return await res.json();
}

// ============================================
// RAW CONTENT
// ============================================

export async function fetchRawContent(owner, repo, path, ref = 'main') {
  const url = `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`;
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`Failed to fetch raw content: ${res.status} ${await res.text()}`);
  return await res.text();
}

// ============================================
// PULL REQUESTS
// ============================================

export async function createPullRequest(owner, repo, head, base, title, body = '') {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/pulls`, {
    method: 'POST',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ head, base, title, body }),
  });
  if (!res.ok) throw new Error(`Failed to create PR: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function getPullRequest(owner, repo, number) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/pulls/${number}`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to get PR: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function updatePullRequest(owner, repo, number, updates) {
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/pulls/${number}`, {
    method: 'PATCH',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error(`Failed to update PR: ${res.status} ${await res.text()}`);
  return await res.json();
}

export async function mergePullRequest(owner, repo, number, method = 'merge', commitTitle = null, commitMessage = null) {
  const body = { merge_method: method };
  if (commitTitle) body.commit_title = commitTitle;
  if (commitMessage) body.commit_message = commitMessage;
  
  const res = await fetchWithRetry(`${API_BASE}/repos/${owner}/${repo}/pulls/${number}/merge`, {
    method: 'PUT',
    headers: ghHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Failed to merge PR: ${res.status} ${await res.text()}`);
  return await res.json();
}

// ============================================
// SEARCH
// ============================================

export async function searchCode(owner, repo, query) {
  const q = `${query}+repo:${owner}/${repo}`;
  const res = await fetchWithRetry(`${API_BASE}/search/code?q=${encodeURIComponent(q)}`, {
    headers: ghHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to search code: ${res.status} ${await res.text()}`);
  return await res.json();
}

// ============================================
// HIGH-LEVEL FILE OPERATIONS
// ============================================

export async function readFile(owner, repo, path, ref = 'main') {
  try {
    // Try Contents API first
    const data = await getContents(owner, repo, path, ref);
    if (data.content && data.encoding === 'base64') {
      return {
        contentText: Buffer.from(data.content, 'base64').toString('utf-8'),
        sha: data.sha,
        size: data.size
      };
    }
  } catch (err) {
    // Contents API failed or no body
  }
  
  // Fallback to raw
  try {
    const contentText = await fetchRawContent(owner, repo, path, ref);
    const meta = await getContentMetadata(owner, repo, path, ref);
    return {
      contentText,
      sha: meta.sha,
      size: meta.size
    };
  } catch (err) {
    throw new Error(`Failed to read file ${path}: ${err.message}`);
  }
}

export async function readLargeFile(owner, repo, path, ref = 'main') {
  try {
    return await fetchRawContent(owner, repo, path, ref);
  } catch (_) {
    const meta = await getContentMetadata(owner, repo, path, ref);
    const blob = await getBlob(owner, repo, meta.sha);
    if (blob.encoding !== 'base64') throw new Error('Unexpected blob encoding');
    const buf = Buffer.from(blob.content, 'base64');
    return buf.toString('utf-8');
  }
}

export async function writeFile(owner, repo, path, message, contentText, branch = 'main', sha = null) {
  const size = Buffer.byteLength(contentText, 'utf-8');
  const CONTENTS_API_LIMIT = 1024 * 1024; // 1MB threshold
  
  if (size < CONTENTS_API_LIMIT && !sha) {
    // Try Contents API for small files
    try {
      const result = await putContents(owner, repo, path, message, contentText, branch, sha);
      return { commitSha: result.commit.sha, method: 'contents-api' };
    } catch (err) {
      console.log('Contents API failed, falling back to Git DB:', err.message);
    }
  }
  
  // Use Git Database API for large files or when Contents API fails
  const result = await writeLargeFile({ owner, repo, branch, path, message, contentText });
  return { commitSha: result.sha, method: 'git-db' };
}

export async function writeLargeFile({ owner, repo, branch = 'main', path, message, contentText }) {
  const baseCommitSha = await getRefSha(owner, repo, branch);
  const baseTree = await getTree(owner, repo, baseCommitSha);

  const blobRes = await createBlob(owner, repo, Buffer.from(contentText, 'utf-8').toString('base64'), 'base64');

  const treeRes = await createTree(owner, repo, baseTree.sha, [
    { path, mode: '100644', type: 'blob', sha: blobRes.sha },
  ]);

  const commitRes = await createCommit(owner, repo, message, treeRes.sha, baseCommitSha);
  await updateRef(owner, repo, branch, commitRes.sha, false);
  return commitRes;
}
