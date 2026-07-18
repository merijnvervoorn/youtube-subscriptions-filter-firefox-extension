let channelRules = [];
let blockedKeywords = [];
let blockedChannels = [];
let regexRules = [];
let applyOnlyToSubs = true;
let fadeMode = false;
let hideWatched = false;
let watchedThreshold = 90;
let hidePastStreams = false;
let streamFilterMode = 'whitelist';
let streamChannels = [];

function loadSettingsAndFilter() {
  chrome.storage.local.get(null, (res) => {
    if (res.channelRules) channelRules = res.channelRules;
    if (res.blockedKeywords) blockedKeywords = res.blockedKeywords;
    if (res.blockedChannels) blockedChannels = res.blockedChannels;
    if (res.regexRules) regexRules = res.regexRules;
    if (res.applyOnlyToSubs !== undefined) applyOnlyToSubs = res.applyOnlyToSubs;
    if (res.fadeMode !== undefined) fadeMode = res.fadeMode;
    if (res.hideWatched !== undefined) hideWatched = res.hideWatched;
    if (res.watchedThreshold !== undefined) watchedThreshold = res.watchedThreshold;
    if (res.hidePastStreams !== undefined) hidePastStreams = res.hidePastStreams;
    if (res.streamFilterMode) streamFilterMode = res.streamFilterMode;
    if (res.streamChannels) streamChannels = res.streamChannels;
    
    const checkedVideos = document.querySelectorAll('[data-yt-filter-checked]');
    checkedVideos.forEach(v => {
      v.removeAttribute('data-yt-filter-checked');
      delete v.dataset.ytFilteredTitle;
    });
    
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
    
    if (!channelEl) {
      channelEl = video.querySelector('.ytContentMetadataViewModelMetadataRow:first-child');
    }
    
    if (titleEl && channelEl) {
      const rawTitle = titleEl.getAttribute('title') || titleEl.textContent;
      const rawChannel = channelEl.getAttribute('title') || channelEl.textContent;
      
      if (rawTitle && rawChannel) {
        const title = rawTitle.toLowerCase().trim();
        const channel = rawChannel.toLowerCase().trim();
        
        if (video.dataset.ytFilteredTitle === title) return;
        video.dataset.ytFilteredTitle = title;
        video.setAttribute('data-yt-filter-checked', 'true');
        
        let shouldHide = false;
        
        if (filteringActive) {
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
        
        const wrapper = video.closest('ytd-rich-item-renderer, ytd-grid-video-renderer') || video;

        if (shouldHide) {
          if (fadeMode) {
            // Apply Fade Styles
            wrapper.style.setProperty('opacity', '0.2', 'important');
            wrapper.style.setProperty('filter', 'grayscale(100%)', 'important');
            
            // Ensure visibility properties are active
            wrapper.style.display = '';
            wrapper.style.width = '';
            wrapper.style.height = '';
            wrapper.style.margin = '';
            wrapper.style.padding = '';
            wrapper.style.visibility = '';
          } else {
            // Standard Nuke/Hide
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
          // Restore Completely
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