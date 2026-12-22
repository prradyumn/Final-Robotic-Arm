import { saveFile } from './save.js';
// Evidence: every event is time-stamped, saved after each event, and exportable as one JSON file.
const KEY = 'vajrabahu-arm-v1';

export class Evidence {
  constructor() {
    const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } })();
    this.data = saved || { mission: 'vajrabahu-arm', grade: 9, student: '', started: new Date().toISOString(), screen: 's1', events: [], designLog: [], hints: {}, assisted: [] };
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {} }
  event(name, payload = {}, screen) {
    this.data.events.push({ t: new Date().toISOString(), screen: screen || this.data.screen, name, ...payload });
    this.save();
  }
  design(key, text, kind) { this.data.designLog.push({ t: new Date().toISOString(), key, text, kind }); this.save(); }
  hint(screen, tier) { this.data.hints[screen] = Math.max(this.data.hints[screen] || 0, tier); this.save(); }
  assisted(screen) { if (!this.data.assisted.includes(screen)) this.data.assisted.push(screen); this.save(); }
  setScreen(id) { this.data.screen = id; this.save(); }
  count(name) { return this.data.events.filter((e) => e.name === name).length; }
  export() {
    return saveFile(`vajrabahu-evidence-${(this.data.student || 'student').replace(/[^\w-]+/g, '_')}.json`, JSON.stringify(this.data, null, 2));
  }
  reset() { try { localStorage.removeItem(KEY); } catch {} location.reload(); }
}
