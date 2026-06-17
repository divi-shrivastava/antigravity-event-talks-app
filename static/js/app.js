// State Management
let appState = {
    releases: [],
    selectedUpdates: new Set(),
    activeCategory: 'all',
    searchQuery: ''
};

// UI Elements
const elements = {
    refreshBtn: document.getElementById('refreshBtn'),
    statusLabel: document.getElementById('statusLabel'),
    statusDot: document.querySelector('.status-dot'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    categoryFilters: document.getElementById('categoryFilters'),
    feedLoader: document.getElementById('feedLoader'),
    emptyState: document.getElementById('emptyState'),
    releaseTimeline: document.getElementById('releaseTimeline'),
    sharingActionBar: document.getElementById('sharingActionBar'),
    selectedCountText: document.getElementById('selectedCountText'),
    clearSelectionBtn: document.getElementById('clearSelectionBtn'),
    tweetSelectedBtn: document.getElementById('tweetSelectedBtn'),
    tweetModal: document.getElementById('tweetModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    tweetTextarea: document.getElementById('tweetTextarea'),
    charProgress: document.getElementById('charProgress'),
    charCountLabel: document.getElementById('charCountLabel'),
    publishTweetBtn: document.getElementById('publishTweetBtn')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();
    setupEventListeners();
    initProgressRing();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh feed
    elements.refreshBtn.addEventListener('click', fetchReleases);

    // Search input
    elements.searchInput.addEventListener('input', (e) => {
        appState.searchQuery = e.target.value.trim().toLowerCase();
        toggleClearSearchButton();
        renderFeed();
    });

    // Clear search
    elements.clearSearchBtn.addEventListener('click', () => {
        elements.searchInput.value = '';
        appState.searchQuery = '';
        toggleClearSearchButton();
        renderFeed();
    });

    // Category filters
    elements.categoryFilters.addEventListener('click', (e) => {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;

        // Update active class
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        appState.activeCategory = chip.dataset.category;
        renderFeed();
    });

    // Selection Bar Actions
    elements.clearSelectionBtn.addEventListener('click', clearAllSelections);
    elements.tweetSelectedBtn.addEventListener('click', openTweetComposerForSelected);

    // Modal Actions
    elements.closeModalBtn.addEventListener('click', closeTweetComposer);
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) closeTweetComposer();
    });

    // Tweet editing characters count
    elements.tweetTextarea.addEventListener('input', updateTweetCharacterCount);

    // Publish tweet trigger
    elements.publishTweetBtn.addEventListener('click', publishTweet);
}

// Fetch Release Notes from Backend
async function fetchReleases() {
    setLoadingState(true);
    updateStatus('Syncing with Google Cloud...', 'orange');
    
    try {
        const response = await fetch('/api/releases');
        if (!response.ok) throw new Error('Network response was not ok');
        
        const result = await response.json();
        if (result.status === 'success') {
            appState.releases = result.data;
            clearAllSelections(); // Reset selection on new fetch
            renderFeed();
            updateStatus('Synced', 'green');
        } else {
            throw new Error(result.message || 'Failed to fetch release notes');
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        updateStatus('Sync Failed', 'orange');
        showErrorState();
    } finally {
        setLoadingState(false);
    }
}

// Loading States
function setLoadingState(isLoading) {
    if (isLoading) {
        elements.feedLoader.style.display = 'flex';
        elements.releaseTimeline.style.display = 'none';
        elements.emptyState.style.display = 'none';
        elements.refreshBtn.querySelector('.icon-refresh').classList.add('spinning');
        elements.refreshBtn.disabled = true;
    } else {
        elements.feedLoader.style.display = 'none';
        elements.refreshBtn.querySelector('.icon-refresh').classList.remove('spinning');
        elements.refreshBtn.disabled = false;
    }
}

function showErrorState() {
    elements.releaseTimeline.style.display = 'none';
    elements.emptyState.style.display = 'flex';
    elements.emptyState.querySelector('h3').textContent = 'Error Loading Release Notes';
    elements.emptyState.querySelector('p').textContent = 'Could not fetch data from BigQuery feed. Please check your network connection and try again.';
}

function updateStatus(text, type) {
    elements.statusLabel.textContent = text;
    elements.statusDot.className = `status-dot ${type}`;
}

function toggleClearSearchButton() {
    if (appState.searchQuery.length > 0) {
        elements.clearSearchBtn.style.display = 'block';
    } else {
        elements.clearSearchBtn.style.display = 'none';
    }
}

// Render release feed based on filters/search
function renderFeed() {
    const timeline = elements.releaseTimeline;
    timeline.innerHTML = '';
    
    let hasMatches = false;

    // Filter data
    appState.releases.forEach(dateGroup => {
        // Filter updates inside the group
        const matchingUpdates = dateGroup.updates.filter(update => {
            const matchesCategory = appState.activeCategory === 'all' || update.type === appState.activeCategory;
            const matchesSearch = appState.searchQuery === '' || 
                                  update.content_text.toLowerCase().includes(appState.searchQuery) ||
                                  update.type.toLowerCase().includes(appState.searchQuery) ||
                                  dateGroup.date.toLowerCase().includes(appState.searchQuery);
            return matchesCategory && matchesSearch;
        });

        if (matchingUpdates.length > 0) {
            hasMatches = true;
            
            // Create Date Group Element
            const dateGroupEl = document.createElement('div');
            dateGroupEl.className = 'date-group';
            
            const dateHeader = document.createElement('div');
            dateHeader.className = 'date-header';
            
            const dateText = document.createElement('span');
            dateText.className = 'date-text';
            dateText.textContent = dateGroup.date;
            
            const dateLine = document.createElement('div');
            dateLine.className = 'date-line';
            
            const dateBadge = document.createElement('span');
            dateBadge.className = 'date-badge';
            dateBadge.textContent = matchingUpdates.length + (matchingUpdates.length === 1 ? ' update' : ' updates');
            
            dateHeader.appendChild(dateText);
            dateHeader.appendChild(dateLine);
            dateHeader.appendChild(dateBadge);
            dateGroupEl.appendChild(dateHeader);
            
            const updateList = document.createElement('div');
            updateList.className = 'update-list';
            
            matchingUpdates.forEach(update => {
                const isChecked = appState.selectedUpdates.has(update.id);
                const card = document.createElement('article');
                card.className = `update-card ${update.type.toLowerCase()}-card`;
                card.id = `card-${update.id}`;
                
                card.innerHTML = `
                    <div class="update-header">
                        <div class="badge-wrapper">
                            <span class="category-badge badge-${update.type.toLowerCase()}">${update.type}</span>
                        </div>
                        <label class="selection-container">
                            <input type="checkbox" class="update-checkbox" data-id="${update.id}" ${isChecked ? 'checked' : ''}>
                            <span class="custom-checkbox"></span>
                            <span class="checkbox-label">Select to Tweet</span>
                        </label>
                    </div>
                    <div class="update-body">
                        ${update.content_html}
                    </div>
                    <div class="update-actions">
                        <button class="btn btn-secondary btn-sm single-tweet-btn" data-id="${update.id}">
                            <svg class="twitter-icon" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2005/svg">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                            <span>Tweet Update</span>
                        </button>
                    </div>
                `;
                
                // Add event listeners to elements inside the card
                const checkbox = card.querySelector('.update-checkbox');
                checkbox.addEventListener('change', (e) => handleSelectionToggle(update.id, e.target.checked));
                
                const tweetBtn = card.querySelector('.single-tweet-btn');
                tweetBtn.addEventListener('click', () => openTweetComposerForSingle(update));
                
                updateList.appendChild(card);
            });
            
            dateGroupEl.appendChild(updateList);
            timeline.appendChild(dateGroupEl);
        }
    });

    if (hasMatches) {
        timeline.style.display = 'flex';
        elements.emptyState.style.display = 'none';
    } else {
        timeline.style.display = 'none';
        elements.emptyState.style.display = 'flex';
        elements.emptyState.querySelector('h3').textContent = 'No matching release notes found';
        elements.emptyState.querySelector('p').textContent = 'Try adjusting your keywords or category filters.';
    }
}

// Handle checkbox selection toggles
function handleSelectionToggle(id, isSelected) {
    if (isSelected) {
        appState.selectedUpdates.add(id);
    } else {
        appState.selectedUpdates.delete(id);
    }
    updateSharingActionBar();
}

function updateSharingActionBar() {
    const count = appState.selectedUpdates.size;
    elements.selectedCountText.textContent = `${count} update${count === 1 ? '' : 's'} selected`;
    
    if (count > 0) {
        elements.sharingActionBar.classList.add('visible');
    } else {
        elements.sharingActionBar.classList.remove('visible');
    }
}

function clearAllSelections() {
    appState.selectedUpdates.clear();
    document.querySelectorAll('.update-checkbox').forEach(cb => cb.checked = false);
    updateSharingActionBar();
}

// Compose tweet logic for a single update
function openTweetComposerForSingle(update) {
    // Find the date of this update
    let dateStr = "BigQuery Update";
    for (const group of appState.releases) {
        if (group.updates.some(u => u.id === update.id)) {
            dateStr = group.date;
            break;
        }
    }

    // Format draft
    let draft = `BigQuery ${update.type} (${dateStr}):\n\n`;
    
    // We clean up trailing spaces/newlines and limit the update text
    let content = update.content_text;
    
    // Let's cap the text to fit comfortably in X limit (280 chars)
    const url = "https://docs.cloud.google.com/bigquery/docs/release-notes";
    const hashtag = " #BigQuery #GoogleCloud";
    const overhead = draft.length + hashtag.length + 10; // Extra buffer
    const limit = 280 - overhead;
    
    if (content.length > limit) {
        content = content.slice(0, limit - 3) + '...';
    }
    
    draft += `${content}\n\n`;
    draft += `#BigQuery #GoogleCloud`;
    
    openTweetComposer(draft);
}

// Compose tweet logic for multiple selected updates
function openTweetComposerForSelected() {
    if (appState.selectedUpdates.size === 0) return;
    
    // Collect all selected updates with details
    const selectedList = [];
    appState.releases.forEach(group => {
        group.updates.forEach(update => {
            if (appState.selectedUpdates.has(update.id)) {
                selectedList.push({
                    date: group.date,
                    type: update.type,
                    text: update.content_text
                });
            }
        });
    });

    let draft = `New #BigQuery Updates:\n\n`;
    
    // Assemble bullet points
    selectedList.forEach((item, index) => {
        let updateText = `${item.type}: ${item.text}`;
        draft += `• ${updateText}\n`;
    });
    
    draft += `\n#GoogleCloud #DataAnalytics`;
    
    // If the combined draft is too long, we will truncate the bullet items intelligently
    if (draft.length > 280) {
        draft = `New #BigQuery Updates:\n\n`;
        // Try to write shortened versions
        selectedList.forEach(item => {
            let maxItemLen = Math.floor((220 - draft.length) / (selectedList.length - selectedList.indexOf(item)));
            if (maxItemLen < 20) maxItemLen = 20; // safe minimum
            
            let itemText = `${item.type}: ${item.text}`;
            if (itemText.length > maxItemLen) {
                itemText = itemText.slice(0, maxItemLen - 3) + '...';
            }
            draft += `• ${itemText}\n`;
        });
        draft += `\n#GoogleCloud #DataAnalytics`;
    }
    
    openTweetComposer(draft);
}

// Tweet Composer Modal Controls
function openTweetComposer(text) {
    elements.tweetTextarea.value = text;
    elements.tweetModal.classList.add('visible');
    updateTweetCharacterCount();
}

function closeTweetComposer() {
    elements.tweetModal.classList.remove('visible');
}

// Circular Character Progress Ring logic
let circumference;

function initProgressRing() {
    const radius = elements.charProgress.r.baseVal.value;
    circumference = radius * 2 * Math.PI;
    
    elements.charProgress.style.strokeDasharray = `${circumference} ${circumference}`;
    elements.charProgress.style.strokeDashoffset = circumference;
}

function setProgress(percent) {
    const offset = circumference - (percent / 100 * circumference);
    elements.charProgress.style.strokeDashoffset = offset;
}

function updateTweetCharacterCount() {
    const text = elements.tweetTextarea.value;
    const len = text.length;
    const remaining = 280 - len;
    
    elements.charCountLabel.textContent = remaining;
    
    // Character Progress percentage
    const percent = Math.min((len / 280) * 100, 100);
    setProgress(percent);
    
    // Change progress ring color based on character counts
    if (remaining < 0) {
        elements.charProgress.style.stroke = 'var(--color-breaking)';
        elements.charCountLabel.className = 'char-count-text error';
        elements.publishTweetBtn.disabled = true;
    } else if (remaining <= 40) {
        elements.charProgress.style.stroke = 'var(--color-change)';
        elements.charCountLabel.className = 'char-count-text warning';
        elements.publishTweetBtn.disabled = false;
    } else {
        elements.charProgress.style.stroke = 'var(--twitter-blue)';
        elements.charCountLabel.className = 'char-count-text';
        elements.publishTweetBtn.disabled = false;
    }
}

// Publish tweet using X Web Intent API
function publishTweet() {
    const text = elements.tweetTextarea.value;
    if (text.length > 280) return; // double check guard
    
    const encodedText = encodeURIComponent(text);
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    
    // Open in a new tab/window
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    
    // Close modal and clear selection
    closeTweetComposer();
    clearAllSelections();
}
