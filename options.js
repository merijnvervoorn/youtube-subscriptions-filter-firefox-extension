document.addEventListener('DOMContentLoaded', () => {
  // Tab Navigation
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      e.target.classList.add('active');
      document.getElementById(e.target.dataset.target).classList.add('active');
    });
  });

  // Toggles & Inputs
  const applySubsOnlyCheckbox = document.getElementById('apply-subs-only-checkbox');
  const fadeModeCheckbox = document.getElementById('fade-mode-checkbox');
  const hideWatchedCheckbox = document.getElementById('hide-watched-checkbox');
  const watchedThreshold = document.getElementById('watched-threshold');
  const hideStreamsCheckbox = document.getElementById('hide-streams-checkbox');
  const streamMode = document.getElementById('stream-mode');
  const streamChannelInput = document.getElementById('stream-channel-input');
  const blockedChannelInput = document.getElementById('blocked-channel-input');
  const channelInput = document.getElementById('channel-input');
  const ruleMode = document.getElementById('rule-mode');
  const allowedInput = document.getElementById('allowed-input');
  const keywordInput = document.getElementById('keyword-input');
  const regexInput = document.getElementById('regex-input');
  const manualHidePlacement = document.getElementById('manual-hide-placement');
  const clearManualBtn = document.getElementById('clear-manual-btn');

  // Lists
  const streamList = document.getElementById('stream-list');
  const blockedChannelsList = document.getElementById('blocked-channels-list');
  const rulesList = document.getElementById('rules-list');
  const keywordsList = document.getElementById('keywords-list');
  const regexList = document.getElementById('regex-list');

  // Data Actions
  const exportBtn = document.getElementById('export-btn');
  const importBtn = document.getElementById('import-btn');
  const fileInput = document.getElementById('file-input');
  const syncPushBtn = document.getElementById('sync-push-btn');
  const syncPullBtn = document.getElementById('sync-pull-btn');
  const syncStatus = document.getElementById('sync-status');

  let settings = { 
    channelRules: [], blockedKeywords: [], blockedChannels: [], regexRules: [], manuallyHiddenIds: [],
    applyOnlyToSubs: true, fadeMode: false, hideWatched: false, watchedThreshold: 90,
    hidePastStreams: false, streamFilterMode: 'whitelist', streamChannels: [],
    manualHidePlacement: 'top-left'
  };

  function loadSettings() {
    chrome.storage.local.get(null, (res) => {
      Object.assign(settings, res);
      if (!settings.manuallyHiddenIds) settings.manuallyHiddenIds = [];
      
      applySubsOnlyCheckbox.checked = settings.applyOnlyToSubs ?? true;
      fadeModeCheckbox.checked = settings.fadeMode ?? false;
      hideWatchedCheckbox.checked = settings.hideWatched ?? false;
      watchedThreshold.value = settings.watchedThreshold ?? 90;
      hideStreamsCheckbox.checked = settings.hidePastStreams ?? false;
      streamMode.value = settings.streamFilterMode ?? 'whitelist';
      manualHidePlacement.value = settings.manualHidePlacement ?? 'top-left';
      render();
      
      // Cleanup old bad data structure if it exists from previous version
      if (res.manuallyHiddenTitles) {
        chrome.storage.local.remove('manuallyHiddenTitles');
      }
    });
  }

  function saveSettings() { chrome.storage.local.set(settings); }

  function showStatus(msg) {
    syncStatus.textContent = msg;
    syncStatus.style.display = 'block';
    setTimeout(() => { syncStatus.style.display = 'none'; }, 3000);
  }

  // --- DATA MANAGEMENT ---
  exportBtn.addEventListener('click', () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(settings, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", "ytsubfilter-backup.json");
    dlAnchorElem.click();
  });

  importBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target.result);
        Object.assign(settings, importedData);
        saveSettings(); loadSettings(); showStatus('Backup imported!');
      } catch (err) { alert("Invalid backup file."); }
    };
    reader.readAsText(file);
    fileInput.value = ''; 
  });

  syncPushBtn.addEventListener('click', () => { chrome.storage.sync.set(settings, () => showStatus('Pushed to Firefox Cloud!')); });
  syncPullBtn.addEventListener('click', () => {
    chrome.storage.sync.get(null, (res) => {
      if (Object.keys(res).length === 0) return alert('No data found in cloud.');
      Object.assign(settings, res); saveSettings(); loadSettings(); showStatus('Pulled from Firefox Cloud!');
    });
  });

  // --- EVENT LISTENERS ---
  applySubsOnlyCheckbox.addEventListener('change', (e) => { settings.applyOnlyToSubs = e.target.checked; saveSettings(); });
  fadeModeCheckbox.addEventListener('change', (e) => { settings.fadeMode = e.target.checked; saveSettings(); });
  hideWatchedCheckbox.addEventListener('change', (e) => { settings.hideWatched = e.target.checked; saveSettings(); });
  watchedThreshold.addEventListener('change', (e) => { settings.watchedThreshold = parseInt(e.target.value, 10) || 90; saveSettings(); });
  hideStreamsCheckbox.addEventListener('change', (e) => { settings.hidePastStreams = e.target.checked; saveSettings(); });
  streamMode.addEventListener('change', (e) => { settings.streamFilterMode = e.target.value; saveSettings(); });
  manualHidePlacement.addEventListener('change', (e) => { settings.manualHidePlacement = e.target.value; saveSettings(); });
  
  clearManualBtn.addEventListener('click', () => {
    if (confirm("Are you sure you want to clear your history of manually hidden videos?")) {
      settings.manuallyHiddenIds = [];
      saveSettings();
    }
  });

  function renderList(container, dataArray, renderCallback) {
    container.textContent = '';
    dataArray.forEach((item, index) => {
      const div = document.createElement('div'); div.className = 'list-item';
      const textDiv = document.createElement('div'); textDiv.className = 'rule-text';
      renderCallback(item, textDiv);
      const removeBtn = document.createElement('button'); removeBtn.className = 'remove';
      removeBtn.dataset.index = index; removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', (e) => { dataArray.splice(e.target.dataset.index, 1); saveSettings(); render(); });
      div.appendChild(textDiv); div.appendChild(removeBtn); container.appendChild(div);
    });
  }

  function render() {
    renderList(streamList, settings.streamChannels || [], (ch, td) => { const span = document.createElement('span'); span.className = 'text-content'; span.textContent = ch; td.appendChild(span); });
    renderList(blockedChannelsList, settings.blockedChannels || [], (ch, td) => { const span = document.createElement('span'); span.className = 'text-content'; span.textContent = ch; td.appendChild(span); });
    renderList(rulesList, settings.channelRules || [], (rule, td) => {
      const s = document.createElement('strong'); s.textContent = rule.channel; 
      const b = document.createElement('span'); b.className = rule.mode === 'only' ? 'badge black' : 'badge'; b.textContent = rule.mode === 'only' ? 'HIDES' : 'ONLY';
      const sp = document.createElement('span'); sp.className = 'text-content'; sp.textContent = rule.allowed;
      td.appendChild(s); td.appendChild(document.createTextNode(' ')); td.appendChild(b); td.appendChild(document.createTextNode(' ')); td.appendChild(sp);
    });
    renderList(keywordsList, settings.blockedKeywords || [], (kw, td) => { const span = document.createElement('span'); span.className = 'text-content'; span.textContent = kw; td.appendChild(span); });
    renderList(regexList, settings.regexRules || [], (rx, td) => {
      const b = document.createElement('span'); b.className = 'badge black'; b.textContent = 'REGEX';
      const sp = document.createElement('span'); sp.className = 'text-content'; sp.textContent = rx;
      td.appendChild(b); td.appendChild(document.createTextNode(' ')); td.appendChild(sp);
    });
  }

  // Inputs
  document.getElementById('add-stream-btn').addEventListener('click', () => { if (streamChannelInput.value.trim()) { settings.streamChannels.push(streamChannelInput.value.trim()); streamChannelInput.value = ''; saveSettings(); render(); } });
  document.getElementById('add-blocked-channel-btn').addEventListener('click', () => { if (blockedChannelInput.value.trim()) { settings.blockedChannels.push(blockedChannelInput.value.trim()); blockedChannelInput.value = ''; saveSettings(); render(); } });
  document.getElementById('add-rule-btn').addEventListener('click', () => {
    if (channelInput.value.trim() && allowedInput.value.trim()) {
      settings.channelRules.push({ channel: channelInput.value.trim(), allowed: allowedInput.value.trim(), mode: ruleMode.value });
      channelInput.value = ''; allowedInput.value = ''; saveSettings(); render();
    }
  });
  document.getElementById('add-keyword-btn').addEventListener('click', () => { if (keywordInput.value.trim()) { settings.blockedKeywords.push(keywordInput.value.trim()); keywordInput.value = ''; saveSettings(); render(); } });
  document.getElementById('add-regex-btn').addEventListener('click', () => {
    if (regexInput.value.trim()) {
      try { new RegExp(regexInput.value.trim()); } catch (e) { alert("Invalid Regular Expression"); return; }
      settings.regexRules.push(regexInput.value.trim()); regexInput.value = ''; saveSettings(); render();
    }
  });

  loadSettings();
});