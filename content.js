let channelRules = [];
let blockedKeywords = [];
let blockedChannels = [];
let regexRules = [];
let manuallyHiddenIds = []; 
let applyOnlyToSubs = true;
let fadeMode = false;
let hideWatched = false;
let watchedThreshold = 90;
let hidePastStreams = false;
let streamFilterMode = 'whitelist';
let streamChannels = [];
let manualHidePlacement = 'top-left';

const MAX_HIDDEN_VIDEOS = 1000; 

function injectStyles() {
  if (document.getElementById('yt-sub-filter-styles')) {
    document.getElementById('yt-sub-filter-styles').remove();
  }
  
  const style = document.createElement('style');
  style.id = 'yt-sub-filter-styles';
  
  let cssText = `
    .yt-sub-filter-hide-btn {
      background: rgba(0, 0, 0, 0.8) !important;
      color: white !important;
      border: none !important;
      border-radius: 50% !important;
      font-family: Arial, sans-serif !important;
      font-weight: bold !important;
      line-height: 1 !important;
      cursor: pointer !important;
      opacity: 0;
      transition: opacity 0.2s, background 0.2s;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      z-index: 2147483647 !important; 
    }
    ytd-rich-item-renderer:hover .yt-sub-filter-hide-btn,
    ytd-grid-video-renderer:hover .yt-sub-filter-hide-btn,
    ytd-video-renderer:hover .yt-sub-filter-hide-btn,
    yt-lockup-view-model:hover .yt-sub-filter-hide-btn {
      opacity: 1 !important;
      pointer-events: auto !important;
    }
    .yt-sub-filter-hide-btn:hover {
      background: #ff0000 !important;
    }
    .placement-top-left {
      position: absolute !important;
      top: 8px !important;
      left: 8px !important; 
      width: 28px !important;
      height: 28px !important;
      font-size: 14px !important;
      box-shadow: 0 2px 5px rgba(0,0,0,0.6) !important;
    }
    .placement-menu {
      position: relative !important;
      margin-right: 8px !important;
      width: 24px !important;
      height: 24px !important;
      font-size: 12px !important;
      flex-shrink: 0 !important;
    }
  `;

  // If the user chooses the Top-Left thumbnail placement, we aggressively disable 
  // the inline preview player so it doesn't steal the hover state or cover the button.
  if (manualHidePlacement === 'top-left') {
    cssText += `
      ytd-video-preview, #video-preview, yt-inline-player-controls {
        display: none !important;
      }
    `;
  }

  style.textContent = cssText;
  document.head.appendChild(style);
}

function loadSettingsAndFilter() {
  chrome.storage.local.get(null, (res) => {
    if (res.channelRules) channelRules = res.channelRules;
    if (res.blockedKeywords) blockedKeywords = res.blockedKeywords;
    if (res.blockedChannels) blockedChannels = res.blockedChannels;
    if (res.regexRules) regexRules = res.regexRules;
    if (res.manuallyHiddenIds) manuallyHiddenIds = res.manuallyHiddenIds;
    if (res.applyOnlyToSubs !== undefined) applyOnlyToSubs = res.applyOnlyToSubs;
    if (res.fadeMode !== undefined) fadeMode = res.fadeMode;
    if (res.hideWatched !== undefined) hideWatched = res.hideWatched;
    if (res.watchedThreshold !== undefined) watchedThreshold = res.watchedThreshold;
    if (res.hidePastStreams !== undefined) hidePastStreams = res.hidePastStreams;
    if (res.streamFilterMode) streamFilterMode = res.streamFilterMode;
    if (res.streamChannels) streamChannels = res.streamChannels;
    if (res.manualHidePlacement) manualHidePlacement = res.manualHidePlacement;
    
    injectStyles(); 

    const checkedVideos = document.querySelectorAll('[data-yt-filter-checked]');
    checkedVideos.forEach(v => {
      v.removeAttribute('data-yt-filter-checked');
      delete v.dataset.ytFilteredTitle;
    });
    
    const allOldBtns = document.querySelectorAll('.yt-sub-filter-hide-btn');
    allOldBtns.forEach(btn => btn.remove());
    
    filterVideos();
  });
}

loadSettingsAndFilter();
observeYouTube();

chrome.storage.onChanged.addListener(() => {
  loadSettingsAndFilter();
});

document.addEventListener('yt-navigate-finish', () => {
  const checkedVideos = document.querySelectorAll('[data-yt-filter-checked]');
  checkedVideos.forEach(v => {
    v.removeAttribute('data-yt-filter-checked');
    delete v.dataset.ytFilteredTitle;
  });
  filterVideos();
});

function observeYouTube() {
  const observer = new MutationObserver(() => filterVideos());
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

function filterVideos() {
  const isSubsPage = window.location.pathname === '/feed/subscriptions';
  const filteringActive = !applyOnlyToSubs || isSubsPage;

  const videos = document.querySelectorAll(`
    ytd-rich-item-renderer, 
    ytd-grid-video-renderer, 
    ytd-video-renderer,
    yt-lockup-view-model
  `);
  
  videos.forEach(video => {
    const titleEl = video.querySelector('#video-title, h3.ytLockupMetadataViewModelHeadingReset');
    let channelEl = video.querySelector('ytd-channel-name a, .ytContentMetadataViewModelMetadataRow a[href^="/@"]');
    
    let videoId = null;
    const linkEl = video.querySelector('a[href*="/watch?v="]');
    if (linkEl) {
      const match = linkEl.getAttribute('href').match(/v=([a-zA-Z0-9_-]{11})/);
      if (match) videoId = match[1];
    }
    
    if (!channelEl) {
      channelEl = video.querySelector('.ytContentMetadataViewModelMetadataRow:first-child');
    }
    
    if (titleEl && channelEl && videoId) {
      const rawTitle = titleEl.getAttribute('title') || titleEl.textContent;
      const rawChannel = channelEl.getAttribute('title') || channelEl.textContent;
      
      if (rawTitle && rawChannel) {
        const title = rawTitle.toLowerCase().trim();
        const channel = rawChannel.toLowerCase().trim();
        const originalTitle = rawTitle.trim();
        
        if (video.dataset.ytFilteredTitle === title) return;
        video.dataset.ytFilteredTitle = title;
        video.setAttribute('data-yt-filter-checked', 'true');
        
        if (manualHidePlacement !== 'none' && !video.querySelector('.yt-sub-filter-hide-btn')) {
          const hideBtn = document.createElement('button');
          hideBtn.className = 'yt-sub-filter-hide-btn';
          hideBtn.textContent = '✕';
          hideBtn.title = 'Local Hide (Does not affect YouTube algorithm)';
          hideBtn.addEventListener('click', (e) => {
            e.preventDefault(); 
            e.stopPropagation();
            if (!manuallyHiddenIds.includes(videoId)) {
              manuallyHiddenIds.push(videoId);
              if (manuallyHiddenIds.length > MAX_HIDDEN_VIDEOS) {
                manuallyHiddenIds.shift();
              }
              chrome.storage.local.set({ manuallyHiddenIds });
            }
          });
          
          if (manualHidePlacement === 'top-left') {
            hideBtn.classList.add('placement-top-left');
            video.style.position = 'relative'; 
            video.appendChild(hideBtn); 
          } else if (manualHidePlacement === 'menu') {
            hideBtn.classList.add('placement-menu');
            const menuContainer = video.querySelector('ytd-menu-renderer, .ytLockupMetadataViewModelMenuButton');
            if (menuContainer && menuContainer.parentNode) {
              menuContainer.parentNode.style.display = 'flex';
              menuContainer.parentNode.style.alignItems = 'center';
              menuContainer.parentNode.insertBefore(hideBtn, menuContainer);
            } else {
              hideBtn.classList.remove('placement-menu');
              hideBtn.classList.add('placement-top-left');
              video.style.position = 'relative';
              video.appendChild(hideBtn);
            }
          }
        }

        let shouldHide = false;
        
        if (filteringActive) {
          if (manuallyHiddenIds.includes(videoId)) {
            shouldHide = true;
          }

          if (hideWatched && !shouldHide) {
            let watchedPercentage = 0;
            const oldProgressEl = video.querySelector('ytd-thumbnail-overlay-resume-playback-renderer #progress');
            if (oldProgressEl) {
              const match = (oldProgressEl.getAttribute('style') || '').match(/width:\s*(\d+(\.\d+)?)%/);
              if (match) watchedPercentage = parseFloat(match[1]);
            }
            const newProgressEl = video.querySelector('.ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment');
            if (newProgressEl) {
              const match = (newProgressEl.getAttribute('style') || '').match(/width:\s*(\d+(\.\d+)?)%/);
              if (match) watchedPercentage = parseFloat(match[1]);
            }
            if (watchedPercentage >= watchedThreshold) shouldHide = true;
          }

          if (hidePastStreams && !shouldHide) {
            const metadataEls = video.querySelectorAll('.ytContentMetadataViewModelMetadataText');
            let isStream = false;
            for (const meta of metadataEls) {
              const metaText = meta.textContent.toLowerCase();
              const streamIndicators = ['streamed', 'gestreamd', 'gestreamt', 'diffusé', 'transmitido', 'emitido', 'strimmato', 'transmis', 'wyemitowano', 'стрим', 'yayınlandı', 'ストリーミング'];
              if (streamIndicators.some(kw => metaText.includes(kw))) { isStream = true; break; }
            }
            if (isStream) {
              const isChannelInList = streamChannels.some(c => channel.includes(c.toLowerCase().trim()));
              if (streamFilterMode === 'whitelist' && !isChannelInList) shouldHide = true;
              else if (streamFilterMode === 'blacklist' && isChannelInList) shouldHide = true;
            }
          }
          
          if (!shouldHide) {
            for (const blockedChan of blockedChannels) {
              if (blockedChan.toLowerCase().trim() && channel.includes(blockedChan.toLowerCase().trim())) { shouldHide = true; break; }
            }
          }
          
          if (!shouldHide) {
            for (const keyword of blockedKeywords) {
              if (keyword.toLowerCase().trim() && title.includes(keyword.toLowerCase().trim())) { shouldHide = true; break; }
            }
          }

          if (!shouldHide) {
            for (const regexString of regexRules) {
              try {
                if (new RegExp(regexString, 'i').test(title)) { shouldHide = true; break; }
              } catch (e) {}
            }
          }
          
          if (!shouldHide) {
            for (const rule of channelRules) {
              const ruleChannel = rule.channel.toLowerCase().trim();
              if (ruleChannel && channel.includes(ruleChannel)) {
                const hasKeyword = title.includes(rule.allowed.toLowerCase().trim());
                if ((rule.mode || 'except') === 'except' && !hasKeyword) shouldHide = true;
                else if ((rule.mode || 'except') === 'only' && hasKeyword) shouldHide = true;
                if (shouldHide) break; 
              }
            }
          }
        }
        
        const wrapper = video;

        if (shouldHide) {
          if (fadeMode) {
            wrapper.style.setProperty('opacity', '0.2', 'important');
            wrapper.style.setProperty('filter', 'grayscale(100%)', 'important');
            wrapper.style.display = '';
            wrapper.style.width = '';
            wrapper.style.height = '';
            wrapper.style.margin = '';
            wrapper.style.padding = '';
            wrapper.style.visibility = '';
          } else {
            wrapper.style.setProperty('display', 'none', 'important');
            wrapper.style.setProperty('width', '0', 'important');
            wrapper.style.setProperty('height', '0', 'important');
            wrapper.style.setProperty('margin', '0', 'important');
            wrapper.style.setProperty('padding', '0', 'important');
            wrapper.style.setProperty('visibility', 'hidden', 'important');
            wrapper.style.setProperty('opacity', '0', 'important');
            wrapper.style.setProperty('overflow', 'hidden', 'important');
            wrapper.style.setProperty('pointer-events', 'none', 'important');
          }
        } else {
          wrapper.style.display = '';
          wrapper.style.width = '';
          wrapper.style.height = '';
          wrapper.style.margin = '';
          wrapper.style.padding = '';
          wrapper.style.visibility = '';
          wrapper.style.opacity = '';
          wrapper.style.overflow = '';
          wrapper.style.pointerEvents = '';
          wrapper.style.filter = '';
        }
      }
    }
  });
}