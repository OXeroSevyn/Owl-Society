/* ═══════════════════════════════════════════════════════════
   OWL SOCIETY — MAIN APPLICATION CONTROLLER
   Orchestrates map init, data fetching, UI updates
   ═══════════════════════════════════════════════════════════ */

class OwlApp {
  constructor() {
    this.map = null;
    this.layerManager = null;
    this.apiService = new ApiService();

    this.state = {
      isLoading: true,
      isDarkMode: true,
      sidebarOpen: true,
      hoursBack: 24,
      heatmapEnabled: false,
      layerStates: {
        earthquakes: true,
        wildfires: true,
        flights: true,
        storms: true,
        ships: true,
      },
      lastUpdate: null,
      refreshInterval: 60,
      refreshCountdown: 60,
      allData: {},
    };

    this.intervals = [];
    this.init();
  }

  // ══════════════════════════════════════════════════════════
  // INITIALIZATION
  // ══════════════════════════════════════════════════════════
  async init() {
    this._initClock();
    this._initMap();
    this._initUI();
    this._initTooltipStyles();

    // Fetch data after map is ready
    await this._fetchAllData();
    this._hideLoading();

    // Start auto-refresh
    this._startAutoRefresh();
    this._startRefreshCountdown();
  }

  // ── Clock ────────────────────────────────────────────────
  _initClock() {
    const updateClock = () => {
      const now = new Date();
      const utcTime = now.toUTCString().match(/(\d{2}:\d{2}:\d{2})/)?.[0] || '--:--:--';
      const utcDate = `${now.getUTCFullYear()}/${String(now.getUTCMonth()+1).padStart(2,'0')}/${String(now.getUTCDate()).padStart(2,'0')}`;

      const clockEl = document.getElementById('utcClock');
      const dateEl = document.getElementById('utcDate');
      if (clockEl) clockEl.textContent = utcTime;
      if (dateEl) dateEl.textContent = utcDate;
    };
    updateClock();
    this.intervals.push(setInterval(updateClock, 1000));
  }

  // ── Map ──────────────────────────────────────────────────
  _initMap() {
    this.map = L.map('map', {
      center: [20, 0],
      zoom: 2,
      zoomControl: true,
      attributionControl: true,
      preferCanvas: true,
      worldCopyJump: false,
      maxZoom: 18,
      minZoom: 2,
    });

    // Move zoom control to bottom-right
    this.map.zoomControl.setPosition('bottomright');

    // Dark tile layer (CartoDB DarkMatter)
    const darkTiles = L.tileLayer(
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
      {
        attribution: '&copy; <a href="https://carto.com/">CARTO</a> · &copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
        subdomains: 'abcd',
        maxZoom: 18,
        detectRetina: true,
      }
    );

    // Light tile layer (OSM)
    this.lightTiles = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }
    );

    this.darkTiles = darkTiles;
    darkTiles.addTo(this.map);

    // Track cursor coordinates
    this.map.on('mousemove', (e) => {
      const coordEl = document.getElementById('mapCoords');
      if (coordEl) {
        coordEl.textContent = `LAT ${e.latlng.lat.toFixed(3)} · LNG ${e.latlng.lng.toFixed(3)}`;
      }
    });

    // Track zoom
    this.map.on('zoomend', () => {
      const zoomEl = document.getElementById('mapZoom');
      if (zoomEl) zoomEl.textContent = this.map.getZoom();
    });

    // Initialize layer manager
    this.layerManager = new MapLayerManager(this.map);
  }

  // ── UI Bindings ──────────────────────────────────────────
  _initUI() {
    // Theme toggle
    document.getElementById('themeToggle')?.addEventListener('click', () => this._toggleTheme());

    // Sidebar collapse
    document.getElementById('sidebarCollapseBtn')?.addEventListener('click', () => this._toggleSidebar());

    // Layer toggles
    document.querySelectorAll('.layer-toggle').forEach(toggle => {
      toggle.addEventListener('click', (e) => {
        const layerName = toggle.dataset.layer;
        if (!layerName) return;

        if (layerName === 'heatmap') {
          this.state.heatmapEnabled = !this.state.heatmapEnabled;
          toggle.classList.toggle('active', this.state.heatmapEnabled);
          this.layerManager.updateHeatmap(this.state.heatmapEnabled);
          return;
        }

        this.state.layerStates[layerName] = !this.state.layerStates[layerName];
        toggle.classList.toggle('active', this.state.layerStates[layerName]);
        this.layerManager.toggleLayer(layerName, this.state.layerStates[layerName]);
        this._updateTotalCount();
      });
    });

    // Also allow clicking on layer item
    document.querySelectorAll('.layer-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (!e.target.classList.contains('layer-toggle') &&
            !e.target.closest('.layer-toggle')) {
          const toggle = item.querySelector('.layer-toggle');
          if (toggle) toggle.click();
        }
      });
    });

    // Timeline slider
    const slider = document.getElementById('timelineSlider');
    const sliderVal = document.getElementById('timelineValue');
    slider?.addEventListener('input', () => {
      const h = parseInt(slider.value);
      this.state.hoursBack = h;
      if (sliderVal) sliderVal.textContent = h;
      this.layerManager.filterByTime(h);
      this._updateTotalCount();
    });

    // Search
    const searchInput = document.getElementById('locationSearch');
    const searchBtn = document.getElementById('searchBtn');
    let searchTimeout;

    searchInput?.addEventListener('input', () => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => this._handleSearch(searchInput.value), 500);
    });

    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        clearTimeout(searchTimeout);
        this._handleSearch(searchInput.value);
      }
      if (e.key === 'Escape') {
        const results = document.getElementById('searchResults');
        results?.classList.add('hidden');
      }
    });

    searchBtn?.addEventListener('click', () => this._handleSearch(searchInput?.value || ''));

    // Panel refresh button
    document.getElementById('panelRefresh')?.addEventListener('click', async () => {
      const btn = document.getElementById('panelRefresh');
      btn?.classList.add('spinning');
      await this._fetchAllData();
      btn?.classList.remove('spinning');
    });

    // Modal close
    document.getElementById('modalClose')?.addEventListener('click', () => {
      document.getElementById('eventModal')?.classList.add('hidden');
    });

    document.getElementById('eventModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'eventModal') {
        document.getElementById('eventModal').classList.add('hidden');
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.getElementById('eventModal')?.classList.add('hidden');
        document.getElementById('searchResults')?.classList.add('hidden');
      }
      if (e.key === 't' && !e.target.matches('input')) this._toggleTheme();
      if (e.key === 's' && !e.target.matches('input')) this._toggleSidebar();
    });
  }

  _initTooltipStyles() {
    const style = document.createElement('style');
    style.textContent = `
      .owl-tooltip {
        background: rgba(4,14,24,0.95) !important;
        border: 1px solid rgba(0,245,255,0.3) !important;
        color: #00f5ff !important;
        font-family: 'JetBrains Mono', monospace !important;
        font-size: 10px !important;
        letter-spacing: 0.05em !important;
        border-radius: 4px !important;
        box-shadow: 0 0 12px rgba(0,245,255,0.2) !important;
      }
      .owl-tooltip::before { border-top-color: rgba(0,245,255,0.3) !important; }
    `;
    document.head.appendChild(style);
  }

  // ══════════════════════════════════════════════════════════
  // DATA FETCHING
  // ══════════════════════════════════════════════════════════
  async _fetchAllData() {
    this._setStatus('FETCHING INTELLIGENCE...', 'warning');

    const results = await Promise.allSettled([
      this.apiService.fetchEarthquakes(this.state.hoursBack),
      this.apiService.fetchWildfires(this.state.hoursBack),
      this.apiService.fetchFlights(),
      this.apiService.fetchWeatherAlerts(this.state.hoursBack),
      this.apiService.fetchShips(),
    ]);

    const [earthquakes, wildfires, flights, storms, ships] =
      results.map(r => r.status === 'fulfilled' ? r.value : []);

    // Store all data
    this.state.allData = { earthquakes, wildfires, flights, storms, ships };

    // Render layers
    if (earthquakes?.length) this.layerManager.renderEarthquakes(earthquakes);
    if (wildfires?.length) this.layerManager.renderWildfires(wildfires);
    if (flights?.length) this.layerManager.renderFlights(flights);
    if (storms?.length) this.layerManager.renderStorms(storms);
    if (ships?.length) this.layerManager.renderShips(ships);

    // Apply layer visibility
    Object.entries(this.state.layerStates).forEach(([name, enabled]) => {
      if (!enabled) this.layerManager.toggleLayer(name, false);
    });

    // Update heatmap if enabled
    if (this.state.heatmapEnabled) this.layerManager.updateHeatmap(true);

    // Update UI stats
    this._updateStats({ earthquakes, wildfires, flights, storms, ships });
    this._updateAlertFeed({ earthquakes, wildfires, storms });
    this._updateTotalCount();
    this._updateLastUpdateTime();

    // Update API connections count
    const activeConn = this.apiService.getActiveConnections();
    const connEl = document.getElementById('apiConnections');
    if (connEl) connEl.textContent = `${activeConn} / 5`;

    this._setStatus('ALL SYSTEMS OPERATIONAL', 'online');
    this.state.lastUpdate = new Date();
    this.state.refreshCountdown = this.state.refreshInterval;
  }

  // ══════════════════════════════════════════════════════════
  // UI UPDATES
  // ══════════════════════════════════════════════════════════
  _updateStats({ earthquakes, wildfires, flights, storms, ships }) {
    const update = (id, value, detail = '') => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = typeof value === 'number' ? value.toLocaleString() : value;
        el.classList.remove('updated');
        void el.offsetWidth; // reflow
        el.classList.add('updated');
      }
      const detailEl = document.getElementById(id.replace('stat-', 'detail-'));
      if (detailEl && detail) detailEl.textContent = detail;
    };

    // Earthquakes
    const maxMag = earthquakes?.length
      ? Math.max(...earthquakes.map(e => e.magnitude || 0)).toFixed(1)
      : '0.0';
    update('stat-earthquakes', earthquakes?.length || 0, `Max M${maxMag}`);

    // Wildfires
    const totalFRP = wildfires?.reduce((s, f) => s + (f.frp || 0), 0) || 0;
    update('stat-wildfires', wildfires?.length || 0, `${Math.round(totalFRP).toLocaleString()} MW total`);

    // Flights
    update('stat-flights', flights?.length || 0, 'Airborne now');

    // Storms
    const criticalStorms = storms?.filter(s => s.severity === 'critical').length || 0;
    update('stat-storms', storms?.length || 0, `${criticalStorms} critical`);

    // Ships
    update('stat-ships', ships?.length || 0, 'Marine traffic');
  }

  _updateTotalCount() {
    const total = this.layerManager.getTotalCount();
    const el = document.getElementById('stat-total');
    if (el) {
      el.textContent = total.toLocaleString();
      el.classList.remove('updated');
      void el.offsetWidth;
      el.classList.add('updated');
    }
  }

  _updateAlertFeed({ earthquakes, wildfires, storms }) {
    const feed = document.getElementById('alertFeed');
    if (!feed) return;

    const alerts = [];

    // High magnitude earthquakes
    earthquakes?.filter(e => e.magnitude >= 4)
      .sort((a, b) => b.magnitude - a.magnitude)
      .slice(0, 4)
      .forEach(e => alerts.push({
        type: 'earthquake',
        color: '#ffbe0b',
        text: `M${e.magnitude.toFixed(1)} · ${e.place || 'Unknown location'}`,
        time: e.time,
        data: e,
      }));

    // Critical/high fires
    wildfires?.filter(f => f.severity === 'critical' || f.severity === 'high')
      .slice(0, 3)
      .forEach(f => alerts.push({
        type: 'wildfire',
        color: '#ff6b00',
        text: `Fire · ${f.place || 'Unknown region'} · ${f.frp?.toFixed(0)} MW`,
        time: f.time,
        data: f,
      }));

    // Critical storms
    storms?.filter(s => s.severity === 'critical' || s.severity === 'high')
      .slice(0, 3)
      .forEach(s => alerts.push({
        type: 'storm',
        color: '#bf5fff',
        text: `${s.alertType || 'Alert'} · ${s.windSpeed || '?'} km/h winds`,
        time: s.time,
        data: s,
      }));

    // Sort by recency
    alerts.sort((a, b) => new Date(b.time) - new Date(a.time));

    feed.innerHTML = alerts.slice(0, 8).map(a => `
      <div class="alert-item" data-type="${a.type}">
        <div class="alert-dot" style="background:${a.color}; box-shadow:0 0 6px ${a.color}"></div>
        <span class="alert-text">${a.text}</span>
        <span class="alert-time">${this._timeAgo(a.time)}</span>
      </div>`).join('') || '<div class="alert-placeholder">No critical alerts</div>';
  }

  _updateLastUpdateTime() {
    const el = document.getElementById('lastUpdate');
    if (!el) return;
    const now = new Date();
    el.textContent = now.toUTCString().match(/(\d{2}:\d{2}:\d{2})/)?.[0] || '--:--:--';
  }

  // ══════════════════════════════════════════════════════════
  // SEARCH
  // ══════════════════════════════════════════════════════════
  async _handleSearch(query) {
    query = query?.trim();
    const resultsEl = document.getElementById('searchResults');
    if (!query || query.length < 2) {
      resultsEl?.classList.add('hidden');
      return;
    }

    const results = await this.apiService.searchLocation(query);
    if (!results || results.length === 0) {
      if (resultsEl) {
        resultsEl.innerHTML = '<div class="search-result-item" style="color:var(--text-muted)">No results found</div>';
        resultsEl.classList.remove('hidden');
      }
      return;
    }

    if (resultsEl) {
      resultsEl.innerHTML = results.map((r, i) =>
        `<div class="search-result-item" data-lat="${r.lat}" data-lng="${r.lng}" data-i="${i}">
          ${r.name}
        </div>`).join('');
      resultsEl.classList.remove('hidden');

      resultsEl.querySelectorAll('.search-result-item[data-lat]').forEach(item => {
        item.addEventListener('click', () => {
          const lat = parseFloat(item.dataset.lat);
          const lng = parseFloat(item.dataset.lng);
          this.map.flyTo([lat, lng], 8, { duration: 1.5 });
          resultsEl.classList.add('hidden');
          document.getElementById('locationSearch').value = '';
        });
      });
    }
  }

  // ══════════════════════════════════════════════════════════
  // THEME
  // ══════════════════════════════════════════════════════════
  _toggleTheme() {
    this.state.isDarkMode = !this.state.isDarkMode;
    document.body.classList.toggle('dark-mode', this.state.isDarkMode);
    document.body.classList.toggle('light-mode', !this.state.isDarkMode);

    if (this.state.isDarkMode) {
      this.map.removeLayer(this.lightTiles);
      this.darkTiles.addTo(this.map);
    } else {
      this.map.removeLayer(this.darkTiles);
      this.lightTiles.addTo(this.map);
    }
  }

  // ── Sidebar ──────────────────────────────────────────────
  _toggleSidebar() {
    this.state.sidebarOpen = !this.state.sidebarOpen;
    const sidebar = document.getElementById('sidebarLeft');
    const map = document.getElementById('map');
    sidebar?.classList.toggle('collapsed', !this.state.sidebarOpen);
    map?.classList.toggle('sidebar-collapsed', !this.state.sidebarOpen);
    setTimeout(() => this.map.invalidateSize(), 300);
  }

  // ── Status ───────────────────────────────────────────────
  _setStatus(text, type = 'online') {
    const statusEl = document.getElementById('statusText');
    const pulseEl = document.querySelector('.status-pulse');
    if (statusEl) statusEl.textContent = text;
    if (pulseEl) {
      pulseEl.className = `status-pulse ${type}`;
    }
  }

  // ── Loading ──────────────────────────────────────────────
  _hideLoading() {
    const loading = document.getElementById('mapLoading');
    if (loading) {
      loading.style.opacity = '0';
      loading.style.transition = 'opacity 0.5s';
      setTimeout(() => loading.remove(), 500);
    }
  }

  // ── Auto Refresh ─────────────────────────────────────────
  _startAutoRefresh() {
    const interval = setInterval(async () => {
      await this._fetchAllData();
    }, this.state.refreshInterval * 1000);
    this.intervals.push(interval);
  }

  _startRefreshCountdown() {
    const interval = setInterval(() => {
      this.state.refreshCountdown--;
      const el = document.getElementById('nextRefresh');
      if (el) el.textContent = `${this.state.refreshCountdown}s`;
      if (this.state.refreshCountdown <= 0) {
        this.state.refreshCountdown = this.state.refreshInterval;
      }
    }, 1000);
    this.intervals.push(interval);
  }

  // ── Helpers ──────────────────────────────────────────────
  _timeAgo(date) {
    if (!date) return '';
    const seconds = Math.floor((Date.now() - new Date(date)) / 1000);
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds/60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds/3600)}h`;
    return `${Math.floor(seconds/86400)}d`;
  }
}

// ── Boot ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  window.owlApp = new OwlApp();
  console.log('%c🦉 OWL SOCIETY — Global Intelligence Monitor', 'color:#00f5ff; font-size:14px; font-weight:bold;');
  console.log('%cReal-time global event monitoring active.', 'color:#39ff14; font-size:11px;');
});
