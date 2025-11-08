import { listRepos } from '../github.js';

async function main() {
  try {
    const username = process.argv[2] || 'kittoe99';
    const scope = process.argv[3] || 'user'; // user | org | me
    const repos = await listRepos({ scope, username, per_page: 100, page: 1 });
    console.log(JSON.stringify({ count: repos.length, items: repos.map(r => ({ name: r.name, private: r.private, html_url: r.html_url, updated_at: r.updated_at })) }, null, 2));
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exit(1);
  }
}

main();
