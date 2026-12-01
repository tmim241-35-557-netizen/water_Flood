const DEFAULT_CENTER = [23.8103, 90.4125];
const app = document.getElementById('app');
let map;
let markersLayer;
let safeRoutesLayer;
let routePinsLayer;
let reportPinLayer;
let currentUser = null;
let routeStart = null;
let routeDestination = null;
let routeMapSelection = 'start';
let reportDashboardPollTimer = null;

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
})[character]);

window.addEventListener('DOMContentLoaded', () => {
    checkExistingAuth();
    document.getElementById('logoutBtn').addEventListener('click', logout);
    document.getElementById('menuToggle').addEventListener('click', toggleMenu);
    window.addEventListener('hashchange', renderRoute);
    renderRoute();
});

function checkExistingAuth() {
    const user = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    try {
        currentUser = user && token ? JSON.parse(user) : null;
    } catch (error) {
        currentUser = null;
        localStorage.removeItem('user');
        localStorage.removeItem('token');
    }
    updateHeader();
}

function updateHeader() {
    const status = document.getElementById('userStatus');
    const loginButton = document.getElementById('loginBtn');
    const logoutButton = document.getElementById('logoutBtn');
    const adminLink = document.querySelector('[data-nav="admin"]');
    status.textContent = currentUser ? `${currentUser.name} · ${currentUser.role}` : 'Guest';
    loginButton.hidden = Boolean(currentUser);
    logoutButton.hidden = !currentUser;
    adminLink.hidden = currentUser?.role !== 'admin';
}

function toggleMenu() {
    const nav = document.getElementById('siteNav');
    const toggle = document.getElementById('menuToggle');
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    nav.classList.toggle('is-open', !expanded);
}

function renderRoute() {
    const route = window.location.hash.replace(/^#\/?/, '') || 'home';
    destroyMap();
    document.getElementById('siteNav').classList.remove('is-open');
    document.getElementById('menuToggle').setAttribute('aria-expanded', 'false');
    document.querySelectorAll('[data-nav]').forEach((link) => {
        const activeNav = route === 'user' ? 'reports' : route;
        link.classList.toggle('active', link.dataset.nav === activeNav);
    });

    if (route === 'login' || route === 'register') {
        renderAuthPage(route);
    } else if (route === 'admin') {
        if (currentUser?.role !== 'admin') {
            window.location.hash = currentUser ? '/user' : '/login';
            return;
        }
        renderAdminPage();
    } else if (route === 'routes' || route === 'safe-route') {
        renderRoutePage();
    } else if (route === 'community') {
        renderCommunityPage();
    } else if (route === 'report') {
        renderReportSubmissionPage();
    } else if (route === 'reports' || route === 'user' || route === 'dashboard') {
        renderUserPage();
    } else {
        renderHomePage();
    }
    app.focus({ preventScroll: true });
}

function renderHomePage() {
    app.innerHTML = `
        <section class="hero">
            <div class="hero-copy">
                <span class="eyebrow"><span class="live-dot"></span> Community-powered road and safety updates</span>
                <h1>Travel with<br><span>better information.</span></h1>
                <p>Check road reports, understand local risks, and share what you see. Community updates help everyone make more informed decisions.</p>
                <div class="hero-actions">
                    <a class="button button-light" href="#/routes">Plan a safer route <span aria-hidden="true">→</span></a>
                    <a class="hero-link" href="#/reports">View latest reports</a>
                </div>
                <div class="hero-location"><span aria-hidden="true">⌖</span> Community-informed <span class="location-divider">·</span> Built for Bangladesh</div>
            </div>
            <div class="hero-art">
                <div class="hero-map-grid" aria-hidden="true"></div>
                <div class="route-preview" aria-hidden="true"><span class="route-dot start"></span><span class="route-line"></span><span class="route-dot end"></span></div>
                <div class="map-status-card status-safe"><i></i><span><strong>Clear route</strong><small>Recent community check</small></span></div>
                <div class="map-status-card status-alert"><i></i><span><strong>Road alert</strong><small>Waterlogging reported</small></span></div>
                <span class="art-label"><span class="live-dot"></span> Dhaka road watch</span>
            </div>
        </section>
        <section class="home-content">
            <div class="section-heading">
                <div><span class="eyebrow eyebrow-green">Everything you need in one place</span><h2>Know more before you go.</h2></div>
                <a class="text-link" href="#/reports">Open report dashboard <span aria-hidden="true">→</span></a>
            </div>
            <div class="feature-grid">
                <a class="feature-card" href="#/reports"><span class="feature-icon icon-water">≈</span><h3>Report dashboard</h3><p>Review community-submitted incidents and their latest verification status.</p><span class="feature-link">Browse reports →</span></a>
                <a class="feature-card" href="#/routes"><span class="feature-icon icon-route">↗</span><h3>Safe route planner</h3><p>Compare mapped roads with recent risks and blocked-road reports.</p><span class="feature-link">Plan your journey →</span></a>
                <a class="feature-card" href="#/community"><span class="feature-icon icon-community">♡</span><h3>Community updates</h3><p>Read admin announcements and exchange updates in one shared group.</p><span class="feature-link">Join the conversation →</span></a>
            </div>
            <div class="home-cta"><div><span class="eyebrow">Help your neighbours stay informed</span><h2>Seen a blocked road or local hazard?</h2><p>Submit a report with its location so others can check the latest conditions.</p></div><a class="button button-green" href="${currentUser ? '#/report' : '#/login'}">Submit a report <span aria-hidden="true">→</span></a></div>
        </section>`;
}

function renderAuthPage(mode) {
    const isLogin = mode === 'login';
    app.innerHTML = `
        <section class="auth-layout">
            <aside class="auth-aside">
                <span class="eyebrow"><span class="live-dot"></span> A little local knowledge goes a long way</span>
                <h1>${isLogin ? 'Welcome back,' : 'Better journeys'}<br><span>${isLogin ? 'neighbour.' : 'start together.'}</span></h1>
                <p>${isLogin ? 'Sign in to share road conditions and keep up with your community.' : 'Create your free account and help make monsoon travel safer for everyone.'}</p>
                <div class="auth-aside-note"><span aria-hidden="true">✦</span> Made for the people and places of Bangladesh.</div>
            </aside>
            <section class="auth-card">
                <a class="back-link" href="#/home">← Back to home</a>
                <span class="eyebrow eyebrow-green">${isLogin ? 'Your account' : 'Join JolBondhu'}</span>
                <h2>${isLogin ? 'Log in' : 'Create an account'}</h2>
                <p class="auth-intro">${isLogin ? 'Enter your email or phone number to continue.' : 'It takes just a moment to get started.'}</p>
                <form id="${isLogin ? 'loginForm' : 'registerForm'}">
                    ${isLogin ? '' : '<div class="form-group"><label for="regName">Full name</label><input id="regName" name="name" autocomplete="name" placeholder="Your name" required></div>'}
                    <div class="form-group"><label for="${isLogin ? 'loginIdentifier' : 'regIdentifier'}">Email or phone number</label><input id="${isLogin ? 'loginIdentifier' : 'regIdentifier'}" name="identifier" autocomplete="username" placeholder="e.g. 017xxxxxxxx or you@example.com" required></div>
                    <div class="form-group"><label for="${isLogin ? 'loginPassword' : 'regPassword'}">6-digit password</label><input id="${isLogin ? 'loginPassword' : 'regPassword'}" name="password" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" minlength="6" autocomplete="${isLogin ? 'current-password' : 'new-password'}" placeholder="Enter your 6-digit PIN" required></div>
                    <p id="authMessage" class="form-message" role="status" hidden></p>
                    <button class="button button-green button-wide" type="submit">${isLogin ? 'Log in to your account' : 'Create my account'} <span aria-hidden="true">→</span></button>
                </form>
                <p class="auth-switch">${isLogin ? 'New to JolBondhu?' : 'Already have an account?'} <a href="#/${isLogin ? 'register' : 'login'}">${isLogin ? 'Create an account' : 'Log in'}</a></p>
            </section>
        </section>`;
    document.getElementById(isLogin ? 'loginForm' : 'registerForm').addEventListener('submit', isLogin ? handleLogin : handleRegister);
}

function renderRoutePage() {
    routeStart = null;
    routeDestination = null;
    routeMapSelection = 'start';
   app.innerHTML = `
       <section class="route-page">
           <div class="page-heading route-heading">
               <div><span class="eyebrow eyebrow-green">Community-aware journey planning</span><h1>Find a safer route</h1><p>Choose locations on the map or enter area names, then compare routes using live reports.</p></div>
           </div>
           <div class="route-layout">
               <aside class="route-panel">
                   <div class="route-panel-heading"><span class="feature-icon icon-route">↗</span><div><h2>Your journey</h2><p>Start and destination</p></div></div>
                   <form id="routeForm">
                       <div class="location-field">
                           <span class="location-marker start-marker">A</span>
                           <div class="form-group"><label for="routeStart">Starting location</label><input id="routeStart" name="start" list="dhakaPlaces" placeholder="Select on map or enter an area" required></div>
                       </div>
                       <button id="swapLocations" class="swap-locations" type="button" title="Swap locations" aria-label="Swap starting location and destination">⇅</button>
                       <div class="location-field">
                           <span class="location-marker destination-marker">B</span>
                           <div class="form-group"><label for="routeDestination">Destination</label><input id="routeDestination" name="destination" list="dhakaPlaces" placeholder="Select on map or enter an area" required></div>
                       </div>
                       <datalist id="dhakaPlaces">
                           <option value="Mirpur 10">23.8067, 90.3686</option>
                           <option value="Dhanmondi">23.7461, 90.3742</option>
                           <option value="Motijheel">23.7337, 90.4175</option>
                           <option value="Uttara">23.8759, 90.3795</option>
                           <option value="Banani">23.7937, 90.4066</option>
                           <option value="Kakrail">23.7371, 90.4074</option>
                           <option value="Science Lab">23.7390, 90.3830</option>
                           <option value="Airport">23.8517, 90.4125</option>
                       </datalist>
                       <div class="selection-actions">
                           <button id="selectStart" class="selection-button active" type="button">Choose start on map</button>
                           <button id="selectDestination" class="selection-button" type="button">Choose destination</button>
                       </div>
                       <p id="routeMessage" class="form-message" role="status" hidden></p>
                       <button class="button button-green button-wide" type="submit">Find safest route <span aria-hidden="true">→</span></button>
                   </form>
                   <div id="routeResult" class="route-result" hidden></div>
               </aside>
               <section class="route-map-panel">
                   <div class="map-toolbar"><div><h2>Safe route map</h2><p>Tap the map to set A and then B. Dashed connectors are approximate.</p></div><span class="map-location">Dhaka, Bangladesh</span></div>
                   <div id="routeMap"></div>
                   <div class="map-legend route-legend"><span><i class="legend-dot green"></i>Mapped safe road</span><span><i class="legend-dot red"></i>Blocked road</span><span><i class="legend-dot amber"></i>Reported risk</span><span><i class="legend-dot blue"></i>Route access segment</span></div>
               </section>
           </div>
       </section>`;

   document.getElementById('routeForm').addEventListener('submit', findSafeRoute);
   document.getElementById('swapLocations').addEventListener('click', swapRouteLocations);
   document.getElementById('selectStart').addEventListener('click', () => setRouteSelection('start'));
   document.getElementById('selectDestination').addEventListener('click', () => setRouteSelection('destination'));
   initRouteMap();
}

function setRouteSelection(type) {
    routeMapSelection = type;
    document.getElementById('selectStart').classList.toggle('active', type === 'start');
    document.getElementById('selectDestination').classList.toggle('active', type === 'destination');
}

function initRouteMap() {
    map = L.map('routeMap', { zoomAnimation: false, markerZoomAnimation: false }).setView(DEFAULT_CENTER, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    markersLayer = L.layerGroup().addTo(map);
    safeRoutesLayer = L.layerGroup().addTo(map);
    routePinsLayer = L.layerGroup().addTo(map);

    map.on('click', (event) => {
        const inputId = routeMapSelection === 'destination' ? 'routeDestination' : 'routeStart';
        document.getElementById(inputId).value = `${event.latlng.lat.toFixed(6)}, ${event.latlng.lng.toFixed(6)}`;
        if (routeMapSelection === 'start') routeStart = [event.latlng.lat, event.latlng.lng];
        else routeDestination = [event.latlng.lat, event.latlng.lng];
        updateRoutePins();
        if (routeMapSelection === 'start') setRouteSelection('destination');
    });
    loadRouteMapData();
}

function updateRoutePins() {
    if (!routePinsLayer) return;
    routePinsLayer.clearLayers();
    if (routeStart) L.marker(routeStart).bindPopup('Starting location').addTo(routePinsLayer);
    if (routeDestination) L.marker(routeDestination).bindPopup('Destination').addTo(routePinsLayer);
}

async function loadRouteMapData() {
    try {
        const reportsResponse = await fetch('/api/reports');
        const reports = await reportsResponse.json();
        if (!reportsResponse.ok) throw new Error(reports.message || 'Could not load road reports.');
        if (!markersLayer) return;
        markersLayer.clearLayers();
        reports.forEach((report) => {
            if (report.status === 'Resolved' || report.status === 'Rejected') return;
            const color = report.passability === 'Blocked' ? '#c53932' :
                report.severity === 'Critical' || report.severity === 'High' || report.passability === 'Difficult' ? '#df8b22' : '#5d7890';
            L.circleMarker([report.latitude, report.longitude], { color, fillColor: color, fillOpacity: 0.85, radius: report.passability === 'Blocked' ? 10 : 8 })
                .bindPopup(`<b>${escapeHtml(report.road_name)}</b><br>${escapeHtml(report.incident_type || 'Waterlogging')} · ${escapeHtml(report.area)}<br><b>Condition:</b> ${escapeHtml(report.passability)}<br><b>Risk:</b> ${escapeHtml(report.severity)} · ${escapeHtml(report.status)}`)
                .addTo(markersLayer);
        });
    } catch (error) {
        console.error('Failed to load route map data:', error);
    }
}

const PLACE_COORDINATES = {
    'mirpur 10': [23.8067, 90.3686], dhanmondi: [23.7461, 90.3742],
    motijheel: [23.7337, 90.4175], uttara: [23.8759, 90.3795],
    banani: [23.7937, 90.4066], kakrail: [23.7371, 90.4074],
    'science lab': [23.7390, 90.3830], airport: [23.8517, 90.4125]
};

function parseRouteLocation(value) {
    const coordinates = value.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (coordinates) return [Number(coordinates[1]), Number(coordinates[2])];
    return PLACE_COORDINATES[value.trim().toLowerCase()] || null;
}

function swapRouteLocations() {
    const startInput = document.getElementById('routeStart');
    const destinationInput = document.getElementById('routeDestination');
    const startText = startInput.value;
    startInput.value = destinationInput.value;
    destinationInput.value = startText;
    const previousStart = routeStart;
    routeStart = routeDestination;
    routeDestination = previousStart;
    updateRoutePins();
}

async function findSafeRoute(event) {
    event.preventDefault();
    const message = document.getElementById('routeMessage');
    const result = document.getElementById('routeResult');
    const startValue = document.getElementById('routeStart').value.trim();
    const destinationValue = document.getElementById('routeDestination').value.trim();
    const start = parseRouteLocation(startValue);
    const destination = parseRouteLocation(destinationValue);
    if (!start || !destination) {
        showMessage(message, 'Use a listed area or select both locations on the map.', 'error');
        return;
    }
    try {
        const response = await fetch('/api/route', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ start_lat: start[0], start_lng: start[1], end_lat: destination[0], end_lng: destination[1] })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Could not find a route.');
        routeStart = start;
        routeDestination = destination;
        updateRoutePins();
        if (!data.recommended) {
            result.hidden = false;
            result.innerHTML = `<span class="route-status caution">No clear mapped route</span><h3>Check road conditions before travelling</h3><p>${data.blocked_roads.length ? `Blocked roads reported: ${data.blocked_roads.map(escapeHtml).join(', ')}.` : 'No route segments are available in the mapped safe-road data.'}</p><small>${escapeHtml(data.safety_note)}</small>`;
            showMessage(message, 'All mapped alternatives may include blocked roads, or no safe-road segment is available.', 'error');
            return;
        }
        const selected = data.recommended;
        const startToRoad = [start, [selected.start_lat, selected.start_lng]];
        const roadToDestination = [[selected.end_lat, selected.end_lng], destination];
        const nearbyRisks = selected.nearby_reports || [];
        const routeRisk = nearbyRisks.some((report) =>
            report.passability === 'Blocked' || ['High', 'Critical'].includes(report.severity) ||
            report.passability === 'Difficult' || report.incident_type === 'Accident');
        if (safeRoutesLayer) {
            safeRoutesLayer.clearLayers();
            (data.alternatives || []).forEach((alternative) => {
                const hasRisk = (alternative.nearby_reports || []).some((report) =>
                    report.passability === 'Blocked' || ['High', 'Critical'].includes(report.severity) ||
                    report.passability === 'Difficult' || report.incident_type === 'Accident');
                const color = alternative.blocked ? '#c53932' : hasRisk ? '#df8b22' : '#19845b';
                L.polyline([[alternative.start_lat, alternative.start_lng], [alternative.end_lat, alternative.end_lng]], {
                    color, weight: alternative.id === selected.id ? 8 : 5, opacity: alternative.id === selected.id ? 0.96 : 0.75
                }).bindPopup(`<b>${escapeHtml(alternative.road_name)}</b><br>${alternative.blocked ? 'Avoid: blocked report nearby' : hasRisk ? 'Caution: risk reported nearby' : 'No high-risk reports nearby'}`)
                    .addTo(safeRoutesLayer);
            });
            L.polyline(startToRoad, { color: '#527da2', weight: 4, dashArray: '7 8' }).addTo(safeRoutesLayer);
            L.polyline(roadToDestination, { color: '#527da2', weight: 4, dashArray: '7 8' }).addTo(safeRoutesLayer);
            const routeBounds = [start, destination, ...(data.alternatives || []).flatMap((alternative) => [
                [alternative.start_lat, alternative.start_lng], [alternative.end_lat, alternative.end_lng]
            ])];
            map.fitBounds(L.latLngBounds(routeBounds).pad(0.15));
        }
        result.hidden = false;
        const riskDetails = nearbyRisks.length
            ? `<div class="route-risk-list"><strong>Reports within 1.5 km of this mapped road:</strong>${nearbyRisks.map((report) => {
                const blocked = report.passability === 'Blocked';
                const risk = ['High', 'Critical'].includes(report.severity) || report.passability === 'Difficult' || report.incident_type === 'Accident';
                const label = blocked ? 'BLOCKED ROAD' : risk ? `${report.severity.toUpperCase()} RISK` : 'COMMUNITY UPDATE';
                return `<div class="route-risk-item ${blocked ? 'risk-blocked' : 'risk-reported'}"><b>${label}</b><span>${escapeHtml(report.road_name)} · ${escapeHtml(report.area)}<small>${escapeHtml(report.incident_type)} · ${escapeHtml(report.passability)} · ${escapeHtml(report.distance_km)} km from road</small></span></div>`;
            }).join('')}</div>`
            : '<p class="route-clear-note">No active community safety reports were found within 1.5 km of this mapped road segment.</p>';
        const blockedReports = data.blocked_roads?.length
            ? `<div class="route-avoid-note"><strong>Community reports marked blocked (check map):</strong><span>${data.blocked_roads.map(escapeHtml).join(', ')}</span></div>`
            : '<div class="route-clear-note">No active reports are currently marked as blocked.</div>';
        result.innerHTML = `<span class="route-status ${routeRisk ? 'caution' : ''}">${routeRisk ? 'Caution · risk reported nearby' : 'No high-risk reports nearby'}</span><h3>${escapeHtml(selected.road_name)}</h3><p>${escapeHtml(selected.area)} · about ${selected.estimated_total_km.toFixed(1)} km total: ${selected.estimated_km.toFixed(1)} km mapped road and ${selected.access_km.toFixed(1)} km approximate access connectors.</p>${riskDetails}${blockedReports}<small>${data.direct_km.toFixed(1)} km direct distance. ${escapeHtml(data.safety_note)}</small>`;
        showMessage(message, 'Route comparison updated from mapped roads and submitted community reports.', 'success');
    } catch (error) {
        showMessage(message, error.message, 'error');
    }
}

function renderCommunityPage() {
    if (!currentUser) {
        app.innerHTML = `<section class="community-page"><div class="community-login"><span class="eyebrow eyebrow-green">Community Updates</span><h1>Stay informed together</h1><p>Log in to read official announcements and join the shared community group chat.</p><a class="button button-green" href="#/login">Log in to view updates</a></div></section>`;
        return;
    }
    app.innerHTML = `
        <section class="community-page">
            <div class="page-heading community-heading"><div><span class="eyebrow eyebrow-green">Community messaging</span><h1>Community Updates</h1><p>Official announcements and one shared space for local safety updates.</p></div></div>
            <div class="community-tabs" role="tablist" aria-label="Community update sections">
                <button id="announcementTab" class="community-tab active" type="button" role="tab" aria-selected="true">Admin announcements</button>
                <button id="groupTab" class="community-tab" type="button" role="tab" aria-selected="false">Community group chat</button>
            </div>
            <section class="community-channel">
                <div id="communityHeader" class="chat-header"><div><h2>Admin announcements</h2><p>Updates from the JolBondhu administrators</p></div></div>
                <div id="communityMessages" class="chat-messages"><div class="chat-empty-state"><span>!</span><p>Loading updates…</p></div></div>
                <form id="communityForm" class="chat-compose" hidden>
                    <label class="photo-button" for="communityPhoto" title="Share a photo">＋<input id="communityPhoto" type="file" accept="image/*"></label>
                    <input id="communityText" name="message" autocomplete="off" placeholder="Share a road or safety update…">
                    <button class="button button-green" type="submit">Send</button>
                </form>
                <p id="communityMessage" class="form-message" role="status" hidden></p>
            </section>
        </section>`;
    document.getElementById('announcementTab').addEventListener('click', () => selectCommunityChannel('announcements'));
    document.getElementById('groupTab').addEventListener('click', () => selectCommunityChannel('community'));
    document.getElementById('communityForm').addEventListener('submit', sendCommunityMessage);
    selectCommunityChannel('announcements');
}

let activeCommunityChannel = 'announcements';
let communityPollTimer = null;

function selectCommunityChannel(channel) {
    activeCommunityChannel = channel;
    const announcements = channel === 'announcements';
    document.getElementById('announcementTab').classList.toggle('active', announcements);
    document.getElementById('announcementTab').setAttribute('aria-selected', String(announcements));
    document.getElementById('groupTab').classList.toggle('active', !announcements);
    document.getElementById('groupTab').setAttribute('aria-selected', String(!announcements));
    document.getElementById('communityHeader').innerHTML = announcements
        ? '<div><h2>Admin announcements</h2><p>Official updates for everyone in the community</p></div>'
        : '<div><h2>Community group chat</h2><p>One shared group for local safety reports and photos</p></div>';
    document.getElementById('communityText').placeholder = announcements ? 'Write an official announcement…' : 'Share a road or safety update…';
    document.getElementById('communityForm').hidden = announcements && currentUser.role !== 'admin';
    document.getElementById('communityMessage').hidden = true;
    loadCommunityMessages();
    clearInterval(communityPollTimer);
    communityPollTimer = setInterval(loadCommunityMessages, 5000);
}

async function loadCommunityMessages() {
    const channel = activeCommunityChannel;
    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`/api/community/messages?channel=${channel}`, { headers: { Authorization: `Bearer ${token}` } });
        const messages = await response.json();
        if (!response.ok) throw new Error(messages.message || 'Could not load community updates.');
        if (channel !== activeCommunityChannel) return;
        const container = document.getElementById('communityMessages');
        if (!messages.length) {
            container.innerHTML = channel === 'announcements'
                ? '<div class="chat-empty-state"><span>!</span><p>No announcements have been posted yet.</p></div>'
                : '<div class="chat-empty-state"><span>♡</span><p>Be the first to share a helpful community update.</p></div>';
            return;
        }
        container.innerHTML = messages.map((message) => `
            <div class="community-post">
                <div class="community-post-heading"><strong>${escapeHtml(message.sender_name)}</strong>${message.sender_role === 'admin' ? '<span class="admin-label">Admin</span>' : ''}<time>${escapeHtml(formatChatTime(message.created_at))}</time></div>
                ${message.message ? `<p>${escapeHtml(message.message)}</p>` : ''}
                ${message.photo_url ? `<img src="${escapeHtml(message.photo_url)}" alt="Community safety update photo">` : ''}
            </div>`).join('');
        container.scrollTop = container.scrollHeight;
    } catch (error) {
        showMessage(document.getElementById('communityMessage'), error.message, 'error');
    }
}

function formatChatTime(value) {
    if (!value) return '';
    return new Date(value.replace(' ', 'T')).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

async function sendCommunityMessage(event) {
    event.preventDefault();
    const text = document.getElementById('communityText').value.trim();
    const photo = document.getElementById('communityPhoto').files[0];
    if (!text && !photo) return;
    const formData = new FormData();
    formData.set('channel', activeCommunityChannel);
    formData.set('message', text);
    if (photo) formData.set('photo', photo);
    try {
        const token = localStorage.getItem('token');
        const response = await fetch('/api/community/messages', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Could not post update.');
        document.getElementById('communityForm').reset();
        await loadCommunityMessages();
    } catch (error) {
        showMessage(document.getElementById('communityMessage'), error.message, 'error');
    }
}

function renderUserPage() {
    app.innerHTML = `
        <section class="dashboard-page">
            <div class="page-heading">
                <div><span class="eyebrow eyebrow-green">Community road watch · Dhaka</span><h1>Incident report dashboard</h1><p>View reported incidents and their latest review status.</p></div>
                <a class="button button-green" href="#/report">Submit a report <span aria-hidden="true">→</span></a>
            </div>
            <section class="admin-panel reports-dashboard">
                <div class="map-toolbar"><div><h2>Latest community reports</h2><p>Conditions are community-submitted and may change.</p></div><button id="refreshReportDashboard" class="button button-outline" type="button">↻ Refresh</button></div>
                <div class="reports-summary" id="reportsSummary"></div>
                <div class="report-list" id="reportDashboardList"><p class="table-empty">Loading reports…</p></div>
            </section>
            <section class="map-panel reports-map-panel">
                <div class="map-toolbar"><div><h2>Incident map</h2><p>Select a marker to review location details.</p></div><span class="map-location">Dhaka, Bangladesh</span></div>
                <div id="map" aria-label="Map showing reported incidents"></div>
                <div class="map-legend"><span><i class="legend-dot red"></i>Blocked / critical</span><span><i class="legend-dot amber"></i>Risk reported</span></div>
                <div class="map-footnote">Reports are not official emergency guidance. Use your judgement and local authorities’ advice.</div>
            </section>
        </section>`;
    initMap();
    document.getElementById('refreshReportDashboard').addEventListener('click', refreshReportDashboard);
    loadReportDashboard();
    clearInterval(reportDashboardPollTimer);
    reportDashboardPollTimer = setInterval(refreshReportDashboard, 5000);
}

function refreshReportDashboard() {
    loadReportDashboard();
    loadMapData();
}

async function loadReportDashboard() {
    const list = document.getElementById('reportDashboardList');
    if (!list) return;
    list.innerHTML = '<p class="table-empty">Loading reports…</p>';
    try {
        const response = await fetch('/api/reports');
        const reports = await response.json();
        if (!response.ok) throw new Error(reports.message || 'Could not load reports.');
        const summary = document.getElementById('reportsSummary');
        const approvedWaterlogging = reports.filter((report) =>
            isApprovedReport(report) && normalizeIncidentType(report) === 'waterlogging');
        const approvedBlockedRoads = reports.filter((report) =>
            isApprovedReport(report) && normalizeIncidentType(report) === 'blocked road');
        const pendingReports = reports.filter((report) => report.status === 'Pending');
        const classifiedReports = new Set([...approvedWaterlogging, ...approvedBlockedRoads, ...pendingReports]);
        const otherReports = reports.filter((report) => !classifiedReports.has(report));
        summary.innerHTML = `
            <div class="summary-card"><strong>${reports.length}</strong><span>Total Reports</span></div>
            <div class="summary-card"><strong>${pendingReports.length}</strong><span>Pending Review</span></div>
            <div class="summary-card"><strong>${approvedBlockedRoads.length}</strong><span>Blocked Roads</span><small>Approved blocked-road reports</small></div>`;
        if (!reports.length) {
            list.innerHTML = '<p class="table-empty">No community reports yet. Submit the first update.</p>';
            return;
        }
        list.innerHTML = [
            renderReportGroup('Approved waterlogging reports', approvedWaterlogging),
            renderReportGroup('Approved blocked-road reports', approvedBlockedRoads),
            renderReportGroup('Pending review', pendingReports),
            renderReportGroup('Other report activity', otherReports)
        ].join('');
    } catch (error) {
        list.innerHTML = `<p class="table-empty">${escapeHtml(error.message)}</p>`;
    }
}

function normalizeIncidentType(report) {
    return String(report.incident_type || 'Waterlogging').trim().toLowerCase();
}

function isApprovedReport(report) {
    return report.status === 'Approved' || report.status === 'Verified';
}

function displayReportStatus(status) {
    return status === 'Verified' ? 'Approved' : status;
}

function renderReportGroup(title, reports) {
    return `<section class="report-group"><h2>${title}<span>${reports.length}</span></h2>${reports.length
        ? reports.map((report) => `
            <article class="report-card">
                <div class="report-card-indicator ${report.passability === 'Blocked' ? 'indicator-blocked' : report.severity === 'High' || report.severity === 'Critical' ? 'indicator-risk' : 'indicator-info'}"></div>
                <div class="report-card-content">
                    <div class="report-card-topline"><span class="incident-type">${escapeHtml(report.incident_type || 'Waterlogging')}</span><span class="status-pill status-${escapeHtml(displayReportStatus(report.status).toLowerCase())}">${escapeHtml(displayReportStatus(report.status))}</span></div>
                    <h3>${escapeHtml(report.road_name)}</h3>
                    <p>${escapeHtml(report.area)} · ${escapeHtml(report.passability)} · ${escapeHtml(report.severity)} severity</p>
                    ${report.description ? `<p class="report-description">${escapeHtml(report.description)}</p>` : ''}
                    <small>Reported by ${escapeHtml(report.reported_by || 'Community member')} · ${escapeHtml(formatReportDate(report.created_at))}</small>
                </div>
                ${report.photo_url ? `<a class="report-photo-link" href="${escapeHtml(report.photo_url)}" target="_blank" rel="noopener"><img src="${escapeHtml(report.photo_url)}" alt="Photo for ${escapeHtml(report.road_name)}"></a>` : ''}
            </article>`).join('')
        : '<p class="report-group-empty">No reports in this section.</p>'}</section>`;
}

function formatReportDate(value) {
    if (!value) return 'Time not provided';
    const date = new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z'));
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function renderReportSubmissionPage() {
    if (!currentUser) {
        app.innerHTML = `<section class="community-page"><div class="community-login"><span class="eyebrow eyebrow-green">Submit a safety report</span><h1>Help keep local updates useful</h1><p>Log in to report waterlogging or a blocked road.</p><a class="button button-green" href="#/login">Log in to submit a report</a></div></section>`;
        return;
    }
    app.innerHTML = `
        <section class="dashboard-page report-submit-page">
            <div class="page-heading"><div><span class="eyebrow eyebrow-green">Community incident reporting</span><h1>Submit a report</h1><p>Pin the location and share clear, current information with other travellers.</p></div></div>
            <div class="report-submit-layout">
                <form id="waterlogForm" class="report-panel">
                    <div class="panel-heading"><span class="panel-icon">＋</span><div><h2>Incident details</h2><p>Reports are visible on the dashboard and route map.</p></div></div>
                    <div class="form-group"><label for="incidentType">Report type <span>*</span></label><select id="incidentType" name="incident_type" required><option value="Waterlogging">Waterlogging</option><option value="Blocked Road">Blocked Road</option></select></div>
                    <div class="form-group"><label for="roadName">Road or landmark <span>*</span></label><input id="roadName" name="road_name" placeholder="e.g. Mirpur 10 Circle" required></div>
                    <div class="form-group"><label for="area">Area <span>*</span></label><input id="area" name="area" placeholder="e.g. Mirpur, Dhaka" required></div>
                    <div class="form-row">
                        <div class="form-group"><label for="latitude">Latitude <span>*</span></label><input id="latitude" name="latitude" placeholder="Choose on map" readonly required></div>
                        <div class="form-group"><label for="longitude">Longitude <span>*</span></label><input id="longitude" name="longitude" placeholder="Choose on map" readonly required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label for="severity">Severity <span>*</span></label><select id="severity" name="severity" required><option>Low</option><option>Moderate</option><option>High</option><option>Critical</option></select></div>
                        <div class="form-group"><label for="passability">Road condition <span>*</span></label><select id="passability" name="passability" required><option>Passable</option><option>Difficult</option><option>Blocked</option></select></div>
                    </div>
                    <div class="form-group"><label for="description">Details</label><textarea id="description" name="description" rows="3" placeholder="Describe what you observed and when. Avoid sharing personal information."></textarea></div>
                    <div class="form-group"><label for="photo">Photo <span>*</span></label><input id="photo" name="photo" type="file" accept="image/*" required></div>
                    <p id="reportMessage" class="form-message" role="status" hidden></p>
                    <button class="button button-green button-wide" type="submit">Submit report <span aria-hidden="true">→</span></button>
                </form>
                <section class="map-panel report-location-panel">
                    <div class="map-toolbar"><div><h2>Pin the incident location</h2><p>Click on the map to set the report coordinates.</p></div></div>
                    <div id="map" aria-label="Select report location on map"></div>
                    <div class="map-footnote">Please submit only recent, factual observations.</div>
                </section>
            </div>
        </section>`;
    document.getElementById('waterlogForm').addEventListener('submit', submitReport);
    initMap();
}

function renderAdminPage() {
    app.innerHTML = `
        <section class="dashboard-page">
            <div class="page-heading">
                <div><span class="eyebrow eyebrow-green">JolBondhu · Operations</span><h1>Admin dashboard</h1><p>Approve or reject submitted reports and update their status.</p></div>
                <span class="admin-badge">Administrator</span>
            </div>
            <section class="admin-panel">
                <div class="map-toolbar"><div><h2>Community reports</h2><p>Review photos and incident details before approving or rejecting.</p></div><button id="refreshReports" class="button button-outline" type="button">↻ Refresh</button></div>
                <p id="adminMessage" class="form-message" role="status" hidden></p>
                <div class="table-responsive"><table id="adminReportTable">
                    <thead><tr><th>Photo</th><th>Incident</th><th>Road &amp; area</th><th>Condition</th><th>Severity</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody><tr><td colspan="7" class="table-empty">Loading reports…</td></tr></tbody>
                </table></div>
            </section>
        </section>`;
    document.getElementById('refreshReports').addEventListener('click', loadAdminTable);
    loadAdminTable();
}

function initMap() {
    map = L.map('map', { zoomAnimation: false, markerZoomAnimation: false }).setView(DEFAULT_CENTER, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    markersLayer = L.layerGroup().addTo(map);
    safeRoutesLayer = L.layerGroup().addTo(map);
    reportPinLayer = L.layerGroup().addTo(map);
    map.on('click', (event) => {
        const latitude = document.getElementById('latitude');
        const longitude = document.getElementById('longitude');
        if (!latitude || !longitude) return;
        latitude.value = event.latlng.lat.toFixed(6);
        longitude.value = event.latlng.lng.toFixed(6);
        reportPinLayer.clearLayers();
        L.marker(event.latlng).addTo(reportPinLayer).bindPopup('Selected report location').openPopup();
    });
    loadMapData();
}

function destroyMap() {
    if (communityPollTimer) {
        clearInterval(communityPollTimer);
        communityPollTimer = null;
    }
    if (map) {
        map.stop();
        map.remove();
        map = null;
        markersLayer = null;
        safeRoutesLayer = null;
        routePinsLayer = null;
        reportPinLayer = null;
    }
    if (reportDashboardPollTimer) {
        clearInterval(reportDashboardPollTimer);
        reportDashboardPollTimer = null;
    }
}

async function loadMapData() {
    try {
        const response = await fetch('/api/reports');
        if (!response.ok) throw new Error('Could not load road reports.');
        const reports = await response.json();
        if (!markersLayer) return;
        markersLayer.clearLayers();
        reports.forEach((report) => {
            const color = report.status === 'Resolved' || report.status === 'Rejected' ? '#819087' :
                report.passability === 'Blocked' ? '#c53932' :
                report.severity === 'Critical' || report.severity === 'High' || report.passability === 'Difficult' ? '#e18a28' : '#668399';
            const marker = L.circleMarker([report.latitude, report.longitude], {
                color, fillColor: color, fillOpacity: 0.85, radius: report.passability === 'Blocked' ? 10 : 8
            });
            const photo = report.photo_url
                ? `<br><img src="${escapeHtml(report.photo_url)}" alt="Road condition" class="popup-photo">`
                : '';
            marker.bindPopup(`<div class="map-popup"><strong>${escapeHtml(report.road_name)}</strong> · ${escapeHtml(report.area)}<br><b>Incident:</b> ${escapeHtml(report.incident_type || 'Waterlogging')}<br><b>Depth:</b> ${escapeHtml(report.depth)}<br><b>Severity:</b> ${escapeHtml(report.severity)}<br><b>Road:</b> ${escapeHtml(report.passability)}<br><b>Status:</b> ${escapeHtml(report.status)}<br><small>Reported by ${escapeHtml(report.reported_by || 'Community member')}</small>${photo}</div>`);
            markersLayer.addLayer(marker);
        });
    } catch (error) {
        console.error('Failed to load reports:', error);
    }
}

async function submitReport(event) {
    event.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.hash = '/login';
        return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    if (form.elements.photo.files[0]) formData.set('photo', form.elements.photo.files[0]);
    const message = document.getElementById('reportMessage');
    try {
        const response = await fetch('/api/reports', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: formData
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Failed to submit report.');
        message.textContent = result.message;
        message.className = 'form-message success';
        message.hidden = false;
        form.reset();
        loadMapData();
    } catch (error) {
        message.textContent = error.message || 'Failed to submit report.';
        message.className = 'form-message error';
        message.hidden = false;
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.getElementById('authMessage');
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identifier: form.elements.identifier.value,
                password: form.elements.password.value
            })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Unable to log in.');
        localStorage.setItem('token', result.token);
        localStorage.setItem('user', JSON.stringify(result.user));
        currentUser = result.user;
        updateHeader();
        window.location.hash = currentUser.role === 'admin' ? '/admin' : '/user';
    } catch (error) {
        showMessage(message, error.message, 'error');
    }
}

async function handleRegister(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const message = document.getElementById('authMessage');
    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: form.elements.name.value,
                identifier: form.elements.identifier.value,
                password: form.elements.password.value
            })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Unable to create account.');
        showMessage(message, `${result.message} You can log in now.`, 'success');
        form.reset();
    } catch (error) {
        showMessage(message, error.message, 'error');
    }
}

function showMessage(element, text, type) {
    element.textContent = text;
    element.className = `form-message ${type}`;
    element.hidden = false;
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    currentUser = null;
    updateHeader();
    window.location.hash = '/home';
}

async function loadAdminTable() {
    const body = document.querySelector('#adminReportTable tbody');
    if (!body) return;
    const message = document.getElementById('adminMessage');
    body.innerHTML = '<tr><td colspan="7" class="table-empty">Loading reports…</td></tr>';
    try {
        const response = await fetch('/api/reports');
        if (!response.ok) throw new Error('Failed to fetch reports.');
        const reports = await response.json();
        body.innerHTML = '';
        if (!reports.length) {
            body.innerHTML = '<tr><td colspan="7" class="table-empty">No community reports yet.</td></tr>';
            return;
        }
        reports.forEach((report) => {
            const row = document.createElement('tr');
            const photo = report.photo_url
                ? `<img src="${escapeHtml(report.photo_url)}" alt="Road report photo" class="thumb">`
                : '<span class="no-photo">No photo</span>';
            row.innerHTML = `
                <td>${photo}</td>
                <td>${escapeHtml(report.incident_type || 'Waterlogging')}</td>
                <td><strong>${escapeHtml(report.road_name)}</strong><br><small>${escapeHtml(report.area)}</small></td>
                <td>${escapeHtml(report.passability)}</td>
                <td><span class="severity severity-${escapeHtml(report.severity.toLowerCase())}">${escapeHtml(report.severity)}</span></td>
                <td><span class="status-pill status-${escapeHtml(displayReportStatus(report.status).toLowerCase())}">${escapeHtml(displayReportStatus(report.status))}</span></td>
                <td class="action-cell"><button class="button button-outline button-small" data-status="Pending" data-id="${Number(report.id)}" type="button">Pending</button><button class="button button-outline button-small" data-status="Approved" data-id="${Number(report.id)}" type="button">Approve</button><button class="button button-resolve button-small" data-status="Rejected" data-id="${Number(report.id)}" type="button">Reject</button><button class="button button-resolve button-small" data-status="Resolved" data-id="${Number(report.id)}" type="button">Resolve</button></td>`;
            body.appendChild(row);
        });
        body.querySelectorAll('button[data-status]').forEach((button) => {
            button.addEventListener('click', () => changeStatus(button.dataset.id, button.dataset.status));
        });
    } catch (error) {
        body.innerHTML = '<tr><td colspan="7" class="table-empty">Could not load reports.</td></tr>';
        showMessage(message, error.message, 'error');
    }
}

async function changeStatus(id, status) {
    const token = localStorage.getItem('token');
    const message = document.getElementById('adminMessage');
    try {
        const response = await fetch(`/api/reports/${id}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ status })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || 'Failed to update report.');
        showMessage(message, result.message, 'success');
        await loadAdminTable();
    } catch (error) {
        showMessage(message, error.message, 'error');
    }
}
