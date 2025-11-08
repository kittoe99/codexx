const ownerEl = document.getElementById('owner');
const repoEl = document.getElementById('repo');
const refEl = document.getElementById('ref');
const pathEl = document.getElementById('path');
const contentEl = document.getElementById('content');
const messageEl = document.getElementById('message');
const loadBtn = document.getElementById('loadBtn');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');

// Chat elements
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const chatSendBtn = document.getElementById('chatSendBtn');
const chatMessages = document.getElementById('chatMessages');

const livePreview = document.getElementById('livePreview');
const viewportSelect = document.getElementById('viewportSelect');
const autoPreview = document.getElementById('autoPreview');
const refreshPreview = document.getElementById('refreshPreview');
const previewViewportWrapper = document.getElementById('previewViewportWrapper');
const enableSelector = document.getElementById('enableSelector');
const selectorStatus = document.getElementById('selectorStatus');
const selectedElementDiv = document.getElementById('selectedElement');
const elementEditPrompt = document.getElementById('elementEditPrompt');
const elementPromptInput = document.getElementById('elementPromptInput');
const sendElementPrompt = document.getElementById('sendElementPrompt');

// Selected element panel (now integrated into main chat)
const selectedElementCodeSection = document.getElementById('selectedElementCodeSection');
const selectedElementTag = document.getElementById('selectedElementTag');
const selectedElementCode = document.getElementById('selectedElementCode');
const closeSelectedPanel = document.getElementById('closeSelectedPanel');
const copyElementCode = document.getElementById('copyElementCode');
const commitMessage = document.getElementById('commitMessage');
const commitChanges = document.getElementById('commitChanges');
const fileContentSection = document.getElementById('fileContentSection');
const formatCode = document.getElementById('formatCode');
const copyFullCode = document.getElementById('copyFullCode');
const pendingEditsBar = document.getElementById('pendingEditsBar');
const applyPendingEditsBtnHeader = document.getElementById('applyPendingEditsBtn');
const discardPendingEditsBtnHeader = document.getElementById('discardPendingEditsBtn');

let sessionId = 'editor_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
let isProcessing = false;
let pendingCode = null; // Store code waiting to be applied
let pendingElementCode = null; // Store pending element edit
let pendingIsElementEdit = false; // Track if pending edit is element-specific
let previewTimer = null;
let lastHighlightedElement = null;
let selectedElement = null;
let selectedElementHTML = '';
let selectedElementSelector = '';

// ----- Precise unique selector generation -----
function computeUniqueSelector(el, rootDoc) {
  const doc = rootDoc || document;
  if (!el || el.nodeType !== 1) return '';

  const q = (s) => doc.querySelectorAll(s).length;

  if (el.id) {
    const s = `#${cssEscape(el.id)}`;
    if (q(s) === 1) return s;
  }

  const getClasses = (node) => Array.from(node.classList || []).filter(c => c && !c.startsWith('gjs-'));
  const combos = (arr, max = 3) => {
    const out = [];
    const n = Math.min(arr.length, max);
    for (let r = 1; r <= n; r++) {
      const rec = (start, acc) => {
        if (acc.length === r) { out.push(acc.slice()); return; }
        for (let i = start; i < arr.length; i++) rec(i + 1, acc.concat(arr[i]));
      };
      rec(0, []);
    }
    return out;
  };

  const tag = el.tagName.toLowerCase();
  const cls = getClasses(el);
  const classCombos = combos(cls, 3).map(cs => cs.map(c => `.${cssEscape(c)}`).join(''));
  const candidates = [];
  classCombos.forEach(cn => { candidates.push(`${tag}${cn}`); candidates.push(cn); });
  candidates.push(tag);
  for (const c of candidates) { if (q(c) === 1) return c; }

  let anchor = el.parentElement;
  let depth = 0;
  while (anchor && depth < 5) {
    if (anchor.id && q(`#${cssEscape(anchor.id)}`) === 1) {
      const base = `#${cssEscape(anchor.id)}`;
      const steps = [];
      let node = el;
      while (node && node !== anchor) {
        const t = node.tagName.toLowerCase();
        const nodeCls = getClasses(node).slice(0, 2).map(c => `.${cssEscape(c)}`).join('');
        let step = t + nodeCls;
        const p = node.parentElement;
        if (p) {
          const same = Array.from(p.children).filter(n => n.tagName === node.tagName);
          const idx = same.indexOf(node);
          if (idx !== -1 && same.length > 1) step += `:nth-of-type(${idx + 1})`;
        }
        steps.unshift(step);
        node = node.parentElement;
      }
      const sel = `${base} > ${steps.join(' > ')}`.trim();
      if (q(sel) === 1) return sel;
    }
    anchor = anchor.parentElement;
    depth++;
  }

  const maxDepth = 6;
  const path = [];
  let node = el;
  for (let d = 0; node && node.nodeType === 1 && d < maxDepth; d++, node = node.parentElement) {
    const t = node.tagName.toLowerCase();
    const nodeCls = getClasses(node).slice(0, 2).map(c => `.${cssEscape(c)}`).join('');
    let step = t + nodeCls;
    const p = node.parentElement;
    if (p) {
      const same = Array.from(p.children).filter(n => n.tagName === node.tagName);
      const idx = same.indexOf(node);
      if (idx !== -1 && same.length > 1) step += `:nth-of-type(${idx + 1})`;
    }
    path.unshift(step);
    const sel = path.join(' > ');
    if (q(sel) === 1) return sel;
  }

  const absolute = getAbsolutePath(el);
  if (absolute && q(absolute) === 1) return absolute;
  return absolute || '';
}

function getAbsolutePath(el) {
  const segments = [];
  let node = el;
  while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== 'html') {
    const parent = node.parentElement;
    const tag = node.tagName.toLowerCase();
    let seg = tag;
    if (parent) {
      const sameType = Array.from(parent.children).filter(n => n.tagName === node.tagName);
      const idx = sameType.indexOf(node);
      if (idx !== -1) seg += `:nth-of-type(${idx + 1})`;
    }
    segments.unshift(seg);
    node = parent;
  }
  return segments.length ? segments.join(' > ') : '';
}

function cssEscape(ident) {
  // Minimal CSS escape for class/ID names
  return String(ident).replace(/([\0-\x1F\x7F-\x9F\s!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
}

// Ensure content can be parsed as a full HTML document for DOMParser queries
function buildPreviewHTML(content) {
  try {
    if (typeof content !== 'string') return '';
    if (/<html[\s>]/i.test(content)) return content; // already a full doc
    return `<!doctype html><html><head><meta charset="utf-8"></head><body>${content}</body></html>`;
  } catch {
    return String(content || '');
  }
}

// ----- Fallback: find selected element in code by selector when HTML changed -----
function findElementHTMLInContentBySelector(content, selector) {
  try {
    if (!selector) return null;
    const doc = new DOMParser().parseFromString(buildPreviewHTML(content || ''), 'text/html');
    const el = doc.querySelector(selector);
    if (!el) return null;
    return el.outerHTML;
  } catch (e) {
    return null;
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceOldWithNewRobust(currentContent, oldHTML, newHTML, selector) {
  // 1) Try direct string replace
  if (currentContent.includes(oldHTML)) {
    return currentContent.replace(oldHTML, newHTML);
  }
  // 2) Try whitespace-flexible regex based on parsed oldHTML
  const parsedOld = findElementHTMLInContentBySelector(currentContent, selector) || oldHTML;
  if (parsedOld) {
    // 2a) whitespace-flexible regex
    try {
      const pattern = escapeRegex(parsedOld).replace(/\s+/g, '\\s+');
      const re = new RegExp(pattern);
      if (re.test(currentContent)) {
        return currentContent.replace(re, newHTML);
      }
    } catch (e) { /* ignore */ }

    // 2b) whitespace-normalized substring replacement
    try {
      const hay = currentContent;
      const needle = parsedOld;
      const hayNoWS = hay.replace(/\s+/g, '');
      const needleNoWS = needle.replace(/\s+/g, '');
      const idx = hayNoWS.indexOf(needleNoWS);
      if (idx !== -1) {
        // Map normalized index back to original indices
        let start = -1, end = -1, seen = 0;
        for (let i = 0; i < hay.length; i++) {
          if (!/\s/.test(hay[i])) {
            if (seen === idx) start = i;
            if (seen === idx + needleNoWS.length - 1) { end = i + 1; break; }
            seen++;
          }
        }
        if (start !== -1 && end !== -1 && end > start) {
          return hay.slice(0, start) + newHTML + hay.slice(end);
        }
      }
    } catch (e) { /* ignore */ }
  }
  // 3) Last resort: return null to indicate failure
  return null;
}

// DOM-based fallback: replace element by CSS selector using DOMParser
function replaceElementBySelectorDOM(currentContent, selector, newHTML) {
  try {
    if (!selector || !newHTML) return null;
    const isFullDoc = /<html[\s>]/i.test(currentContent || '');
    const doc = new DOMParser().parseFromString(buildPreviewHTML(currentContent || ''), 'text/html');
    const el = doc.querySelector(selector);
    if (!el) return null;
    const tmp = doc.createElement('div');
    tmp.innerHTML = newHTML.trim();
    const replacement = tmp.firstElementChild;
    if (!replacement) return null;
    el.replaceWith(replacement);
    return isFullDoc ? doc.documentElement.outerHTML : (doc.body ? doc.body.innerHTML : doc.documentElement.outerHTML);
  } catch (e) {
    return null;
  }
}

async function readLarge() {
  status('Loading...');
  try {
    const res = await fetch('/api/github/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: ownerEl.value.trim(),
        repo: repoEl.value.trim(),
        path: pathEl.value.trim(),
        ref: refEl.value.trim() || 'main',
      }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    contentEl.value = data.content || '';
    status('✓ Loaded');
    if (autoPreview && autoPreview.checked) {
      renderPreview(contentEl.value);
    }
  } catch (e) {
    console.error(e);
    alert('Failed to load file: ' + e.message);
    status('✗ Error');
  }
}

async function writeLarge() {
  status('Saving...');
  try {
    const res = await fetch('/api/github/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: ownerEl.value.trim(),
        repo: repoEl.value.trim(),
        branch: refEl.value.trim() || 'main',
        path: pathEl.value.trim(),
        message: messageEl.value.trim() || 'chore: update file',
        contentText: contentEl.value,
      }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    status('✓ Saved: ' + data.commitSha.substring(0, 7));
    alert('Saved! Commit: ' + data.commitSha);
  } catch (e) {
    console.error(e);
    alert('Failed to save file: ' + e.message);
    status('✗ Error');
  }
}

function status(text) {
  statusEl.textContent = text;
}

function getFileExtension() {
  const p = (pathEl && pathEl.value ? pathEl.value : '').trim().toLowerCase();
  const i = p.lastIndexOf('.');
  return i !== -1 ? p.slice(i + 1) : '';
}

function buildPreviewHTML(code) {
  const ext = getFileExtension();
  const hasHtml = /<html[^>]*>/i.test(code) || /<!doctype html>/i.test(code);
  if (hasHtml) return code;
  if (ext === 'css') return '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + code + '</style></head><body></body></html>';
  if (ext === 'js') return '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><script>' + code.replace(/<\\/g, '<\\\\') + '<\\/script></body></html>';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>' + code + '</body></html>';
}

function renderPreview(src) {
  if (!livePreview) return;
  const code = src != null ? src : (contentEl ? contentEl.value : '');
  const html = buildPreviewHTML(code || '');
  livePreview.srcdoc = html;
  
  // Re-setup element selector after preview loads
  if (selectionEnabled()) {
    livePreview.onload = () => {
      setupElementSelector();
    };
    // Also try attaching shortly after to avoid missing load events
    setTimeout(() => {
      try { if (selectionEnabled()) setupElementSelector(); } catch (e) {}
    }, 120);
  }
}

function updateViewport() {
  if (!previewViewportWrapper) return;
  const v = viewportSelect ? viewportSelect.value : 'responsive';
  if (v === 'desktop') previewViewportWrapper.style.width = '1280px';
  else if (v === 'tablet') previewViewportWrapper.style.width = '768px';
  else if (v === 'mobile') previewViewportWrapper.style.width = '375px';
  else previewViewportWrapper.style.width = '100%';
}

loadBtn.addEventListener('click', readLarge);
saveBtn.addEventListener('click', writeLarge);

if (contentEl) {
  contentEl.addEventListener('input', () => {
    if (!autoPreview || !autoPreview.checked) return;
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      renderPreview(contentEl.value);
    }, 500);
  });
}

if (refreshPreview) {
  refreshPreview.addEventListener('click', () => {
    renderPreview(pendingCode || (contentEl ? contentEl.value : ''));
  });
}

if (viewportSelect) {
  viewportSelect.addEventListener('change', updateViewport);
}

updateViewport();

// Element prompt handler removed - using main chat for all interactions

// Element selector for preview
function selectionEnabled() {
  // If no checkbox exists, default to enabled
  return !enableSelector || !!enableSelector.checked;
}

if (livePreview) {
  livePreview.addEventListener('load', () => {
    if (!selectionEnabled()) return;
    setupElementSelector();
    updateSelectorStatusUI();
  });
  if (enableSelector) {
    enableSelector.addEventListener('change', () => {
      if (enableSelector.checked) {
        setupElementSelector();
        updateSelectorStatusUI();
      } else {
        removeElementSelector();
        updateSelectorStatusUI();
      }
    });
  }
}

function updateSelectorStatusUI() {
  if (!selectorStatus) return;
  if (selectionEnabled()) selectorStatus.classList.remove('hidden');
  else selectorStatus.classList.add('hidden');
}

// Initialize status badge on first load
updateSelectorStatusUI();

// Selected element panel handlers
if (closeSelectedPanel) {
  closeSelectedPanel.addEventListener('click', () => {
    // Hide element code section and tag
    if (selectedElementCodeSection) selectedElementCodeSection.classList.add('hidden');
    if (selectedElementTag) selectedElementTag.classList.add('hidden');
    if (closeSelectedPanel) closeSelectedPanel.classList.add('hidden');
    
    // Clear selection
    selectedElement = null;
    selectedElementHTML = '';
    selectedElementSelector = '';
    
    // Remove visual selection from iframe
    try {
      const iframeDoc = livePreview.contentDocument || livePreview.contentWindow.document;
      if (iframeDoc) {
        const selected = iframeDoc.querySelectorAll('.gjs-comp-selected');
        selected.forEach(el => {
          el.classList.remove('gjs-comp-selected');
          const handles = el.querySelectorAll('.gjs-selection-handle');
          handles.forEach(h => h.remove());
        });
      }
      // Remove floating box
      const existingBox = document.querySelector('.gjs-selection-box');
      if (existingBox) existingBox.remove();
    } catch (e) {}
  });
}

if (copyElementCode) {
  copyElementCode.addEventListener('click', () => {
    if (selectedElementCode) {
      selectedElementCode.select();
      document.execCommand('copy');
      copyElementCode.innerHTML = '<i class="fas fa-check"></i> Copied!';
      setTimeout(() => {
        copyElementCode.innerHTML = '<i class="fas fa-copy"></i> Copy';
      }, 2000);
    }
  });
}

if (commitChanges) {
  commitChanges.addEventListener('click', () => {
    handleCommitChanges();
  });
}

if (commitMessage) {
  commitMessage.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      handleCommitChanges();
    }
  });
}

// Format code button
if (formatCode) {
  formatCode.addEventListener('click', () => {
    if (contentEl.value.trim()) {
      contentEl.value = formatHTML(contentEl.value);
      formatCode.innerHTML = '<i class="fas fa-check"></i> Formatted!';
      setTimeout(() => {
        formatCode.innerHTML = '<i class="fas fa-magic"></i> Format';
      }, 2000);
    }
  });
}

// Copy full code button
if (copyFullCode) {
  copyFullCode.addEventListener('click', () => {
    if (contentEl.value.trim()) {
      contentEl.select();
      document.execCommand('copy');
      copyFullCode.innerHTML = '<i class="fas fa-check"></i> Copied!';
      setTimeout(() => {
        copyFullCode.innerHTML = '<i class="fas fa-copy"></i> Copy All';
      }, 2000);
    }
  });
}

// Pending edits bar visibility
function refreshPendingBar() {
  if (!pendingEditsBar) return;
  const hasPending = (pendingIsElementEdit && !!pendingElementCode) || (!pendingIsElementEdit && !!pendingCode);
  pendingEditsBar.classList.toggle('hidden', !hasPending);
}

// Wire header Apply/Discard buttons
if (applyPendingEditsBtnHeader) {
  applyPendingEditsBtnHeader.addEventListener('click', () => {
    applyPendingEdits();
    refreshPendingBar();
  });
}
if (discardPendingEditsBtnHeader) {
  discardPendingEditsBtnHeader.addEventListener('click', () => {
    discardPendingEdits();
    refreshPendingBar();
  });
}
// Initialize hidden state
refreshPendingBar();

async function handleCommitChanges() {
  const message = commitMessage?.value.trim() || 'Update file via element editor';
  
  if (!contentEl.value.trim()) {
    alert('No content to commit. Please load a file first.');
    return;
  }
  
  if (!ownerEl.value.trim() || !repoEl.value.trim() || !pathEl.value.trim()) {
    alert('Please ensure Owner, Repo, and Path are filled in.');
    return;
  }
  
  const commitData = {
    owner: ownerEl.value.trim(),
    repo: repoEl.value.trim(),
    branch: refEl.value.trim() || 'main',
    path: pathEl.value.trim(),
    message: message,
    contentText: contentEl.value,
  };
  
  console.log('[commit] Attempting to commit:', commitData);
  
  // Disable button
  if (commitChanges) {
    commitChanges.disabled = true;
    commitChanges.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Committing...';
  }
  
  try {
    const response = await fetch('/api/github/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(commitData),
    });
    
    console.log('[commit] Response status:', response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText);
    }
    
    const data = await response.json();
    
    // Show success message
    addChatMessage(`✅ Successfully committed to GitHub! Commit SHA: ${data.commitSha.substring(0, 7)}`, false);
    
    // Update status
    status(`✓ Committed: ${data.commitSha.substring(0, 7)}`);
    
    // Clear commit message
    if (commitMessage) commitMessage.value = '';
    
    // Show browser alert
    alert(`✅ Changes committed successfully!\n\nCommit: ${data.commitSha}\nBranch: ${refEl.value.trim() || 'main'}`);
    
  } catch (error) {
    console.error('Commit error:', error);
    addChatMessage(`❌ Failed to commit: ${error.message}`, false);
    alert(`Failed to commit changes: ${error.message}`);
    status('✗ Commit failed');
  } finally {
    // Re-enable button
    if (commitChanges) {
      commitChanges.disabled = false;
      commitChanges.innerHTML = '<i class="fas fa-upload"></i> Commit to GitHub';
    }
  }
}

// Helper function to inject selection styles into iframe
function injectSelectorStyles(iframeDoc) {
  try {
    const head = iframeDoc.head || iframeDoc.getElementsByTagName('head')[0];
    if (!head) return;
    if (iframeDoc.getElementById('gjs-selector-styles')) return;
    const style = iframeDoc.createElement('style');
    style.id = 'gjs-selector-styles';
    style.textContent = `
      .gjs-comp-selected { outline: 3px solid #3b82f6 !important; outline-offset: 0; position: relative; box-shadow: 0 0 0 3px rgba(59,130,246,.1) !important; }
      .gjs-comp-hover { outline: 2px dashed #8b5cf6 !important; outline-offset: 0; cursor: pointer; background-color: rgba(139,92,246,.05) !important; }
      .gjs-selection-handle { position: absolute; width: 8px; height: 8px; background: #3b82f6; border: 2px solid #fff; border-radius: 50%; z-index: 999999; pointer-events: none; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
      .gjs-selection-handle.tl { top: -4px; left: -4px; }
      .gjs-selection-handle.tr { top: -4px; right: -4px; }
      .gjs-selection-handle.bl { bottom: -4px; left: -4px; }
      .gjs-selection-handle.br { bottom: -4px; right: -4px; }
    `;
    head.appendChild(style);
    console.log('[selector] ✓ Styles injected into iframe');
  } catch (e) {
    console.error('[selector] Failed to inject styles:', e);
  }
}

// Test button for debugging
const testSelectorBtn = document.getElementById('testSelector');
if (testSelectorBtn) {
  testSelectorBtn.addEventListener('click', () => {
    console.log('[TEST] Manual selector setup triggered');
    setupElementSelector();
    console.log('[TEST] Checking iframe access...');
    try {
      const iframeDoc = livePreview.contentDocument || livePreview.contentWindow.document;
      console.log('[TEST] Iframe body:', iframeDoc.body ? 'EXISTS' : 'NULL');
      console.log('[TEST] Iframe HTML length:', iframeDoc.documentElement.innerHTML.length);
      console.log('[TEST] First 200 chars:', iframeDoc.documentElement.innerHTML.substring(0, 200));
    } catch (e) {
      console.error('[TEST] Cannot access iframe:', e);
    }
  });
}

function setupElementSelector() {
  try {
    const iframeDoc = livePreview.contentDocument || livePreview.contentWindow.document;
    if (!iframeDoc) {
      console.log('[selector] No iframe document available');
      return;
    }
    
    // Ensure selection styles exist inside the iframe
    injectSelectorStyles(iframeDoc);
    
    // Remove existing listeners first to avoid duplicates
    iframeDoc.removeEventListener('click', handleElementClick, true);
    iframeDoc.removeEventListener('mouseover', handleElementHover, true);
    iframeDoc.removeEventListener('mouseout', handleElementOut, true);
    
    // Add new listeners with capture=true
    iframeDoc.addEventListener('click', handleElementClick, true);
    iframeDoc.addEventListener('mouseover', handleElementHover, true);
    iframeDoc.addEventListener('mouseout', handleElementOut, true);
    
    console.log('[selector] ✓ Element selector enabled. Try hovering/clicking elements in preview.');
    
    // Visual test: briefly highlight body to show selection is working
    if (iframeDoc.body) {
      iframeDoc.body.style.outline = '2px dashed #10b981';
      setTimeout(() => {
        if (iframeDoc.body) iframeDoc.body.style.outline = '';
      }, 800);
    }
  } catch (e) {
    console.error('[selector] Cannot access iframe:', e);
    if (selectedElementDiv) {
      selectedElementDiv.textContent = 'Cannot access preview (cross-origin restriction)';
    }
  }
}

function removeElementSelector() {
  try {
    const iframeDoc = livePreview.contentDocument || livePreview.contentWindow.document;
    if (!iframeDoc) return;
    
    iframeDoc.removeEventListener('click', handleElementClick, true);
    iframeDoc.removeEventListener('mouseover', handleElementHover, true);
    iframeDoc.removeEventListener('mouseout', handleElementOut, true);
    
    if (lastHighlightedElement) {
      lastHighlightedElement.classList.remove('gjs-comp-hover');
      lastHighlightedElement = null;
    }
    
    // Remove selection box
    const existingBox = document.querySelector('.gjs-selection-box');
    if (existingBox) existingBox.remove();
    
    // Remove floating prompt
    const existingPrompt = document.querySelector('.gjs-floating-prompt');
    if (existingPrompt) existingPrompt.remove();
    
    // Remove all selections and handles
    const selected = iframeDoc.querySelectorAll('.gjs-comp-selected');
    selected.forEach(el => {
      el.classList.remove('gjs-comp-selected');
      const handles = el.querySelectorAll('.gjs-selection-handle');
      handles.forEach(h => h.remove());
    });
  } catch (e) {}
}

function handleElementClick(e) {
  console.log('[selector] CLICK detected on:', e.target.tagName, e.target.className);
  e.preventDefault();
  e.stopPropagation();
  
  const iframeDoc = livePreview.contentDocument || livePreview.contentWindow.document;
  
  // Remove previous selection completely
  const prevSelected = iframeDoc.querySelectorAll('.gjs-comp-selected');
  prevSelected.forEach(el => {
    el.classList.remove('gjs-comp-selected');
    // Remove handles
    const handles = el.querySelectorAll('.gjs-selection-handle');
    handles.forEach(h => h.remove());
  });
  
  // Remove floating selection box from parent
  const existingBox = document.querySelector('.gjs-selection-box');
  if (existingBox) existingBox.remove();
  
  // Add selection to clicked element
  e.target.classList.add('gjs-comp-selected');
  console.log('[selector] Added .gjs-comp-selected class to element');
  
  // Compute and store a robust unique selector for the selected element
  selectedElementSelector = computeUniqueSelector(e.target, iframeDoc);
  console.log('[selector] Computed selector:', selectedElementSelector);
  
  addComponentBadge(e.target);
  displayElementInfo(e.target);
}

function handleElementHover(e) {
  if (lastHighlightedElement && lastHighlightedElement !== e.target) {
    lastHighlightedElement.classList.remove('gjs-comp-hover');
  }
  e.target.classList.add('gjs-comp-hover');
  console.log('[selector] HOVER on:', e.target.tagName);
  lastHighlightedElement = e.target;
}

function handleElementOut(e) {
  e.target.classList.remove('gjs-comp-hover');
}

function addComponentBadge(element) {
  const iframeDoc = livePreview.contentDocument || livePreview.contentWindow.document;
  
  // Remove existing selection box and floating prompt from parent document
  const existingBox = document.querySelector('.gjs-selection-box');
  if (existingBox) {
    // Clean up scroll listener if exists
    if (existingBox._scrollCleanup) {
      existingBox._scrollCleanup();
    }
    existingBox.remove();
  }
  
  const existingPrompt = document.querySelector('.gjs-floating-prompt');
  if (existingPrompt) existingPrompt.remove();
  
  // Remove existing handles from element
  const existingHandles = element.querySelectorAll('.gjs-selection-handle');
  existingHandles.forEach(h => h.remove());
  
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : '';
  const classList = element.className.split(' ').filter(c => c && !c.startsWith('gjs-'));
  const classes = classList.length > 0 ? `.${classList.slice(0, 2).join('.')}` : '';
  
  // Create selection handles (corner dots) inside iframe
  const positions = ['tl', 'tr', 'bl', 'br'];
  positions.forEach(pos => {
    const handle = iframeDoc.createElement('div');
    handle.className = `gjs-selection-handle ${pos}`;
    element.appendChild(handle);
  });
  
  // Ensure element can contain absolutely positioned children
  const computedStyle = iframeDoc.defaultView.getComputedStyle(element);
  if (computedStyle.position === 'static') {
    element.style.position = 'relative';
  }
  
  // Create floating selection box in parent document
  const rect = element.getBoundingClientRect();
  const iframeRect = livePreview.getBoundingClientRect();
  
  const selectionBox = document.createElement('div');
  selectionBox.className = 'gjs-selection-box';
  
  // Build box content with accurate selector
  const selector = selectedElementSelector || computeUniqueSelector(element, iframeDoc);
  selectionBox.innerHTML = `
    <div class="gjs-selection-box-header">
      <span class="gjs-selection-box-tag">&lt;${tag}&gt;</span>
    </div>
    ${id ? `<div class="gjs-selection-box-info">ID: ${id}</div>` : ''}
    ${classes ? `<div class="gjs-selection-box-info">Class: ${classes}</div>` : ''}
    <div class="gjs-selection-box-info" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width: 250px;">
      Selector: <code style="background:#f3f4f6; padding:2px 4px; border-radius:4px; font-size:10px;">${selector}</code>
    </div>
    <div class="gjs-selection-box-label">✓ Selected</div>
  `;
  
  document.body.appendChild(selectionBox);
  
  // Get box dimensions
  const boxRect = selectionBox.getBoundingClientRect();
  
  // Smart positioning: try right, then left, then top, then bottom
  let boxLeft, boxTop;
  const spacing = 8; // Closer spacing
  
  // Try right side first
  boxLeft = iframeRect.left + rect.right + spacing;
  boxTop = iframeRect.top + rect.top;
  
  // If goes off right edge, try left side
  if (boxLeft + boxRect.width > window.innerWidth - 20) {
    boxLeft = iframeRect.left + rect.left - boxRect.width - spacing;
  }
  
  // If still off screen (left side), position inside viewport
  if (boxLeft < 20) {
    boxLeft = 20;
    // Try positioning above or below instead
    if (iframeRect.top + rect.top > boxRect.height + spacing) {
      // Position above
      boxTop = iframeRect.top + rect.top - boxRect.height - spacing;
    } else {
      // Position below
      boxTop = iframeRect.top + rect.bottom + spacing;
    }
  }
  
  // Ensure box stays within vertical bounds
  if (boxTop + boxRect.height > window.innerHeight - 20) {
    boxTop = window.innerHeight - boxRect.height - 20;
  }
  if (boxTop < 20) {
    boxTop = 20;
  }
  
  selectionBox.style.left = boxLeft + 'px';
  selectionBox.style.top = boxTop + 'px';
  
  // Get final box position after setting it
  const finalBoxRect = selectionBox.getBoundingClientRect();
  
  // Update position on iframe scroll
  const updatePosition = () => {
    if (!element || !selectionBox.parentElement) return;
    
    const newRect = element.getBoundingClientRect();
    const newIframeRect = livePreview.getBoundingClientRect();
    const newBoxRect = selectionBox.getBoundingClientRect();
    
    let newBoxLeft = newIframeRect.left + newRect.right + spacing;
    let newBoxTop = newIframeRect.top + newRect.top;
    
    if (newBoxLeft + newBoxRect.width > window.innerWidth - 20) {
      newBoxLeft = newIframeRect.left + newRect.left - newBoxRect.width - spacing;
    }
    
    if (newBoxLeft < 20) {
      newBoxLeft = 20;
      if (newIframeRect.top + newRect.top > newBoxRect.height + spacing) {
        newBoxTop = newIframeRect.top + newRect.top - newBoxRect.height - spacing;
      } else {
        newBoxTop = newIframeRect.top + newRect.bottom + spacing;
      }
    }
    
    if (newBoxTop + newBoxRect.height > window.innerHeight - 20) {
      newBoxTop = window.innerHeight - newBoxRect.height - 20;
    }
    if (newBoxTop < 20) {
      newBoxTop = 20;
    }
    
    selectionBox.style.left = newBoxLeft + 'px';
    selectionBox.style.top = newBoxTop + 'px';
  };
  
  // Listen to iframe scroll
  try {
    const iframeWin = livePreview.contentWindow;
    if (iframeWin) {
      iframeWin.addEventListener('scroll', updatePosition, { passive: true });
      // Store cleanup function
      selectionBox._scrollCleanup = () => {
        iframeWin.removeEventListener('scroll', updatePosition);
      };
    }
  } catch (e) {
    console.log('[badge] Could not attach scroll listener:', e);
  }
  
  // Create floating AI prompt below the selection box
  const floatingPrompt = document.createElement('div');
  floatingPrompt.className = 'gjs-floating-prompt';
  
  const promptTop = finalBoxRect.bottom + 10;
  floatingPrompt.style.left = finalBoxRect.left + 'px';
  floatingPrompt.style.top = promptTop + 'px';
  
  floatingPrompt.innerHTML = `
    <div class="gjs-floating-prompt-header">
      <i class="fas fa-wand-magic-sparkles"></i>
      <span>Edit this element with AI</span>
    </div>
    <input 
      type="text" 
      class="gjs-floating-prompt-input" 
      placeholder="e.g., make it blue, add padding, change text..."
      id="floatingPromptInput"
    />
    <button class="gjs-floating-prompt-btn" id="floatingPromptBtn">
      <i class="fas fa-paper-plane"></i> Send to AI
    </button>
  `;
  
  document.body.appendChild(floatingPrompt);
  console.log('[badge] Floating prompt created at:', floatingPrompt.style.left, floatingPrompt.style.top);
  
  // Adjust prompt position if off screen
  const promptRect = floatingPrompt.getBoundingClientRect();
  if (promptRect.right > window.innerWidth - 20) {
    floatingPrompt.style.left = (window.innerWidth - promptRect.width - 20) + 'px';
  }
  if (promptRect.bottom > window.innerHeight - 20) {
    floatingPrompt.style.top = (finalBoxRect.top - promptRect.height - 10) + 'px';
  }
  
  console.log('[badge] Floating prompt final position:', floatingPrompt.style.left, floatingPrompt.style.top, 'visible:', promptRect.width > 0);
  
  // Add event listener to floating prompt button
  const floatingInput = document.getElementById('floatingPromptInput');
  const floatingBtn = document.getElementById('floatingPromptBtn');
  
  if (floatingBtn && floatingInput) {
    floatingBtn.addEventListener('click', () => sendFloatingPrompt(floatingInput));
    floatingInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        sendFloatingPrompt(floatingInput);
      }
    });
    
    // Auto-focus the input
    setTimeout(() => floatingInput.focus(), 100);
  }
}

async function sendFloatingPrompt(inputElement) {
  const prompt = inputElement.value.trim();
  if (!prompt || !selectedElement || !selectedElementHTML) {
    alert('Please enter a prompt.');
    return;
  }
  
  // Find the element's position in the full code
  const fullCode = contentEl.value;
  const elementIndex = fullCode.indexOf(selectedElementHTML);
  
  // If the exact HTML no longer matches, try to recover current HTML by selector
  let startIdx = elementIndex;
  if (startIdx === -1) {
    const latest = findElementHTMLInContentBySelector(fullCode, selectedElementSelector);
    if (latest) {
      selectedElementHTML = latest;
      startIdx = fullCode.indexOf(selectedElementHTML);
    }
  }
  
  // Count line number where element starts
  const beforeElement = startIdx !== -1 ? fullCode.substring(0, startIdx) : '';
  const startLine = startIdx !== -1 ? beforeElement.split('\n').length : 1;
  const elementLines = selectedElementHTML.split('\n');
  const endLine = startLine + elementLines.length - 1;
  const tag = selectedElement.tagName.toLowerCase();
  
  const contextMessage = `I have selected this HTML element (lines ${startLine}-${endLine}) in the code:

\`\`\`html
${selectedElementHTML}
\`\`\`

Task: "${prompt}"

CRITICAL INSTRUCTIONS - YOU MUST FOLLOW THESE EXACTLY:
1. Read the exact lines above carefully
2. Make ONLY the specific changes requested - do not rewrite the entire element
3. If changing a style/class/attribute, modify only that specific line
4. Preserve all existing code that doesn't need to change
5. YOU MUST return the complete modified HTML element wrapped in a code block
6. Keep the same indentation and formatting style
7. DO NOT just describe what to do - RETURN THE ACTUAL CODE

REQUIRED FORMAT - Your response MUST include:
\`\`\`html
[Put the complete modified HTML element here]
\`\`\`

Do not explain or describe - just return the code block with the modified element.`;
  
  // Add user message to chat
  addChatMessage(`Edit <${tag}> (lines ${startLine}-${endLine}): ${prompt}`, true);
  
  // Clear input and disable button
  inputElement.value = '';
  inputElement.disabled = true;
  const btn = document.getElementById('floatingPromptBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
  }
  
  addTypingIndicator();
  
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: contextMessage,
        sessionId: sessionId,
        stream: true
      })
    });
    
    if (!response.ok) throw new Error('Failed to get AI response');
    
    // Handle streaming response
    removeTypingIndicator();
    const streamingMessageId = addStreamingMessage();
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.error) {
              throw new Error(data.error);
            }
            if (data.chunk) {
              fullResponse += data.chunk;
              updateStreamingMessage(streamingMessageId, fullResponse);
            }
            if (data.done) {
              break;
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }
    
    const data = { response: fullResponse };
    
    // Finalize the streaming message
    finalizeStreamingMessage(streamingMessageId);
    
    // Extract code from response
    const codeBlockMatch = data.response.match(/```[\s\S]*?\n([\s\S]*?)```/);
    if (codeBlockMatch && codeBlockMatch[1]) {
      const updatedHTML = codeBlockMatch[1].trim();
      
      // Use pending apply workflow for floating prompt
      pendingElementCode = updatedHTML;
      pendingIsElementEdit = true;
      if (typeof refreshPendingBar === 'function') refreshPendingBar();
      
      // Show preview card with Apply/Discard buttons
      addCodePreviewWithApply(fullResponse, updatedHTML, true);
      
      // Update live preview (without changing File Content yet)
      const currentContent = contentEl.value;
      const previewContent = replaceOldWithNewRobust(currentContent, selectedElementHTML, updatedHTML, selectedElementSelector) || currentContent;
      if (previewContent && autoPreview && autoPreview.checked) {
        renderPreview(previewContent);
      }
      
      // Remove floating prompt now that the card is shown
      const floatingPrompt = document.querySelector('.gjs-floating-prompt');
      if (floatingPrompt) floatingPrompt.remove();
      
      addChatMessage('📝 Review the proposed element changes below. Click "Apply Edits" to update the File Content.', false);
    } else {
      // No code block found - show error
      addChatMessage(`❌ AI did not return code. Response: "${data.response.substring(0, 200)}..."`, false);
      addChatMessage(`Please try rephrasing your request or be more specific.`, false);
    }
    
  } catch (error) {
    console.error('Error:', error);
    removeTypingIndicator();
    addChatMessage('Sorry, I encountered an error. Please try again.', false);
  } finally {
    // Re-enable input
    inputElement.disabled = false;
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send to AI';
    }
  }
}

function displayElementInfo(element) {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : '';
  const classes = element.className ? `.${element.className.split(' ').filter(c => c && c !== 'element-highlight').join('.')}` : '';
  const text = element.textContent ? element.textContent.substring(0, 50) : '';
  
  // Store selected element and its HTML
  selectedElement = element;
  selectedElementHTML = element.outerHTML;
  
  // Show element code section
  if (selectedElementCodeSection) {
    selectedElementCodeSection.classList.remove('hidden');
  }
  
  // Update tag display in header
  if (selectedElementTag) {
    selectedElementTag.textContent = `<${tag}>`;
    selectedElementTag.classList.remove('hidden');
  }
  
  // Show close button
  if (closeSelectedPanel) {
    closeSelectedPanel.classList.remove('hidden');
  }
  
  // Format and display the HTML code
  if (selectedElementCode) {
    selectedElementCode.value = formatHTML(selectedElementHTML);
  }
  
  // Add message to chat
  addChatMessage(`✓ Selected <${tag}> element. You can now edit it with AI commands below!`, false);
  
  if (selectedElementDiv) {
    selectedElementDiv.innerHTML = `
      <div class="space-y-1">
        <div><strong>Tag:</strong> <code class="bg-indigo-100 px-2 py-1 rounded text-indigo-800">&lt;${tag}&gt;</code> <span class="text-green-600 font-semibold">✓ Selected</span></div>
        ${id ? `<div><strong>ID:</strong> <code class="bg-gray-200 px-2 py-1 rounded">${id}</code></div>` : ''}
        ${classes ? `<div><strong>Classes:</strong> <code class="bg-gray-200 px-2 py-1 rounded">${classes}</code></div>` : ''}
        ${text ? `<div><strong>Text:</strong> <span class="text-gray-600">${text}${text.length >= 50 ? '...' : ''}</span></div>` : ''}
      </div>
    `;
  }
  
  // Show the edit prompt
  if (elementEditPrompt) {
    elementEditPrompt.classList.remove('hidden');
  }
}

// Simple HTML formatter
function formatHTML(html) {
  try {
    let formatted = html;
    let indent = 0;
    const tab = '  ';
    formatted = formatted.replace(/></g, '>\n<');
    const lines = formatted.split('\n');
    const result = [];
    
    lines.forEach(line => {
      const trimmed = line.trim();
      if (trimmed.startsWith('</')) indent = Math.max(0, indent - 1);
      result.push(tab.repeat(indent) + trimmed);
      if (trimmed.startsWith('<') && !trimmed.startsWith('</') && !trimmed.endsWith('/>') && !trimmed.match(/<[^>]+\/>/)) {
        indent++;
      }
    });
    
    return result.join('\n');
  } catch (e) {
    return html;
  }
}

// Chat functionality
function addChatMessage(content, isUser = false) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'flex items-start space-x-3';
  
  if (isUser) {
    messageDiv.classList.add('flex-row-reverse', 'space-x-reverse');
  }
  
  const avatar = document.createElement('div');
  avatar.className = 'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center';
  
  if (isUser) {
    avatar.classList.add('bg-indigo-600');
    avatar.innerHTML = '<i class="fas fa-user text-white text-sm"></i>';
  } else {
    avatar.classList.add('bg-gradient-to-r', 'from-indigo-500', 'to-purple-600');
    avatar.innerHTML = '<i class="fas fa-robot text-white text-sm"></i>';
  }
  
  const messageContent = document.createElement('div');
  messageContent.className = 'flex-1 rounded-lg p-3 shadow-sm';
  
  if (isUser) {
    messageContent.classList.add('bg-indigo-600', 'text-white', 'rounded-tr-none');
  } else {
    messageContent.classList.add('bg-white', 'text-gray-800', 'rounded-tl-none');
  }
  
  messageContent.innerHTML = `<p class="text-sm">${content}</p>`;
  
  messageDiv.appendChild(avatar);
  messageDiv.appendChild(messageContent);
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addCodePreview(explanation, code) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'flex items-start space-x-3';
  
  const avatar = document.createElement('div');
  avatar.className = 'flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 flex items-center justify-center';
  avatar.innerHTML = '<i class="fas fa-robot text-white text-sm"></i>';
  
  const messageContent = document.createElement('div');
  messageContent.className = 'flex-1 bg-white rounded-lg rounded-tl-none p-4 shadow-sm';
  
  // Extract explanation (text before code block)
  const explanationText = explanation.split('```')[0].trim();
  
  messageContent.innerHTML = `
    ${explanationText ? `<p class="text-sm text-gray-700 mb-3">${explanationText}</p>` : ''}
    <div class="bg-gray-900 rounded-lg p-4 mb-3 overflow-x-auto max-h-96">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs text-gray-400 font-mono">Updated Code (${code.split('\n').length} lines)</span>
        <button onclick="copyCode()" class="text-xs text-gray-400 hover:text-white transition-colors">
          <i class="fas fa-copy mr-1"></i>Copy
        </button>
      </div>
      <pre class="text-xs text-gray-100 font-mono whitespace-pre-wrap">${escapeHtml(code)}</pre>
    </div>
    <div class="bg-yellow-50 border-l-4 border-yellow-400 p-3 mb-3">
      <p class="text-xs text-yellow-800">
        <i class="fas fa-exclamation-triangle mr-1"></i>
        <strong>Review the code above before committing.</strong> Click "Commit to GitHub" to save these changes.
      </p>
    </div>
    <div class="flex space-x-2">
      <button onclick="applyCode()" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded text-sm font-medium transition-colors flex items-center space-x-2 shadow">
        <i class="fas fa-edit"></i>
        <span>Preview in Editor</span>
      </button>
      <button onclick="saveCodeToGitHub()" class="bg-green-600 hover:bg-green-700 text-white px-5 py-2 rounded text-sm font-bold transition-colors flex items-center space-x-2 shadow-lg">
        <i class="fas fa-cloud-upload-alt"></i>
        <span>Commit to GitHub</span>
      </button>
    </div>
  `;
  
  messageDiv.appendChild(avatar);
  messageDiv.appendChild(messageContent);
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addCodePreviewWithApply(explanation, code, isElementEdit) {
  const messageDiv = document.createElement('div');
  messageDiv.className = 'flex items-start space-x-3';
  messageDiv.id = 'ai-code-preview';
  
  const editType = isElementEdit ? 'Element' : 'File';
  
  const avatar = document.createElement('div');
  avatar.className = 'flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 flex items-center justify-center';
  avatar.innerHTML = '<i class="fas fa-robot text-white text-sm"></i>';
  
  const messageContent = document.createElement('div');
  messageContent.className = 'flex-1 bg-white rounded-lg rounded-tl-none p-4 shadow-sm border-2 border-indigo-200';
  
  const explanationText = explanation.split('```')[0].trim();
  
  messageContent.innerHTML = `
    ${explanationText ? `<p class="text-sm text-gray-700 mb-3">${explanationText}</p>` : ''}
    <div class="bg-gray-900 rounded-lg p-4 mb-3 overflow-x-auto max-h-96">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs text-gray-400 font-mono">Updated Code (${code.split('\n').length} lines)</span>
        <button onclick="copyCode()" class="text-xs text-gray-400 hover:text-white transition-colors">
          <i class="fas fa-copy mr-1"></i>Copy
        </button>
      </div>
      <pre class="text-xs text-gray-100 font-mono whitespace-pre-wrap">${escapeHtml(code)}</pre>
    </div>
    <div class="bg-blue-50 border-l-4 border-blue-400 p-3 mb-3">
      <p class="text-xs text-blue-800">
        <i class="fas fa-info-circle mr-1"></i>
        <strong>Preview updated.</strong> Click "Apply ${editType} Edits" to update File Content, then commit to GitHub.
      </p>
    </div>
    <div class="flex space-x-2">
      <button id="applyEditsBtn" class="bg-green-600 hover:bg-green-700 text-white px-5 py-2 rounded text-sm font-bold transition-colors flex items-center space-x-2 shadow-lg">
        <i class="fas fa-check-circle"></i>
        <span>Apply ${editType} Edits</span>
      </button>
      <button id="discardEditsBtn" class="bg-gray-400 hover:bg-gray-500 text-white px-4 py-2 rounded text-sm transition-colors flex items-center space-x-2">
        <i class="fas fa-times"></i>
        <span>Discard</span>
      </button>
    </div>
  `;
  
  messageDiv.appendChild(avatar);
  messageDiv.appendChild(messageContent);
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  
  // Add event listeners
  setTimeout(() => {
    const applyBtn = document.getElementById('applyEditsBtn');
    const discardBtn = document.getElementById('discardEditsBtn');
    
    if (applyBtn) {
      applyBtn.addEventListener('click', applyPendingEdits);
    }
    if (discardBtn) {
      discardBtn.addEventListener('click', discardPendingEdits);
    }
  }, 100);
}

function applyPendingEdits() {
  if (pendingIsElementEdit && pendingElementCode) {
    // Apply element edit
    const currentContent = contentEl.value;
    let newContent = replaceOldWithNewRobust(currentContent, selectedElementHTML, pendingElementCode, selectedElementSelector);
    if (!newContent || newContent === currentContent) {
      // Fallback to DOM-based selector replacement
      newContent = replaceElementBySelectorDOM(currentContent, selectedElementSelector, pendingElementCode);
    }
    
    if (newContent && newContent !== currentContent) {
      contentEl.value = newContent;
      
      // Update the stored HTML
      selectedElementHTML = pendingElementCode;
      
      // Update element code display
      if (selectedElementCode) {
        selectedElementCode.value = formatHTML(pendingElementCode);
      }
      
      // Open File Content section
      if (fileContentSection && !fileContentSection.open) {
        fileContentSection.open = true;
      }
      
      // Highlight textarea
      if (contentEl) {
        contentEl.classList.add('ring-4', 'ring-green-300');
        setTimeout(() => {
          contentEl.classList.remove('ring-4', 'ring-green-300');
        }, 1500);
      }
      
      // Update preview
      if (autoPreview && autoPreview.checked) {
        renderPreview(newContent);
      }
      
      addChatMessage('✅ Element edits applied to File Content! Review and commit to GitHub.', false);
      console.log('[edit] Element applied successfully. Content length:', newContent.length);
      
      // Remove the preview message
      const previewMsg = document.getElementById('ai-code-preview');
      if (previewMsg) previewMsg.remove();
      
      // Clear pending
      pendingElementCode = null;
      pendingIsElementEdit = false;
      if (typeof refreshPendingBar === 'function') refreshPendingBar();
    } else {
      addChatMessage('❌ Failed to apply element edits. Please select the element again.', false);
    }
  } else if (!pendingIsElementEdit && pendingCode) {
    // Apply full file edit
    contentEl.value = pendingCode;
    
    // Open File Content section
    if (fileContentSection && !fileContentSection.open) {
      fileContentSection.open = true;
    }
    
    // Highlight textarea
    if (contentEl) {
      contentEl.classList.add('ring-4', 'ring-green-300');
      setTimeout(() => {
        contentEl.classList.remove('ring-4', 'ring-green-300');
      }, 1500);
    }
    
    // Update preview
    if (autoPreview && autoPreview.checked) {
      renderPreview(pendingCode);
    }
    
    addChatMessage('✅ File edits applied to File Content! Review and commit to GitHub.', false);
    console.log('[edit] Full file applied. Content length:', pendingCode.length);
    
    // Remove the preview message
    const previewMsg = document.getElementById('ai-code-preview');
    if (previewMsg) previewMsg.remove();
    
    // Clear pending
    pendingCode = null;
    pendingIsElementEdit = false;
    if (typeof refreshPendingBar === 'function') refreshPendingBar();
  }
}

function discardPendingEdits() {
  // Clear pending edits
  pendingCode = null;
  pendingElementCode = null;
  pendingIsElementEdit = false;
  if (typeof refreshPendingBar === 'function') refreshPendingBar();
  
  // Remove the preview message
  const previewMsg = document.getElementById('ai-code-preview');
  if (previewMsg) previewMsg.remove();
  
  // Restore original preview
  if (autoPreview && autoPreview.checked) {
    renderPreview(contentEl.value);
  }
  
  addChatMessage('🗑️ Edits discarded. File Content unchanged.', false);
  console.log('[edit] Pending edits discarded.');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

window.copyCode = function() {
  if (pendingCode) {
    navigator.clipboard.writeText(pendingCode).then(() => {
      addChatMessage('📋 Code copied to clipboard!', false);
    });
  }
};

window.applyCode = function() {
  if (pendingCode) {
    contentEl.value = pendingCode;
    addChatMessage('✅ Code applied to editor! You can now manually edit or use "Commit to GitHub" button.', false);
    if (autoPreview && autoPreview.checked) {
      renderPreview(pendingCode);
    }
  }
};

window.saveCodeToGitHub = async function() {
  if (!pendingCode) {
    addChatMessage('❌ No code to save.', false);
    return;
  }
  
  const owner = ownerEl.value.trim();
  const repo = repoEl.value.trim();
  const branch = refEl.value.trim() || 'main';
  const path = pathEl.value.trim();
  const commitMsg = messageEl.value.trim() || 'chore: AI-assisted file update';
  
  if (!owner || !repo || !path) {
    addChatMessage('❌ Missing repository information. Please fill in Owner, Repo, and Path fields.', false);
    return;
  }
  
  // Apply code first
  contentEl.value = pendingCode;
  
  // Show saving message
  addChatMessage(`💾 Committing to ${owner}/${repo} (${branch})...`, false);
  console.log('Committing:', { owner, repo, branch, path, message: commitMsg, contentLength: pendingCode.length });
  
  try {
    const res = await fetch('/api/github/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner: owner,
        repo: repo,
        branch: branch,
        path: path,
        message: commitMsg,
        contentText: pendingCode,
      }),
    });
    
    console.log('Response status:', res.status);
    
    if (!res.ok) {
      const errorText = await res.text();
      console.error('Error response:', errorText);
      throw new Error(errorText);
    }
    
    const data = await res.json();
    console.log('Success:', data);
    
    addChatMessage(`✅ Successfully committed to GitHub!\n📝 Commit: ${data.commitSha}\n🔗 ${owner}/${repo}/${branch}/${path}`, false);
    status('✓ Saved: ' + data.commitSha.substring(0, 7));
    pendingCode = null;
  } catch (e) {
    console.error('Save error:', e);
    addChatMessage(`❌ Failed to commit: ${e.message}`, false);
    status('✗ Error');
  }
};

function addTypingIndicator() {
  const typingDiv = document.createElement('div');
  typingDiv.id = 'typingIndicator';
  
  typingDiv.innerHTML = `
    <div class="ai-generating">
      <div class="ai-generating-header">
        <div class="ai-generating-icon">
          <i class="fas fa-wand-magic-sparkles"></i>
        </div>
        <div class="ai-generating-text">
          <div class="ai-generating-title">AI is generating your code...</div>
          <div class="ai-generating-subtitle">Analyzing your request and creating optimized code</div>
        </div>
      </div>
      <div class="ai-progress-bar">
        <div class="ai-progress-fill"></div>
      </div>
    </div>
  `;
  
  chatMessages.appendChild(typingDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTypingIndicator() {
  const typingIndicator = document.getElementById('typingIndicator');
  if (typingIndicator) {
    typingIndicator.remove();
  }
}

function addStreamingMessage() {
  const messageId = 'streaming-' + Date.now();
  const messageDiv = document.createElement('div');
  messageDiv.className = 'flex items-start space-x-3';
  messageDiv.id = messageId;
  
  messageDiv.innerHTML = `
    <div class="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
      AI
    </div>
    <div class="flex-1 bg-white rounded-lg shadow-sm px-4 py-3 border border-gray-200">
      <div class="text-gray-800 text-sm whitespace-pre-wrap" id="${messageId}-content"></div>
      <div class="inline-block w-2 h-4 bg-indigo-600 ml-1 animate-pulse"></div>
    </div>
  `;
  
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return messageId;
}

function updateStreamingMessage(messageId, content) {
  const contentDiv = document.getElementById(`${messageId}-content`);
  if (contentDiv) {
    contentDiv.textContent = content;
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
}

function finalizeStreamingMessage(messageId) {
  const messageDiv = document.getElementById(messageId);
  if (messageDiv) {
    // Remove the blinking cursor
    const cursor = messageDiv.querySelector('.animate-pulse');
    if (cursor) cursor.remove();
  }
}

async function sendChatMessage(message) {
  if (isProcessing || !message.trim()) return;
  
  // Check if file is loaded
  if (!contentEl.value.trim()) {
    addChatMessage('Please load a file first before asking me to edit it.', false);
    return;
  }
  
  isProcessing = true;
  chatSendBtn.disabled = true;
  chatSendBtn.innerHTML = '<span>Sending...</span><i class="fas fa-spinner fa-spin ml-2"></i>';
  
  addChatMessage(message, true);
  chatInput.value = '';
  addTypingIndicator();
  
  try {
    let contextMessage;
    let isElementEdit = false;
    
    // Check if an element is selected
    if (selectedElement && selectedElementHTML) {
      // Element-specific editing
      isElementEdit = true;
      const fullCode = contentEl.value;
      const elementIndex = fullCode.indexOf(selectedElementHTML);
      
      let effectiveIndex = elementIndex;
      if (effectiveIndex === -1) {
        const latest = findElementHTMLInContentBySelector(fullCode, selectedElementSelector);
        if (latest) {
          selectedElementHTML = latest;
          effectiveIndex = fullCode.indexOf(selectedElementHTML);
        }
      }
      if (effectiveIndex === -1) {
        addChatMessage('❌ The selected element has been modified. Please select it again.', false);
        isProcessing = false;
        chatSendBtn.disabled = false;
        chatSendBtn.innerHTML = '<span>Send</span><i class="fas fa-paper-plane ml-2"></i>';
        removeTypingIndicator();
        return;
      }
      
      const beforeElement = fullCode.substring(0, effectiveIndex);
      const startLine = beforeElement.split('\n').length;
      const elementLines = selectedElementHTML.split('\n');
      const endLine = startLine + elementLines.length - 1;
      const tag = selectedElement.tagName.toLowerCase();
      
      contextMessage = `I have selected this HTML element (lines ${startLine}-${endLine}) in the code:

\`\`\`html
${selectedElementHTML}
\`\`\`

Task: "${message}"

CRITICAL INSTRUCTIONS - YOU MUST FOLLOW THESE EXACTLY:
1. Read the exact lines above carefully
2. Make ONLY the specific changes requested - do not rewrite the entire element
3. If changing a style/class/attribute, modify only that specific line
4. Preserve all existing code that doesn't need to change
5. YOU MUST return the complete modified HTML element wrapped in a code block
6. Keep the same indentation and formatting style
7. DO NOT just describe what to do - RETURN THE ACTUAL CODE

REQUIRED FORMAT - Your response MUST include:
\`\`\`html
[Put the complete modified HTML element here]
\`\`\`

Do not explain or describe - just return the code block with the modified element.`;
    } else {
      // Full file editing
      const fileInfo = {
        owner: ownerEl.value.trim(),
        repo: repoEl.value.trim(),
        path: pathEl.value.trim(),
        ref: refEl.value.trim() || 'main'
      };
      
      contextMessage = `CRITICAL INSTRUCTIONS: You are a CODE EDITOR, not a website generator. Return ONLY the edited code.

File being edited:
- Repository: ${fileInfo.owner}/${fileInfo.repo}
- Branch: ${fileInfo.ref}
- Path: ${fileInfo.path}

CURRENT CODE:
\`\`\`
${contentEl.value}
\`\`\`

USER REQUEST: ${message}

RESPONSE FORMAT REQUIRED:
1. Brief explanation (1-2 sentences)
2. Complete updated code in a code block

DO NOT:
- Generate new websites or HTML previews
- Create example files
- Provide partial code
- Return anything except the edited version of the file above

RETURN: The COMPLETE edited file content in a markdown code block.`;
    }
    
    const response = await fetch('http://localhost:3000/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: contextMessage,
        sessionId: sessionId
      })
    });
    
    if (!response.ok) {
      throw new Error('Failed to get response from server');
    }
    
    const data = await response.json();
    removeTypingIndicator();
    
    // Try to extract code from response
    const codeBlockMatch = data.response.match(/```[\s\S]*?\n([\s\S]*?)```/);
    if (codeBlockMatch && codeBlockMatch[1]) {
      const updatedCode = codeBlockMatch[1].trim();
      
      if (isElementEdit) {
        // Element-specific edit - store as pending and show Apply button
        pendingElementCode = updatedCode;
        pendingIsElementEdit = true;
        if (typeof refreshPendingBar === 'function') refreshPendingBar();
        
        // Show the code in a preview with Apply button
        addCodePreviewWithApply(data.response, updatedCode, true);
        
        // Update preview to show what it would look like
        const currentContent = contentEl.value;
        const previewContent = replaceOldWithNewRobust(currentContent, selectedElementHTML, updatedCode, selectedElementSelector);
        if (previewContent && autoPreview && autoPreview.checked) {
          renderPreview(previewContent);
        }
        
        console.log('[edit] Element edit ready. Waiting for user to apply.');
        
        // Remove floating prompt if it exists
        const floatingPrompt = document.querySelector('.gjs-floating-prompt');
        if (floatingPrompt) floatingPrompt.remove();
      } else {
        // Full file edit - store as pending code
        pendingCode = updatedCode;
        pendingIsElementEdit = false;
        addCodePreviewWithApply(data.response, pendingCode, false);
        if (typeof refreshPendingBar === 'function') refreshPendingBar();
        if (autoPreview && autoPreview.checked) {
          renderPreview(pendingCode);
        }
      }
    } else {
      // No code block found, just show the response
      addChatMessage(data.response, false);
    }
    
  } catch (error) {
    console.error('Error:', error);
    removeTypingIndicator();
    addChatMessage('Sorry, I encountered an error. Please try again.', false);
  } finally {
    isProcessing = false;
    chatSendBtn.disabled = false;
    chatSendBtn.innerHTML = '<span>Send</span><i class="fas fa-paper-plane ml-2"></i>';
    chatInput.focus();
  }
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const message = chatInput.value.trim();
  if (message) {
    sendChatMessage(message);
  }
});
