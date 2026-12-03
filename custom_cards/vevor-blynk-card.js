let vevorGraphInstanceCounter = 0;

class VevorBlynkCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement('vevor-blynk-card-editor');
  }

  static getStubConfig() {
    return {
      name: 'Vevor Blynk',
      main_temperature: 'sensor.blynk_device_blynk_zm0hizfy_temperature',
      thermostat: 'climate.vevor_diesel_heater_selectable',
      heater: 'switch.vevor_diesel_heater_power',
      mode: 'input_select.vevor_control_mode',
      graph_entity: 'sensor.blynk_device_blynk_zm0hizfy_temperature',
      outside_graph_entity: 'weather.met_no_46_809522487703276_23_573234587961565',
      graph_title: 'Temperature history',
      outside_graph_title: 'Outside temperature history',
      graph_color: [255, 152, 0],
      outside_graph_color: [138, 200, 255],
      graph_gradient_strength: 0.7,
      graph_hours: 6,
    };
  }

  setConfig(config) {
    if (!config || !config.main_temperature || !config.thermostat || !config.heater) {
      throw new Error('Thermostat card requires main_temperature, thermostat and heater');
    }
    this._config = { name: 'Vevor Blynk', mode: 'input_select.vevor_control_mode', ...config };
    this._graphInstanceId = this._graphInstanceId || ++vevorGraphInstanceCounter;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._config) this._render();
  }

  getCardSize() { return 3; }

  // Tell Lovelace Sections how much space this custom card normally needs.
  // Without this metadata HA treats it as an unconstrained full-width card,
  // which prevents placing multiple cards beside it in the same section.
  getGridOptions() {
    return {
      columns: 6,
      rows: 6,
      min_columns: 3,
      min_rows: 4,
    };
  }

  _render() {
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const main = this._hass?.states?.[this._config.main_temperature];
    const thermostat = this._hass?.states?.[this._config.thermostat];
    const heater = this._hass?.states?.[this._config.heater];
    const mode = this._hass?.states?.[this._config.mode];
    if (!main || !thermostat || !heater) {
      root.innerHTML = '<ha-card><div class="error">Select valid entities in the card editor.</div></ha-card>';
      return;
    }

    const unit = ['°C', 'C'].includes(main.attributes.unit_of_measurement) ? '°' : (main.attributes.unit_of_measurement || '°');
    const target = thermostat.attributes.temperature ?? thermostat.state;
    const rawTargetUnit = thermostat.attributes.unit_of_measurement || thermostat.attributes.temperature_unit || '';
    const targetUnit = ['°C', 'C'].includes(rawTargetUnit) ? '°' : rawTargetUnit;
    const targetParsed = Number(target);
    const targetValue = Number.isFinite(targetParsed) ? targetParsed : null;
    const targetStep = Number(thermostat.attributes.step || thermostat.attributes.target_temp_step || 1);
    const targetMin = Number(thermostat.attributes.min ?? thermostat.attributes.min_temp ?? 0);
    const targetMax = Number(thermostat.attributes.max ?? thermostat.attributes.max_temp ?? 100);
    const gaugeValue = Number(main.state);
    const gaugeRange = Math.max(1, targetMax - targetMin);
    const gaugePercent = Number.isFinite(gaugeValue) ? Math.max(0, Math.min(1, (gaugeValue - targetMin) / gaugeRange)) : 0;
    const gaugeAngle = Math.round(gaugePercent * 270);
    const gaugeColor = Number.isFinite(gaugeValue) && gaugeValue >= 19 && gaugeValue <= 23 ? '#48d597' : '#4da3ff';
    const heaterOn = ['on', 'heat', 'heating', 'true', '1'].includes(String(heater.state).toLowerCase());
    const manual = String(mode?.state || 'Auto').toLowerCase() === 'manual';
    const graphEntity = this._config.graph_entity || this._config.main_temperature;
    const outsideGraphEntity = this._config.outside_graph_entity || 'weather.met_no_46_809522487703276_23_573234587961565';
    const graphColor = this._cssColor(this._config.graph_color, 'var(--accent-color)');
    const outsideGraphColor = this._cssColor(this._config.outside_graph_color, '#8ac8ff');
    const graphGradientStrength = Number(this._config.graph_gradient_strength ?? 0.7);
    const graphTitle = this._config.graph_title || 'Temperature history';
    const outsideGraphTitle = this._config.outside_graph_title || 'Outside temperature history';
    const graph = this._renderGraph(this._history?.main, graphTitle, main, graphColor, graphGradientStrength);
    const graphAxis = this._renderGraphAxis(this._history?.main);
    const outsideGraph = this._renderGraph(this._history?.outside, outsideGraphTitle, this._hass?.states?.[outsideGraphEntity], outsideGraphColor, graphGradientStrength);
    root.innerHTML = `
      <style>
        :host { display:block; }
        ha-card { overflow:hidden; background:var(--ha-card-background, var(--card-background-color)); }
        .wrap { padding:18px 20px 4px; }
        .header { display:flex; align-items:center; gap:10px; color:var(--primary-text-color); font-weight:600; }
        .header ha-icon { color:var(--accent-color); }
        .power { margin-left:auto; min-width:58px; height:30px; padding:0 12px; font-size:.8rem; background:var(--secondary-background-color); color:var(--secondary-text-color); }
        .power.on { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .mode { display:flex; gap:6px; margin:14px 0 0; }
        .target-mode { width:180px; margin:10px 0 0; }
        .mode button { flex:1; min-width:0; height:44px; font-size:1.05rem; background:var(--secondary-background-color); color:var(--secondary-text-color); }
        .mode button.selected { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .target-mode button:not(.selected) { color:var(--disabled-text-color, #777); }
        .temps { display:flex; align-items:center; justify-content:center; gap:16px; margin:18px 0 16px; }
        .main-column { display:flex; flex-direction:column; align-items:center; }
        .main-reading { display:flex; align-items:center; min-width:0; }
        .main-gauge { position:relative; display:grid; place-items:center; width:164px; height:164px; border-radius:50%; background:conic-gradient(from 225deg, var(--gauge-color) 0deg ${gaugeAngle}deg, var(--divider-color) ${gaugeAngle}deg 270deg, transparent 270deg 360deg); }
        .main-gauge::before { content:''; position:absolute; inset:11px; border-radius:50%; background:var(--ha-card-background, var(--card-background-color)); }
        .main-gauge-content { position:absolute; inset:0; z-index:1; display:block; }
        .main-gauge .heater-indicator { position:absolute; top:22px; left:50%; transform:translateX(-50%); width:auto; height:auto; background:transparent; color:var(--secondary-text-color); }
        .main-gauge .heater-indicator.on { background:transparent; color:var(--accent-color); }
        .main-gauge .heater-indicator ha-icon { --mdc-icon-size:36px; }
        .main-gauge .main { position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); white-space:nowrap; font-size:2.9rem; }
        .main { font-size:clamp(3rem, 10vw, 5rem); line-height:1; font-weight:700; color:var(--primary-text-color); }
        .main small { font-size:.38em; font-weight:500; color:var(--secondary-text-color); }
        .target-inside { position:absolute; top:64%; left:50%; transform:translateX(-50%); color:var(--secondary-text-color); font-size:.9rem; line-height:1.1; white-space:nowrap; }
        .target-inside strong { color:var(--primary-text-color); font-size:1.45rem; font-weight:600; }
        .heater-state { display:flex; justify-content:flex-end; align-items:center; min-height:32px; }
        .heater-indicator { display:inline-flex; align-items:center; justify-content:center; width:34px; height:34px; border-radius:50%; background:var(--secondary-background-color); color:var(--secondary-text-color); }
        .heater-indicator.on { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .heater-indicator ha-icon { --mdc-icon-size:20px; }
        .target-controls { display:flex; align-items:center; justify-content:center; gap:16px; width:180px; margin:-5px auto 0; }
        .target-controls button { min-width:48px; height:42px; font-size:1.5rem; }
        .target-controls:not(.manual-controls) button { background:transparent; color:#ff9800; }
        .target-controls:not(.manual-controls) { width:260px; gap:20px; }
        .target-controls:not(.manual-controls) button { min-width:96px; height:84px; font-size:4rem; }
        .target-control-value { min-width:64px; text-align:center; color:var(--primary-text-color); font-size:1.25rem; font-weight:600; }
        .manual-controls button { min-width:64px; font-size:.95rem; display:inline-flex; align-items:center; justify-content:center; }
        .manual-controls ha-icon { --mdc-icon-size:24px; }
        .manual-controls button.active { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .manual-toggle { display:flex; justify-content:center; gap:6px; margin-top:10px; }
        .manual-toggle button { min-width:58px; height:34px; padding:0 12px; font-size:.88rem; background:var(--secondary-background-color); color:var(--secondary-text-color); }
        .manual-toggle button.active { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .graph { width:100%; height:82px; margin:0 0 12px; color:var(--graph-color, var(--accent-color)); }
        .graph-block:last-of-type .graph { margin-bottom:0; }
        .graph-title { margin:0; color:var(--secondary-text-color); font-size:.98rem; line-height:1.1; transform:translateY(6px); }
        .graph-axis { display:flex; justify-content:space-between; margin:-7px 0 8px; color:var(--secondary-text-color); font-size:.85rem; }
        .shared-graph-axis { margin:-8px 0 26px; transform:translateY(22px); }
        .graph-plot { position:relative; display:block; }
        .graph-plot .graph { width:100%; }
        .graph-scale { position:absolute; z-index:2; inset:8px auto 1px 0; display:flex; flex-direction:column; justify-content:space-between; padding:0; color:var(--secondary-text-color); font-size:.85rem; white-space:nowrap; pointer-events:none; text-align:left; text-shadow:0 1px 3px var(--ha-card-background, var(--card-background-color)); }
        .graph svg { display:block; width:100%; height:100%; overflow:visible; }
        .graph .area { opacity:.32; }
        .graph .line { fill:none; stroke:currentColor; stroke-width:1; stroke-linecap:round; stroke-linejoin:round; }
        .graph line { stroke:var(--divider-color); stroke-width:1; opacity:.65; }
        .speed { display:grid; grid-template-columns:1fr auto auto auto; align-items:center; gap:12px; }
        .speed-label { color:var(--secondary-text-color); font-size:.9rem; }
        button { border:0; border-radius:999px; min-width:46px; height:40px; background:var(--accent-color); color:var(--text-primary-color, #fff); font-size:1.5rem; cursor:pointer; }
        button:disabled { opacity:.45; cursor:default; }
        .speed-value { min-width:42px; text-align:center; font-size:1.15rem; font-weight:600; color:var(--primary-text-color); }
      </style>
      <ha-card>
        <div class="wrap">
          <div class="header"></div>
          <div class="temps">
            <div class="main-column"><div class="main-reading"><div class="main-gauge" style="--gauge-color:${gaugeColor}"><div class="main-gauge-content"><span class="heater-indicator ${heaterOn ? 'on' : ''}" title="Heating"><ha-icon icon="mdi:fire"></ha-icon></span><div class="main">${this._esc(main.state)} <small>${this._esc(unit)}</small></div></div></div></div>${manual ? `<span class="target-controls manual-controls"><button class="${heaterOn ? 'active' : ''}" data-action="heater-on" title="Turn heater on"><ha-icon icon="mdi:fire"></ha-icon></button><button class="${heaterOn ? '' : 'active'}" data-action="heater-off" title="Turn heater off"><ha-icon icon="mdi:power-off"></ha-icon></button></span>` : `<span class="target-controls"><button data-action="target-decrease">−</button><span class="target-control-value">${target == null ? '—' : `${this._esc(target)} ${this._esc(targetUnit)}`}</span><button data-action="target-increase">+</button></span>`}<div class="mode target-mode"><button class="${manual ? '' : 'selected'}" data-action="auto">Auto</button><button class="${manual ? 'selected' : ''}" data-action="manual">Manual</button></div></div>
          </div>
          ${graph}
          ${graphAxis}
          ${outsideGraph}
        </div>
      </ha-card>`;
    root.querySelector('[data-action="power"]')?.addEventListener('click', () => this._toggleHeater(heater));
    root.querySelector('[data-action="target-decrease"]')?.addEventListener('click', () => this._setTarget(targetValue - targetStep));
    root.querySelector('[data-action="target-increase"]')?.addEventListener('click', () => this._setTarget(targetValue + targetStep));
    root.querySelector('[data-action="heater-on"]')?.addEventListener('click', () => this._setHeaterState(true));
    root.querySelector('[data-action="heater-off"]')?.addEventListener('click', () => this._setHeaterState(false));
    root.querySelector('[data-action="auto"]')?.addEventListener('click', () => this._setMode('Auto'));
    root.querySelector('[data-action="manual"]')?.addEventListener('click', () => this._setMode('Manual'));
    this._loadHistory();
  }

  _loadHistory() {
    if (!this._hass?.callApi || !this._config?.main_temperature) return;
    const hours = Math.max(1, Math.min(168, Number(this._config.graph_hours) || 6));
    const mainEntity = this._config.graph_entity || this._config.main_temperature;
    const outsideEntity = this._config.outside_graph_entity || 'weather.met_no_46_809522487703276_23_573234587961565';
    this._loadHistoryEntity(mainEntity, 'main', hours);
    this._loadHistoryEntity(outsideEntity, 'outside', hours);
  }

  _loadHistoryEntity(entity, slot, hours) {
    if (!entity || this._historyLoading?.[slot]) return;
    const key = `${entity}:${hours}:${Math.floor(Date.now() / 300000)}`;
    this._historyKeys = this._historyKeys || {};
    if (this._historyKeys[slot] === key) return;
    this._historyKeys[slot] = key;
    this._historyLoading = this._historyLoading || {};
    this._historyLoading[slot] = true;
    const end = new Date();
    const start = new Date(end.getTime() - hours * 60 * 60 * 1000);
    const path = `history/period/${encodeURIComponent(start.toISOString())}?end_time=${encodeURIComponent(end.toISOString())}&filter_entity_id=${encodeURIComponent(entity)}&minimal_response=false`;
    this._hass.callApi('GET', path).then((result) => {
      this._history = this._history || {};
      this._history[slot] = Array.isArray(result?.[0]) ? result[0] : [];
      this._render();
    }).catch(() => {
      this._history = this._history || {};
      this._history[slot] = [];
    }).finally(() => { this._historyLoading[slot] = false; });
  }

  _renderGraph(history, label, fallbackState, color, gradientStrength = 0.7) {
    let values = (history || []).map((item) => {
      const stateValue = Number(item.state);
      if (Number.isFinite(stateValue)) return stateValue;
      return Number(item.attributes?.current_temperature ?? item.attributes?.temperature);
    }).filter((value) => Number.isFinite(value));
    if (values.length === 0 && fallbackState) {
      const fallbackValue = Number(fallbackState.attributes?.current_temperature ?? fallbackState.attributes?.temperature ?? fallbackState.state);
      if (Number.isFinite(fallbackValue)) values = [fallbackValue, fallbackValue];
    } else if (values.length === 1) {
      values = [values[0], values[0]];
    }
    if (values.length < 2) return '';
    let min = Math.floor(Math.min(...values));
    let max = Math.ceil(Math.max(...values));
    if (min === max) { min -= 1; max += 1; }
    const points = values.map((value, index) => {
      const x = values.length === 1 ? 0 : (index / (values.length - 1)) * 300;
      const y = 76 - (Math.max(min, Math.min(max, value)) - min) / (max - min) * 68;
      return { x, y };
    });
    let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let index = 0; index < points.length - 1; index += 1) {
      const current = points[index];
      const next = points[index + 1];
      const middleX = (current.x + next.x) / 2;
      const middleY = (current.y + next.y) / 2;
      linePath += ` Q ${current.x.toFixed(1)} ${current.y.toFixed(1)} ${middleX.toFixed(1)} ${middleY.toFixed(1)}`;
    }
    const last = points[points.length - 1];
    linePath += ` Q ${last.x.toFixed(1)} ${last.y.toFixed(1)} ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    const areaPath = `${linePath} L 300 76 L 0 76 Z`;
    const gradientId = `vevor-${this._graphInstanceId || 0}-${label.includes('Outside') ? 'outside' : 'main'}-gradient`;
    const opacity = Math.max(0, Math.min(1, Number.isFinite(Number(gradientStrength)) ? Number(gradientStrength) : 0.7));
    const graphColorValue = this._esc(color || 'var(--accent-color)');
    const rawUnit = fallbackState?.attributes?.unit_of_measurement || '';
    const unit = ['°C', 'C'].includes(rawUnit) ? '°' : (rawUnit || '°');
    const scale = `<div class="graph-scale"><span>${max.toFixed(0)}${this._esc(unit)}</span><span>${min.toFixed(0)}${this._esc(unit)}</span></div>`;
    const graphMarkup = `<div class="graph" style="--graph-color:${graphColorValue}" aria-label="${this._esc(label)}"><svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img"><defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${graphColorValue}" stop-opacity="${opacity}"></stop><stop offset="100%" stop-color="${graphColorValue}" stop-opacity="0"></stop></linearGradient></defs><line x1="0" y1="8" x2="300" y2="8"></line><line x1="0" y1="76" x2="300" y2="76"></line><path class="area" style="fill:url(#${gradientId})" d="${areaPath}"></path><path class="line" d="${linePath}"></path></svg></div>`;
    return `<div class="graph-block"><div class="graph-title">${this._esc(label)}</div><div class="graph-plot">${scale}${graphMarkup}</div></div>`;
  }

  _renderGraphAxis(history) {
    const axis = this._graphTimeLabels(history).map((time) => `<span>${this._esc(time)}</span>`).join('');
    return `<div class="graph-axis shared-graph-axis">${axis}</div>`;
  }

  _graphTimeLabels(history) {
    const dates = (history || []).map((item) => new Date(item.last_changed || item.last_updated || item.timestamp)).filter((date) => Number.isFinite(date.getTime()));
    const end = dates.length > 1 ? dates[dates.length - 1].getTime() : Date.now();
    const hours = Math.max(1, Number(this._config?.graph_hours) || 6);
    const start = dates.length > 1 ? dates[0].getTime() : end - hours * 60 * 60 * 1000;
    return [0, 1, 2, 3].map((index) => new Date(start + ((end - start) * index / 3)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }

  _toggleHeater(state) {
    const domain = this._config.heater.split('.')[0];
    const service = ['input_boolean', 'switch'].includes(domain)
      ? (state.state === 'on' ? 'turn_off' : 'turn_on')
      : 'toggle';
    this._hass.callService(domain, service, { entity_id: this._config.heater });
  }

  _setHeaterState(turnOn) {
    const domain = this._config.heater.split('.')[0];
    if (!['input_boolean', 'switch'].includes(domain)) return;
    const isOn = String(this._hass.states[this._config.heater]?.state).toLowerCase() === 'on';
    if (isOn !== turnOn) this._hass.callService(domain, turnOn ? 'turn_on' : 'turn_off', { entity_id: this._config.heater });
  }

  _setTarget(value) {
    const state = this._hass.states[this._config.thermostat];
    const domain = this._config.thermostat.split('.')[0];
    const min = Number(state.attributes.min ?? state.attributes.min_temp ?? 0);
    const max = Number(state.attributes.max ?? state.attributes.max_temp ?? 100);
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return;
    const safeValue = Math.max(min, Math.min(max, numericValue));
    if (domain === 'climate') {
      this._hass.callService('climate', 'set_temperature', { entity_id: this._config.thermostat, temperature: safeValue });
    } else if (domain === 'number' || domain === 'input_number') {
      this._hass.callService(domain, 'set_value', { entity_id: this._config.thermostat, value: safeValue });
    }
  }

  _setMode(option) {
    this._hass.callService('input_select', 'select_option', { entity_id: this._config.mode, option });
  }

  _cssColor(value, fallback) {
    if (Array.isArray(value) && value.length >= 3) {
      const channels = value.slice(0, 3).map(Number);
      if (channels.every((channel) => Number.isFinite(channel))) return `rgb(${channels.join(',')})`;
    }
    return typeof value === 'string' && value.trim() ? value : fallback;
  }

  _esc(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
}

class VevorBlynkCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._render(); }
  set hass(hass) { this._hass = hass; this._render(); }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.addEventListener('value-changed', (event) => {
        event.stopPropagation();
        this._config = event.detail.value;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = this._config;
    this._form.schema = [
      { name: 'name', label: 'Card name', selector: { text: {} } },
      { name: 'main_temperature', label: 'Main temperature', selector: { entity: { domain: 'sensor', device_class: 'temperature' } } },
      { name: 'thermostat', label: 'Thermostat / selectable value', selector: { entity: {} } },
      { name: 'heater', label: 'Heater state (on/off)', selector: { entity: {} } },
      { name: 'mode', label: 'Auto/manual mode', selector: { entity: { domain: 'input_select' } } },
      { name: 'graph_entity', label: 'Graph entity', selector: { entity: {} } },
      { name: 'outside_graph_entity', label: 'Outside temperature graph entity', selector: { entity: {} } },
      { name: 'graph_title', label: 'Main graph title', selector: { text: {} } },
      { name: 'outside_graph_title', label: 'Outside graph title', selector: { text: {} } },
      { name: 'graph_color', label: 'Main graph line color', selector: { color_rgb: {} } },
      { name: 'outside_graph_color', label: 'Outside graph line color', selector: { color_rgb: {} } },
      { name: 'graph_gradient_strength', label: 'Graph gradient strength', selector: { number: { min: 0, max: 1, step: 0.05, mode: 'slider' } } },
      { name: 'graph_hours', label: 'Graph interval (hours)', selector: { number: { min: 1, max: 168, step: 1, mode: 'box' } } },
    ];
  }
}

class VevorFuelBurnerCard extends HTMLElement {
  static getConfigElement() { return document.createElement('vevor-fuel-burner-card-editor'); }

  static getStubConfig() {
    return {
      name: 'Vevor fuel burner',
      power: 'switch.vevor_diesel_heater_power',
      consumption: 'sensor.vevor_diesel_heater_fuel_consumption',
      fuel_remaining: 'sensor.vevor_diesel_heater_fuel_remaining',
      combustion_temperature: 'sensor.vevor_diesel_heater_combustion_temperature',
      speed: 'number.vevor_diesel_heater_level',
    };
  }

  setConfig(config) {
    if (!config || !config.power || !config.consumption || !config.fuel_remaining || !config.combustion_temperature || !config.speed) {
      throw new Error('Vevor fuel burner requires power, consumption, fuel_remaining, combustion_temperature and speed');
    }
    this._config = { name: 'Vevor fuel burner', ...config };
    this._render();
  }

  set hass(hass) { this._hass = hass; if (this._config) this._render(); }
  getCardSize() { return 3; }
  getGridOptions() { return { columns: 6, rows: 4, min_columns: 3, min_rows: 3 }; }

  _render() {
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    const states = this._hass?.states || {};
    const power = states[this._config.power];
    const consumption = states[this._config.consumption];
    const fuel = states[this._config.fuel_remaining];
    const combustion = states[this._config.combustion_temperature];
    const speed = states[this._config.speed];
    if (!power || !consumption || !fuel || !combustion || !speed) {
      root.innerHTML = '<ha-card><div class="error">Select valid entities in the card editor.</div></ha-card>';
      return;
    }

    const isOn = ['on', 'heat', 'heating', 'true', '1'].includes(String(power.state).toLowerCase());
    const speedValue = Number(speed.state);
    const currentSpeed = Number.isFinite(speedValue) ? speedValue : speed.state;
    const step = Number(speed.attributes.step || 1);
    const min = Number(speed.attributes.min ?? 0);
    const max = Number(speed.attributes.max ?? 10);
    const display = (entity, whole = false) => {
      const numeric = Number(entity.state);
      const value = whole && Number.isFinite(numeric) ? Math.round(numeric) : entity.state;
      return `${this._esc(value)} ${this._esc(entity.attributes.unit_of_measurement || '')}`.trim();
    };
    root.innerHTML = `
      <style>
        :host { display:block; }
        ha-card { overflow:hidden; }
        .wrap { padding:16px; }
        .header, .row { display:flex; align-items:center; gap:12px; }
        .header { color:var(--primary-text-color); font-weight:600; margin-bottom:14px; }
        .heater-indicator { display:inline-flex; align-items:center; justify-content:center; width:34px; height:34px; border-radius:50%; background:var(--secondary-background-color); color:var(--secondary-text-color); }
        .heater-indicator.on { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .heater-indicator ha-icon { --mdc-icon-size:20px; }
        .power { margin-left:auto; min-width:64px; height:32px; border:0; border-radius:999px; background:var(--secondary-background-color); color:var(--secondary-text-color); }
        .power.on { background:var(--accent-color); color:var(--text-primary-color, #fff); }
        .metrics { display:grid; gap:8px; }
        .metric { display:flex; align-items:center; gap:10px; padding:10px 12px; border-radius:12px; background:var(--secondary-background-color); }
        .metric ha-icon { color:var(--accent-color); flex:0 0 auto; }
        .metric .label { flex:1; }
        .label { color:var(--secondary-text-color); font-size:.8rem; }
        .value { color:var(--primary-text-color); font-size:1.35rem; font-weight:600; margin-top:5px; }
        .speed { margin-top:12px; justify-content:space-between; }
        .speed-label { color:var(--secondary-text-color); }
        .speed-controls { display:flex; align-items:center; gap:8px; }
        button.adjust { width:36px; height:32px; border:0; border-radius:999px; background:var(--accent-color); color:var(--text-primary-color, #fff); font-size:1.25rem; }
        button:disabled { opacity:.45; }
        .speed-value { min-width:34px; text-align:center; color:var(--primary-text-color); font-weight:600; }
        .error { padding:16px; color:var(--error-color); }
      </style>
      <ha-card><div class="wrap">
        <div class="header"><span class="heater-indicator ${isOn ? 'on' : ''}" title="Heating"><ha-icon icon="mdi:fire"></ha-icon></span><button class="power ${isOn ? 'on' : ''}" data-action="power">${isOn ? 'On' : 'Off'}</button></div>
        <div class="row speed"><span class="speed-label">Speed</span><div class="speed-controls"><button class="adjust" data-action="decrease" ${speedValue <= min ? 'disabled' : ''}>−</button><span class="speed-value">${this._esc(currentSpeed)}</span><button class="adjust" data-action="increase" ${speedValue >= max ? 'disabled' : ''}>+</button></div></div>
        <div class="metrics">
          <div class="metric"><ha-icon icon="mdi:gas-station"></ha-icon><div class="label">Fuel consumption</div><div class="value">${display(consumption)}</div></div>
          <div class="metric"><ha-icon icon="mdi:fuel"></ha-icon><div class="label">Fuel remaining</div><div class="value">${display(fuel)}</div></div>
          <div class="metric"><ha-icon icon="mdi:thermometer-high"></ha-icon><div class="label">Combustion temperature</div><div class="value">${display(combustion, true)}</div></div>
        </div>
      </div></ha-card>`;
    root.querySelector('[data-action="power"]')?.addEventListener('click', () => this._setPower(!isOn));
    root.querySelector('[data-action="decrease"]')?.addEventListener('click', () => this._setSpeed(speedValue - step));
    root.querySelector('[data-action="increase"]')?.addEventListener('click', () => this._setSpeed(speedValue + step));
  }

  _setPower(on) { this._hass.callService(this._config.power.split('.')[0], on ? 'turn_on' : 'turn_off', { entity_id: this._config.power }); }
  _setSpeed(value) { this._hass.callService('number', 'set_value', { entity_id: this._config.speed, value: Number(value) }); }
  _esc(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
}

class VevorFuelBurnerCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._render(); }
  set hass(hass) { this._hass = hass; this._render(); }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.addEventListener('value-changed', (event) => {
        event.stopPropagation();
        this._config = event.detail.value;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = this._config;
    this._form.schema = [
      { name: 'name', label: 'Card name', selector: { text: {} } },
      { name: 'power', label: 'Power entity', selector: { entity: {} } },
      { name: 'consumption', label: 'Current fuel consumption entity', selector: { entity: {} } },
      { name: 'fuel_remaining', label: 'Fuel remaining entity', selector: { entity: {} } },
      { name: 'combustion_temperature', label: 'Combustion temperature entity', selector: { entity: {} } },
      { name: 'speed', label: 'Speed entity', selector: { entity: { domain: 'number' } } },
    ];
  }
}

class ThermostatCard extends VevorBlynkCard {}
if (!customElements.get('thermostat-card')) customElements.define('thermostat-card', ThermostatCard);
if (!customElements.get('vevor-blynk-card')) customElements.define('vevor-blynk-card', VevorBlynkCard);
if (!customElements.get('vevor-blynk-card-editor')) customElements.define('vevor-blynk-card-editor', VevorBlynkCardEditor);
if (!customElements.get('vevor-fuel-burner-card')) customElements.define('vevor-fuel-burner-card', VevorFuelBurnerCard);
if (!customElements.get('vevor-fuel-burner-card-editor')) customElements.define('vevor-fuel-burner-card-editor', VevorFuelBurnerCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'thermostat-card', name: 'Thermostat', description: 'Temperature, target and heater controls.' });
window.customCards.push({ type: 'vevor-fuel-burner-card', name: 'Vevor fuel burner', description: 'Power, fuel consumption, fuel remaining and speed.' });
