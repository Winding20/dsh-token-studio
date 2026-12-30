// Token Studio · 浏览器半边。
// 标题栏常驻徽标 + 侧栏总览 + 可持久化 DIY 设置。
const React = require('react')
const DEFAULTS = require('./shared/default-settings.json')
const { sumSessionTokenUsage } = require('./shared/token-metrics.cjs')
const { shouldSendBalanceAlert } = require('./shared/alert-policy.cjs')
const { translateText } = require('./shared/i18n.cjs')

const createElement = React.createElement
const { Fragment } = React
const { useState, useEffect, useMemo } = React

const PANEL_ID = 'token-studio'
const API_BASE = 'token-studio'
const VERSION = '0.2.0'

let openPanel = () => {}
let currentLanguage = 'zh'

const UNTRANSLATED_PROPS = new Set([
  'style', 'value', 'id', 'key', 'type', 'name', 'className', 'role', 'href', 'src',
  'htmlFor', 'checked', 'disabled', 'onClick', 'onChange', 'autoComplete', 'spellCheck',
  'min', 'max', 'step', 'tabIndex', 'target', 'rel', 'download', 'selected', 'multiple',
  'required', 'readOnly', 'rows', 'cols', 'accept', 'autoFocus', 'draggable',
])

function translateChild(child) {
  if (typeof child === 'string') return translateText(child, currentLanguage)
  if (Array.isArray(child)) return child.map(translateChild)
  return child
}

function translateProps(props) {
  if (!props || typeof props !== 'object') return props
  let changed = false
  const next = {}
  for (const [key, value] of Object.entries(props)) {
    if (key === 'options' && Array.isArray(value)) {
      const options = value.map((option) => Array.isArray(option)
        ? option.map((item) => typeof item === 'string' ? translateText(item, currentLanguage) : item)
        : option)
      if (JSON.stringify(options) !== JSON.stringify(value)) changed = true
      next[key] = options
      continue
    }
    if (!UNTRANSLATED_PROPS.has(key) && typeof value === 'string') {
      const translated = translateText(value, currentLanguage)
      if (translated !== value) changed = true
      next[key] = translated
      continue
    }
    next[key] = value
  }
  return changed ? next : props
}

function h(type, props, ...children) {
  if (currentLanguage !== 'en') return createElement(type, props, ...children)
  return createElement(type, translateProps(props), ...children.map(translateChild))
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------
function icon(name, size = 16) {
  const paths = {
    refresh: 'M20 11a8 8 0 1 0 2 5.2M20 4v7h-7',
    sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h7M15 18h5',
    coin: 'M12 3c3.9 0 7 2 7 4.5S15.9 12 12 12 5 10 5 7.5 8.1 3 12 3Zm0 0v9m0 0c0 2.5 3.1 4.5 7 4.5M5 16.5c0 2.5 3.1 4.5 7 4.5s7-2 7-4.5',
    alert: 'M12 4 3 20h18L12 4Zm0 6v5m0 2h.01',
    check: 'm5 12 4.5 4.5L19 7',
    spark: 'M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8m-7.2 7.2-2.8 2.8',
    settings: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0-5 1.1 2.1 2.4.5.8 2.3 1.8 1.6-1 2.2 1 2.2-1.8 1.6-.8 2.3-2.4.5L12 21l-1.1-2.1-2.4-.5-.8-2.3L5.9 14.5l1-2.2-1-2.2 1.8-1.6.8-2.3 2.4-.5L12 3Z',
    close: 'M6 6l12 12M18 6 6 18',
    chevron: 'm9 6 6 6-6 6',
  }
  return h('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
    style: { flex: 'none' },
  }, h('path', { d: paths[name] || paths.spark }))
}

function formatTokens(value) {
  const n = Number(value) || 0
  if (n < 1000) return String(n)
  if (n < 1e6) {
    const v = n / 1e3
    return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}K`
  }
  if (n < 1e9) {
    const v = n / 1e6
    return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}M`
  }
  return `${(n / 1e9).toFixed(2)}B`
}

function formatExact(value) {
  return Number(value || 0).toLocaleString('en-US')
}

function formatMoney(value, currency) {
  const n = Number(value)
  const amount = Number.isFinite(n) ? n.toFixed(2) : String(value ?? '—')
  if (currency === 'CNY') return `¥${amount}`
  if (currency === 'USD') return `$${amount}`
  return `${currency || ''} ${amount}`.trim()
}

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(currentLanguage === 'en' ? 'en-US' : 'zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function billedInput(usage) {
  if (!usage) return 0
  return (usage.uncachedInputTokens || 0) + (usage.cacheReadTokens || 0) + (usage.cacheWriteTokens || 0)
}

function totalTokens(usage) {
  return billedInput(usage) + (usage?.outputTokens || 0)
}

function cacheHitPercent(usage) {
  const denominator = billedInput(usage)
  if (!denominator) return null
  return Math.round((usage.cacheReadTokens / denominator) * 100)
}

function visibleWallets(balance, settings) {
  if (!balance?.wallets?.length) return []
  if (settings.currency === 'auto') return balance.wallets
  return balance.wallets.filter((wallet) => wallet.currency === settings.currency)
}

function balanceTone(wallets, settings) {
  if (!wallets.length) return 'muted'
  const values = wallets.map((wallet) => Number(wallet.totalBalance)).filter(Number.isFinite)
  if (!values.length) return 'muted'
  const lowest = Math.min(...values)
  if (lowest <= Number(settings.criticalBalanceThreshold || 0)) return 'critical'
  if (lowest <= Number(settings.lowBalanceThreshold || 0)) return 'low'
  return 'ok'
}

function paletteFor(settings, scheme) {
  const accent = settings?.accentColor || '#4f8cff'
  const dark = settings?.theme === 'dark' || (settings?.theme !== 'light' && scheme === 'dark')
  const p = dark
    ? {
        dark: true, accent, accentSoft: `${accent}26`, text: '#f3f4f6', muted: '#9ca3af', faint: '#6b7280',
        card: 'rgba(20,23,30,0.9)', soft: 'rgba(255,255,255,0.055)', border: 'rgba(255,255,255,0.11)',
        good: '#4ade80', warn: '#fbbf24', bad: '#f87171', bar: 'rgba(255,255,255,0.12)', track: 'rgba(255,255,255,0.08)',
      }
    : {
        dark: false, accent, accentSoft: `${accent}18`, text: '#0f172a', muted: '#64748b', faint: '#94a3b8',
        card: 'rgba(255,255,255,0.92)', soft: '#f5f8fc', border: '#dfe6ef',
        good: '#16a34a', warn: '#d97706', bad: '#dc2626', bar: '#e2e8f0', track: '#eef2f7',
      }
  return p
}

function toneColor(tone, p) {
  if (tone === 'critical') return p.bad
  if (tone === 'low') return p.warn
  if (tone === 'ok') return p.good
  return p.muted
}

function shouldWatchBalance(settings) {
  return Boolean(settings?.showBalance || settings?.notifyEnabled)
}

const ALERT_STORAGE_KEY = 'token-studio:balance-alert'

function readAlertState() {
  try {
    if (typeof localStorage === 'undefined') return null
    return JSON.parse(localStorage.getItem(ALERT_STORAGE_KEY) || 'null')
  } catch {
    return null
  }
}

function writeAlertState(state) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage can be unavailable in a private browser context.
  }
}

function maybeNotifyBalance(balance, settings) {
  if (!settings?.notifyEnabled) return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !balance) return
  const wallets = visibleWallets(balance, settings)
  const tone = balanceTone(wallets, settings)
  if (tone !== 'low' && tone !== 'critical') {
    const previous = readAlertState()
    if (previous && previous.tone !== 'ok') writeAlertState({ tone: 'ok', at: Date.now() })
    return
  }
  const now = Date.now()
  const cooldownMs = Math.max(5, Number(settings.notificationCooldownMinutes) || 360) * 60_000
  const previous = readAlertState()
  if (!shouldSendBalanceAlert({
    tone,
    lastTone: previous?.tone,
    lastAt: previous?.at,
    now,
    cooldownMs,
    settings,
  })) return
  const balanceText = wallets.map((wallet) => formatMoney(wallet.totalBalance, wallet.currency)).join(' / ')
  const threshold = tone === 'critical' ? settings.criticalBalanceThreshold : settings.lowBalanceThreshold
  const title = currentLanguage === 'en'
    ? (tone === 'critical' ? 'Token Studio: DeepSeek balance is critically low' : 'Token Studio: DeepSeek balance warning')
    : (tone === 'critical' ? 'Token Studio：DeepSeek 余额严重不足' : 'Token Studio：DeepSeek 余额提醒')
  const body = currentLanguage === 'en'
    ? `Current balance ${balanceText} is at or below the ${tone === 'critical' ? 'red alert' : 'yellow warning'} threshold (${threshold}). Please check your balance.`
    : `当前余额 ${balanceText}，已不高于${tone === 'critical' ? '红色' : '黄色'}阈值（${threshold}）。请及时检查余额。`
  try {
    const notification = new Notification(title, {
      body,
      tag: 'token-studio-balance',
      renotify: true,
    })
    notification.onclick = () => {
      try { window.focus() } catch {}
    }
  } catch {
    return
  }
  writeAlertState({ tone, at: now })
}

// ---------------------------------------------------------------------------
// 数据 store：设置 + 余额轮询 + 当前选择的会话
// ---------------------------------------------------------------------------
async function request(path, init) {
  let res
  try {
    res = await fetch(`${API_BASE}${path}`, init)
  } catch {
    throw Object.assign(new Error('无法连接 DSH 本地接口。'), { code: 'network' })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw Object.assign(new Error(data.message || `请求失败（HTTP ${res.status}）`), {
      code: data.code || 'http', status: res.status,
    })
  }
  return data
}

const store = {
  state: {
    settings: null,
    settingsLoaded: false,
    settingsError: null,
    keyInfo: null,
    balance: null,
    balanceError: null,
    balanceLoading: false,
    saving: false,
    keySaving: false,
    selectedSessionId: null,
    notificationPermission: 'default',
  },
  listeners: new Set(),
  timer: null,
  visibilityHandler: null,
  started: false,
  getSnapshot() { return this.state },
  subscribe(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  },
  set(patch) {
    this.state = { ...this.state, ...patch }
    currentLanguage = this.state.settings?.language === 'en' ? 'en' : 'zh'
    for (const listener of this.listeners) listener()
  },
  selectSession(sessionId) {
    this.set({ selectedSessionId: sessionId || null })
  },
  schedule() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const settings = this.state.settings
    if (!settings || !settings.autoRefresh || !shouldWatchBalance(settings)) return
    this.timer = setInterval(() => {
      if (settings.pauseWhenHidden && !settings.notifyEnabled && typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      this.refreshBalance(false)
    }, settings.refreshSeconds * 1000)
  },
  async loadSettings() {
    try {
      const data = await request('/api/settings')
      if (data.ok === false) throw new Error(data.message || '设置读取失败')
      this.set({
        settings: data.settings,
        keyInfo: data.keyInfo,
        settingsLoaded: true,
        settingsError: null,
      })
      this.schedule()
      if (shouldWatchBalance(data.settings) && data.keyInfo?.configured) this.refreshBalance(false)
    } catch (error) {
      this.set({
        settings: this.state.settings || { ...DEFAULTS },
        settingsLoaded: true,
        settingsError: error?.message || '设置读取失败',
      })
    }
  },
  async refreshBalance(force = false) {
    const settings = this.state.settings
    if (!settings || !shouldWatchBalance(settings)) return
    if (this.state.balanceLoading) return
    this.set({ balanceLoading: true })
    try {
      const data = await request(`/api/balance${force ? '?force=1' : ''}`)
      if (data.keyInfo) this.set({ keyInfo: data.keyInfo })
      if (data.ok === false) {
        const info = data.balance || {}
        throw Object.assign(new Error(info.message || data.message || '余额查询失败'), { code: info.code || data.code || 'balance' })
      }
      const balance = data.balance
      this.set({
        balance,
        balanceError: null,
        balanceLoading: false,
      })
      maybeNotifyBalance(balance, settings)
    } catch (error) {
      if (error?.code === 'no-key') this.set({ balance: null })
      this.set({ balanceError: error?.message || '余额查询失败', balanceLoading: false })
    }
  },
  async saveSettings(draft) {
    const previous = this.state.settings
    this.set({ saving: true, settingsError: null })
    try {
      const data = await request('/api/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(draft),
      })
      if (data.ok === false) throw new Error(data.message || '保存失败')
      this.set({
        settings: data.settings,
        keyInfo: data.keyInfo,
        saving: false,
        settingsLoaded: true,
        settingsError: null,
      })
      this.schedule()
      const credentialChanged = previous?.apiKeyRef !== data.settings.apiKeyRef || previous?.apiBaseUrl !== data.settings.apiBaseUrl
      if (credentialChanged) this.set({ balance: null })
      const nowWatching = shouldWatchBalance(data.settings)
      const wasWatching = shouldWatchBalance(previous)
      if (nowWatching && (!wasWatching || credentialChanged)) {
        this.refreshBalance(true)
      } else if (data.settings.notifyEnabled && this.state.balance) {
        maybeNotifyBalance(this.state.balance, data.settings)
      }
      return data.settings
    } catch (error) {
      this.set({ saving: false, settingsError: error?.message || '保存失败' })
      throw error
    }
  },
  async setKey(value) {
    this.set({ keySaving: true, settingsError: null })
    try {
      const data = await request('/api/key', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'set', value }),
      })
      if (data.ok === false) throw new Error(data.message || '保存 API Key 失败')
      this.set({ keyInfo: data.keyInfo, keySaving: false, balance: null, balanceError: null })
      if (shouldWatchBalance(this.state.settings)) await this.refreshBalance(true)
    } catch (error) {
      this.set({ keySaving: false, settingsError: error?.message || '保存 API Key 失败' })
      throw error
    }
  },
  async clearKey() {
    this.set({ keySaving: true, settingsError: null })
    try {
      const data = await request('/api/key', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'unset' }),
      })
      if (data.ok === false) throw new Error(data.message || '清除 API Key 失败')
      this.set({ keyInfo: data.keyInfo, keySaving: false, balance: null, balanceError: null })
    } catch (error) {
      this.set({ keySaving: false, settingsError: error?.message || '清除 API Key 失败' })
      throw error
    }
  },
  async ensureNotificationPermission() {
    if (typeof Notification === 'undefined') {
      this.set({ notificationPermission: 'unsupported' })
      return 'unsupported'
    }
    if (Notification.permission === 'granted' || Notification.permission === 'denied') {
      this.set({ notificationPermission: Notification.permission })
      if (Notification.permission === 'granted' && this.state.balance) {
        maybeNotifyBalance(this.state.balance, this.state.settings)
      }
      return Notification.permission
    }
    try {
      const permission = await Notification.requestPermission()
      this.set({ notificationPermission: permission })
      if (permission === 'granted' && this.state.balance) {
        maybeNotifyBalance(this.state.balance, this.state.settings)
      }
      return permission
    } catch {
      this.set({ notificationPermission: Notification.permission || 'default' })
      return this.state.notificationPermission
    }
  },
  start() {
    if (this.started) return
    this.started = true
    if (typeof Notification === 'undefined') this.set({ notificationPermission: 'unsupported' })
    else this.set({ notificationPermission: Notification.permission })
    this.loadSettings()
    if (typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (document.visibilityState !== 'visible') return
        if (this.state.settings?.autoRefresh && shouldWatchBalance(this.state.settings)) this.refreshBalance(false)
      }
      document.addEventListener('visibilitychange', this.visibilityHandler)
    }
  },
  stop() {
    this.started = false
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler)
    }
    this.visibilityHandler = null
  },
}

function useStore() {
  const [snapshot, setSnapshot] = useState(() => store.getSnapshot())
  useEffect(() => {
    const off = store.subscribe(() => setSnapshot(store.getSnapshot()))
    setSnapshot(store.getSnapshot())
    return off
  }, [])
  return snapshot
}

// ---------------------------------------------------------------------------
// 标题栏徽标
// ---------------------------------------------------------------------------
function HeaderBadge({ sessionId, useProjection, useTheme }) {
  const state = useStore()
  const usage = useProjection('tokenUsage')
  const scheme = useTheme((snapshot) => snapshot.active?.colorScheme)
  const settings = state.settings || DEFAULTS
  if (!settings.showHeader) return null
  const p = paletteFor(settings, scheme)
  const tokens = totalTokens(usage)
  const wallets = visibleWallets(state.balance, settings)
  const balanceAvailable = Boolean(state.balance && wallets.length)
  const keyConfigured = Boolean(state.keyInfo?.configured)
  const tokenAvailable = Boolean(usage)
  const showBalancePart = settings.showBalance && (settings.headerContent === 'balance' || settings.headerContent === 'both')
  const showTokenPart = settings.showTokens && (settings.headerContent === 'tokens' || settings.headerContent === 'both') && tokenAvailable && tokens > 0
  const balanceText = balanceAvailable
    ? (settings.maskBalance ? '••••' : wallets.map((wallet) => formatMoney(wallet.totalBalance, wallet.currency)).join(' / '))
    : !keyConfigured ? '未配置' : state.balanceError ? '查询失败' : '查询中'
  const tokenText = tokenAvailable ? formatTokens(tokens) : '0'
  if (!showBalancePart && !showTokenPart && !(keyConfigured && settings.showBalance)) return null
  const parts = []
  if (showBalancePart && (balanceAvailable || keyConfigured)) {
    parts.push({ key: 'balance', node: settings.headerCompact ? balanceText : `余额 ${balanceText}` })
  }
  if (showTokenPart) {
    parts.push({ key: 'tokens', node: settings.headerCompact ? tokenText : `会话 ${tokenText} tok` })
  }
  if (!parts.length) return null
  const tone = showBalancePart ? balanceTone(wallets, settings) : 'muted'
  const dotColor = state.balanceLoading && showBalancePart ? p.faint : showBalancePart && state.balanceError ? p.bad : toneColor(tone, p)
  return h('button', {
    type: 'button',
    style: {
      display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px',
      border: `1px solid ${p.border}`, borderRadius: 999, background: p.dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.55)',
      color: p.text, cursor: 'pointer', fontSize: 12, fontWeight: 650, fontVariantNumeric: 'tabular-nums',
      whiteSpace: 'nowrap', boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
    },
    title: '点击打开 Token Studio 面板',
    'aria-label': 'Token Studio 余额与 Token 用量',
    onClick: () => {
      store.selectSession(sessionId)
      try { openPanel() } catch (error) { console.error('[token-studio] 打开面板失败', error) }
    },
  },
  h('span', { style: { width: 7, height: 7, borderRadius: 999, background: dotColor, flex: 'none' } }),
  parts.map((part, index) => h(Fragment, { key: part.key },
    index > 0 ? h('span', { style: { color: p.faint, fontSize: 11 } }, '·') : null,
    h('span', null, part.node))))
}

// ---------------------------------------------------------------------------
// 小组件
// ---------------------------------------------------------------------------
function Card({ children, p, style }) {
  return h('div', { style: { background: p.card, border: `1px solid ${p.border}`, borderRadius: 16, padding: 16, ...style } }, children)
}

function SectionTitle({ children, p, hint }) {
  return h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 } },
    h('div', { style: { fontWeight: 800, fontSize: 14, color: p.text } }, children),
    hint ? h('div', { style: { color: p.muted, fontSize: 11.5 } }, hint) : null)
}

function Pill({ children, color, p }) {
  return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 7px', borderRadius: 999, background: color ? `${color}18` : p.soft, color: color || p.muted, fontSize: 11, fontWeight: 650 } }, children)
}

function Button({ children, onClick, disabled, tone = 'ghost', p, title, style }) {
  const primary = tone === 'primary'
  return h('button', {
    type: 'button', onClick, disabled, title,
    style: {
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
      minHeight: 30, padding: '0 11px', borderRadius: 9, cursor: disabled ? 'default' : 'pointer',
      border: `1px solid ${primary ? p.accent : p.border}`,
      background: primary ? p.accent : p.dark ? 'rgba(255,255,255,0.04)' : '#fff',
      color: primary ? '#fff' : p.text, fontSize: 12, fontWeight: 700, opacity: disabled ? 0.55 : 1,
      ...style,
    },
  }, children)
}

function Toggle({ checked, onChange, label, hint, p }) {
  return h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '8px 0' } },
    h('div', { style: { minWidth: 0 } },
      h('div', { style: { color: p.text, fontSize: 13 } }, label),
      hint ? h('div', { style: { color: p.muted, fontSize: 11.5, lineHeight: 1.6, marginTop: 2 } }, hint) : null),
    h('button', {
      type: 'button', role: 'switch', 'aria-checked': checked, 'aria-label': label,
      onClick: () => onChange(!checked),
      style: {
        width: 38, height: 22, borderRadius: 999, border: 'none', padding: 2, flex: 'none',
        background: checked ? p.accent : p.dark ? 'rgba(255,255,255,0.18)' : '#cbd5e1', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: checked ? 'flex-end' : 'flex-start',
        transition: 'background .15s',
      },
    }, h('span', { style: { width: 18, height: 18, borderRadius: 999, background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.2)' } })))
}

function Field({ label, hint, children, p }) {
  return h('label', { style: { display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 } },
    h('span', { style: { color: p.text, fontSize: 12.5, fontWeight: 650 } }, label),
    children,
    hint ? h('span', { style: { color: p.muted, fontSize: 11.5, lineHeight: 1.6 } }, hint) : null)
}

function inputStyle(p) {
  return {
    width: '100%', boxSizing: 'border-box', height: 32, borderRadius: 9, border: `1px solid ${p.border}`,
    background: p.dark ? 'rgba(255,255,255,0.04)' : '#fff', color: p.text, padding: '0 9px',
    fontSize: 12.5, fontFamily: 'inherit', outline: 'none',
  }
}

function TextInput({ value, onChange, placeholder, p, type = 'text', autoComplete = 'off' }) {
  return h('input', { value, type, placeholder, autoComplete, spellCheck: false, onChange: (event) => onChange(event.target.value), style: inputStyle(p) })
}

function NumberInput({ value, onChange, min, max, step = 1, p, suffix }) {
  return h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
    h('input', {
      type: 'number', value, min, max, step, onChange: (event) => { const next = Number(event.target.value); if (Number.isFinite(next)) onChange(next) },
      style: { ...inputStyle(p), flex: 1 },
    }),
    suffix ? h('span', { style: { color: p.muted, fontSize: 12, whiteSpace: 'nowrap' } }, suffix) : null)
}

function Select({ value, onChange, options, p }) {
  return h('select', { value, onChange: (event) => onChange(event.target.value), style: inputStyle(p) },
    options.map(([value, label]) => h('option', { key: value, value }, label)))
}

function Divider({ p }) {
  return h('div', { style: { height: 1, background: p.border, margin: '8px 0' } })
}

function PresetButton({ children, onClick, p }) {
  return h('button', {
    type: 'button', onClick,
    style: {
      border: `1px solid ${p.border}`, background: p.soft, color: p.text, borderRadius: 9,
      height: 30, padding: '0 10px', cursor: 'pointer', fontSize: 12, fontWeight: 650,
    },
  }, children)
}

// ---------------------------------------------------------------------------
// 总览
// ---------------------------------------------------------------------------
function BalanceCard({ state, settings, p, onSettings }) {
  const balance = state.balance
  const wallets = visibleWallets(balance, settings)
  const configured = state.keyInfo?.configured
  const tone = balanceTone(wallets, settings)
  const color = toneColor(tone, p)
  return h(Card, { p },
    h(SectionTitle, { p, hint: 'DeepSeek 官方 /user/balance' }, 'DeepSeek 余额'),
    !configured && !state.keyInfo
      ? h('div', { style: { color: p.muted, fontSize: 12.5 } }, '正在读取 API Key 状态…')
      : !configured
        ? h('div', null,
          h('div', { style: { color: p.muted, fontSize: 12.5, lineHeight: 1.75, marginBottom: 10 } },
            `还没有可用的 API Key。默认从 DSH 凭据读取 ${state.settings?.apiKeyRef || 'DEEPSEEK_API_KEY'}。`),
          h(Button, { p, tone: 'primary', onClick: onSettings }, '去配置 API Key'))
        : !balance && !state.balanceError
          ? h('div', { style: { color: p.muted, fontSize: 12.5 } }, '正在查询余额…')
          : h('div', null,
            state.balanceError ? h('div', {
              style: { display: 'flex', gap: 7, alignItems: 'flex-start', padding: '8px 10px', borderRadius: 10, background: `${p.bad}12`, color: p.bad, fontSize: 12, lineHeight: 1.6, marginBottom: 10 },
            }, icon('alert', 15), h('span', null, state.balanceError)) : null,
            !wallets.length
              ? h('div', { style: { color: p.muted, fontSize: 12.5, lineHeight: 1.7 } }, '该币种暂无余额数据。')
              : wallets.map((wallet) => h('div', { key: wallet.currency, style: { padding: '2px 0 12px' } },
                h('div', { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: 7 } },
                    h('span', { style: { width: 8, height: 8, borderRadius: 999, background: color } }),
                    h('span', { style: { color: p.muted, fontSize: 12, fontWeight: 650 } }, wallet.currency === 'CNY' ? '人民币' : wallet.currency === 'USD' ? '美元' : wallet.currency)),
                  h('div', { style: { color: p.text, fontSize: 30, fontWeight: 850, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' } },
                    settings.maskBalance ? '••••' : formatMoney(wallet.totalBalance, wallet.currency))),
                settings.showToppedUp || settings.showGranted
                  ? h('div', { style: { display: 'grid', gap: 5, marginTop: 6 } },
                    settings.showToppedUp ? h('div', { style: { display: 'flex', justifyContent: 'space-between', color: p.muted, fontSize: 12 } },
                      h('span', null, '充值余额'), h('span', { style: { color: p.text, fontVariantNumeric: 'tabular-nums' } }, settings.maskBalance ? '••••' : formatMoney(wallet.toppedUpBalance, wallet.currency))) : null,
                    settings.showGranted ? h('div', { style: { display: 'flex', justifyContent: 'space-between', color: p.muted, fontSize: 12 } },
                      h('span', null, '赠送余额'), h('span', { style: { color: p.text, fontVariantNumeric: 'tabular-nums' } }, settings.maskBalance ? '••••' : formatMoney(wallet.grantedBalance, wallet.currency))) : null,
                  ) : null,
              )),
            h(Divider, { p }),
            h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' } },
              h('div', { style: { color: p.muted, fontSize: 11.5, lineHeight: 1.7 } },
                balance?.isAvailable === false ? h('span', { style: { color: p.bad } }, 'API Key 当前不可用；') : null,
                balance?.source ? `Key 来源：${balance.source} · ` : '',
                settings.showUpdatedAt ? `更新：${formatTime(balance?.fetchedAt)}` : '余额实时面板'),
              h('div', { style: { display: 'flex', gap: 6 } },
                h(Button, { p, onClick: () => store.refreshBalance(true), disabled: state.balanceLoading, title: '立即强制查询余额' },
                  icon('refresh', 14), state.balanceLoading ? '查询中' : '刷新')))
          ),
    h('div', { style: { color: p.faint, fontSize: 11, marginTop: 10 } }, '余额请求只读取账户余额，不调用模型，不消耗 token。'))
}

function TokenBar({ usage, p, accent }) {
  const total = totalTokens(usage)
  if (!total) return null
  const segments = [
    { label: '输入', value: usage.uncachedInputTokens || 0, color: p.faint },
    { label: '缓存', value: usage.cacheReadTokens || 0, color: p.good },
    { label: '缓存写', value: usage.cacheWriteTokens || 0, color: '#8b5cf6' },
    { label: '输出', value: usage.outputTokens || 0, color: accent },
  ].filter((segment) => segment.value > 0)
  return h('div', null,
    h('div', { style: { height: 9, borderRadius: 999, overflow: 'hidden', display: 'flex', background: p.track, marginBottom: 7 } },
      segments.map((segment) => h('span', { key: segment.label, style: { width: `${(segment.value / total) * 100}%`, background: segment.color } }))),
    h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px 12px', color: p.muted, fontSize: 11 } },
      segments.map((segment) => h('span', { key: segment.label, style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
        h('span', { style: { width: 6, height: 6, borderRadius: 999, background: segment.color } }), segment.label))))
}

function TokenCard({ state, settings, p, usage, summary, contextPressure, sessionId }) {
  const total = totalTokens(usage)
  const input = billedInput(usage)
  const hit = cacheHitPercent(usage)
  const title = summary?.displayTitle || summary?.title || sessionId || '未命名会话'
  const contextWindow = contextPressure?.contextWindow
  const contextTokens = contextPressure?.projectedTokens ?? contextPressure?.pressureTokens
  return h(Card, { p },
    h(SectionTitle, { p, hint: '当前会话，实时更新' }, '会话 Token'),
    settings.showSessionTitle
      ? h('div', { style: { color: p.muted, fontSize: 12, margin: '-4px 0 10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, title: title }, title)
      : null,
    !sessionId
      ? h('div', { style: { color: p.muted, fontSize: 12.5, lineHeight: 1.7 } }, '打开一个会话后显示 Token 统计。')
      : !usage
        ? h('div', { style: { color: p.muted, fontSize: 12.5, lineHeight: 1.7 } }, '本会话还没有 token usage 记录。')
        : h('div', null,
          h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 } },
            h('span', { style: { color: p.text, fontSize: 30, fontWeight: 850, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' } }, formatTokens(total)),
            h('span', { style: { color: p.muted, fontSize: 12 } }, 'tokens')),
          h(TokenBar, { usage, p, accent: p.accent }),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px 14px', marginTop: 12 } },
            settings.tokenBreakdown === 'all' ? h(Fragment, null,
              h('div', { style: { color: p.muted, fontSize: 12 } }, '未缓存输入 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.uncachedInputTokens))),
              h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存读取 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.cacheReadTokens))),
              h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存写入 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.cacheWriteTokens))),
              h('div', { style: { color: p.muted, fontSize: 12 } }, '输出 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.outputTokens)))) : null,
            settings.tokenBreakdown === 'io' ? h(Fragment, null,
              h('div', { style: { color: p.muted, fontSize: 12 } }, '输入合计 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(input))),
              h('div', { style: { color: p.muted, fontSize: 12 } }, '输出 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.outputTokens)))) : null,
            settings.showCacheHit && hit !== null ? h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存命中率 ', h('b', { style: { color: p.good, fontWeight: 750 } }, `${hit}%`)) : null,
            settings.showCacheHit && hit === null ? h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存命中率 ', h('b', { style: { color: p.text, fontWeight: 700 } }, '—')) : null),
          settings.showContext && contextPressure ? h('div', { style: { marginTop: 10, paddingTop: 10, borderTop: `1px solid ${p.border}`, color: p.muted, fontSize: 12, lineHeight: 1.6 } },
            '上下文 ',
            h('b', { style: { color: p.text } }, contextWindow ? `${formatTokens(contextTokens || 0)} / ${formatTokens(contextWindow)}` : formatTokens(contextTokens || 0)),
            contextWindow ? ` (${Math.min(100, Math.round(((contextTokens || 0) / contextWindow) * 100))}%)` : '',
            h('div', { style: { height: 6, background: p.track, borderRadius: 999, overflow: 'hidden', marginTop: 6 } },
              h('span', { style: { display: 'block', height: '100%', width: `${contextWindow ? Math.min(100, Math.round(((contextTokens || 0) / contextWindow) * 100)) : 0}%`, background: p.accent } }))) : null),
    h('div', { style: { color: p.faint, fontSize: 11, marginTop: 10 } }, '数据来自 DSH 会话投影 tokenUsage；单位是 token，不是费用。'))
}

function HistoryCard({ settings, p, history }) {
  const count = history.sessionCount
  const usage = history.usage
  const total = totalTokens(usage)
  const input = billedInput(usage)
  const hit = cacheHitPercent(usage)
  return h(Card, { p, style: { marginTop: 12 } },
    h(SectionTitle, { p, hint: '全部会话累计（含当前与子会话）' }, '历史会话'),
    h('div', { style: { color: p.muted, fontSize: 12, lineHeight: 1.7, marginBottom: 6 } },
      count ? `已统计 ${count} 个有 Token 数据的会话。` : '还没有可统计的会话 Token 数据。'),
    h('div', { style: { fontSize: 11.5, color: p.muted, lineHeight: 1.7, marginTop: 6 } },
      '数据来自 DSH 会话列表摘要与已打开会话的 tokenUsage 投影；同一会话只计一次。'),
    total ? h('div', null,
      h('div', { style: { marginTop: 10, marginBottom: 8, display: 'flex', alignItems: 'baseline', gap: 8 } },
        h('span', { style: { color: p.text, fontSize: 26, fontWeight: 850, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' } }, formatTokens(total)),
        h('span', { style: { color: p.muted, fontSize: 12 } }, 'tokens')),
      h(TokenBar, { usage, p, accent: p.accent }),
      h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px 14px', marginTop: 12 } },
        settings.tokenBreakdown === 'all' ? h(Fragment, null,
          h('div', { style: { color: p.muted, fontSize: 12 } }, '未缓存输入 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.uncachedInputTokens))),
          h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存读取 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.cacheReadTokens))),
          h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存写入 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.cacheWriteTokens))),
          h('div', { style: { color: p.muted, fontSize: 12 } }, '输出 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.outputTokens)))) : null,
        settings.tokenBreakdown === 'io' ? h(Fragment, null,
          h('div', { style: { color: p.muted, fontSize: 12 } }, '输入合计 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(input))),
          h('div', { style: { color: p.muted, fontSize: 12 } }, '输出 ', h('b', { style: { color: p.text, fontWeight: 700 } }, formatTokens(usage.outputTokens)))) : null,
        settings.showCacheHit && hit !== null ? h('div', { style: { color: p.muted, fontSize: 12 } }, '缓存命中率 ', h('b', { style: { color: p.good, fontWeight: 750 } }, `${hit}%`)) : null)) : null)
}

function Overview({ state, settings, p, usage, history, summary, contextPressure, sessionId, onSettings }) {
  const alertWallets = visibleWallets(state.balance, settings)
  const alertTone = balanceTone(alertWallets, settings)
  const showBalanceAlert = Boolean(settings.notifyEnabled && alertWallets.length && (alertTone === 'low' || alertTone === 'critical'))
  return h('div', null,
    showBalanceAlert ? h('div', {
      style: { display: 'flex', gap: 8, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12, background: `${alertTone === 'critical' ? p.bad : p.warn}12`, color: alertTone === 'critical' ? p.bad : p.warn, fontSize: 12, lineHeight: 1.65, marginBottom: 12 },
    }, icon('alert', 15), h('div', null,
      alertTone === 'critical' ? 'DeepSeek 余额已不高于红色告警阈值。' : 'DeepSeek 余额已不高于黄色提醒阈值。',
      h('span', { style: { color: p.muted, marginLeft: 6 } },
        `当前 ${alertWallets.map((wallet) => formatMoney(wallet.totalBalance, wallet.currency)).join(' / ')}`))) : null,
    state.keyInfo && !state.keyInfo.configured ? h('div', {
      style: { display: 'flex', gap: 8, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12, background: `${p.warn}12`, color: p.warn, fontSize: 12, lineHeight: 1.65, marginBottom: 12 },
    }, icon('alert', 15), h('div', null,
      `还没有配置 ${state.settings?.apiKeyRef || 'DEEPSEEK_API_KEY'}。`,
      h('button', { type: 'button', onClick: onSettings, style: { border: 'none', background: 'transparent', color: p.accent, cursor: 'pointer', padding: '0 4px', font: 'inherit', fontWeight: 700 } }, '配置 API Key'))) : null,
    state.settingsError ? h('div', { style: { color: p.bad, fontSize: 12, marginBottom: 10 } }, state.settingsError) : null,
    !settings.showBalance && !settings.showTokens
      ? h(Card, { p }, h('div', { style: { color: p.muted, fontSize: 12.5, lineHeight: 1.7 } }, '余额卡片和 Token 卡片都被关闭了。打开「DIY 设置」可以重新显示。'))
      : h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 12, alignItems: 'start' } },
        settings.showBalance ? h(BalanceCard, { state, settings, p, onSettings }) : null,
        settings.showTokens ? h(TokenCard, { state, settings, p, usage, summary, contextPressure, sessionId }) : null),
    settings.showTokens && settings.showHistory ? h(HistoryCard, { settings, p, history }) : null,
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, color: p.faint, fontSize: 11, marginTop: 14, lineHeight: 1.7 } },
      icon('spark', 13),
      'Token Studio 的监控数据只读：不调用模型、不写入会话、不发送遥测。'))
}

// ---------------------------------------------------------------------------
// DIY 设置
// ---------------------------------------------------------------------------
const PRESETS = {
  minimal: {
    showHeader: true, headerContent: 'both', headerCompact: true, showBalance: true, showTokens: true,
    showHistory: false, showGranted: false, showToppedUp: false, showCacheHit: false, showContext: false,
    showSessionTitle: false, showUpdatedAt: false, tokenBreakdown: 'simple', density: 'compact',
  },
  standard: {
    showHeader: true, headerContent: 'both', headerCompact: true, showBalance: true, showTokens: true,
    showHistory: true, showGranted: true, showToppedUp: true, showCacheHit: true, showContext: false,
    showSessionTitle: true, showUpdatedAt: true, tokenBreakdown: 'all', density: 'comfortable',
  },
  analytics: {
    showHeader: true, headerContent: 'both', headerCompact: false, showBalance: true, showTokens: true,
    showHistory: true, showGranted: true, showToppedUp: true, showCacheHit: true, showContext: true,
    showSessionTitle: true, showUpdatedAt: true, tokenBreakdown: 'all', density: 'comfortable',
  },
}

function SettingsPanel({ state, settings, p, draft, setDraft, onTab }) {
  const [keyInput, setKeyInput] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const keyInfo = state.keyInfo
  const notificationPermission = state.notificationPermission || 'default'
  const notificationPermissionLabel = notificationPermission === 'granted'
    ? '已授权'
    : notificationPermission === 'denied'
      ? '已拒绝'
      : notificationPermission === 'unsupported'
        ? '当前环境不支持'
        : '未授权'
  const credentialsAvailable = keyInfo?.credentialsAvailable !== false
  const keyRefPending = draft.apiKeyRef !== state.settings?.apiKeyRef
  const dirty = JSON.stringify(draft) !== JSON.stringify(state.settings)
  const update = (key, value) => setDraft({ ...draft, [key]: value })
  const save = async () => {
    setStatus(''); setError('')
    if (draft.notifyEnabled) void store.ensureNotificationPermission()
    try {
      await store.saveSettings(draft)
      setStatus('设置已保存')
    } catch (e) {
      setError(e?.message || '保存失败')
    }
  }
  const reset = async () => {
    if (typeof window !== 'undefined' && !window.confirm(translateText('恢复所有 Token Studio 设置到默认值？API Key 不会被删除。', currentLanguage))) return
    setStatus(''); setError('')
    try {
      await store.saveSettings({ ...DEFAULTS })
      setStatus('已恢复默认设置')
    } catch (e) {
      setError(e?.message || '恢复失败')
    }
  }
  const applyPreset = (name) => {
    setDraft({ ...draft, ...PRESETS[name] })
    setStatus(`已套用「${name === 'minimal' ? '极简' : name === 'analytics' ? '数据控' : '标准'}」预设，记得点保存`)
  }
  const saveKey = async () => {
    if (!keyInput.trim()) return setError('API Key 不能为空')
    setStatus(''); setError('')
    try {
      await store.setKey(keyInput.trim())
      setKeyInput('')
      setStatus('API Key 已保存到 DSH 凭据库')
    } catch (e) {
      setError(e?.message || '保存 API Key 失败')
    }
  }
  const clearKey = async () => {
    if (typeof window !== 'undefined' && !window.confirm(translateText('清除当前凭据中的 API Key？', currentLanguage))) return
    setStatus(''); setError('')
    try {
      await store.clearKey()
      setStatus('API Key 已清除')
    } catch (e) {
      setError(e?.message || '清除 API Key 失败')
    }
  }
  const section = (title, children, hint) => h('div', { style: { marginBottom: 18 } },
    h('div', { style: { fontWeight: 800, fontSize: 13.5, color: p.text, marginBottom: 2 } }, title),
    hint ? h('div', { style: { fontSize: 11.5, color: p.muted, lineHeight: 1.6, marginBottom: 6 } }, hint) : null,
    children)

  return h('div', null,
    h(Card, { p, style: { marginBottom: 12 } },
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' } },
        h('div', null,
          h('div', { style: { fontWeight: 800, fontSize: 14 } }, 'DIY 设置'),
          h('div', { style: { color: p.muted, fontSize: 11.5, marginTop: 2 } }, dirty ? '有未保存修改' : '已与本地设置同步')),
        h('div', { style: { display: 'flex', gap: 7, flexWrap: 'wrap' } },
          h(Button, { p, onClick: reset, disabled: state.saving }, '恢复默认'),
          h(Button, { p, tone: 'primary', onClick: save, disabled: state.saving || !dirty }, state.saving ? '保存中…' : '保存设置')))),
    status ? h('div', { style: { color: p.good, fontSize: 12, margin: '2px 2px 10px' } }, status) : null,
    error || state.settingsError ? h('div', { style: { color: p.bad, fontSize: 12, margin: '2px 2px 10px', lineHeight: 1.6 } }, error || state.settingsError) : null,

    h(Card, { p, style: { marginBottom: 12 } },
      section('01 · API Key 与调用设置',
        h('div', { style: { display: 'grid', gap: 10 } },
          h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 } },
            h(Pill, { p, color: keyInfo?.configured ? p.good : p.warn }, keyInfo?.configured ? '已配置' : '未配置'),
            keyInfo?.source ? h('span', { style: { color: p.muted } }, `来源：${keyInfo.source}`) : null,
            h('span', { style: { color: p.muted } }, `凭据名：${state.settings?.apiKeyRef || 'DEEPSEEK_API_KEY'}`)),
          h('div', { style: { display: 'flex', gap: 7, flexWrap: 'wrap' } },
            h('div', { style: { flex: '1 1 210px' } },
              h('input', {
                value: keyInput, type: 'password', autoComplete: 'new-password', spellCheck: false,
                placeholder: keyInfo?.configured ? '输入新 Key 可替换；当前值不会显示' : 'sk-...',
                onChange: (event) => setKeyInput(event.target.value),
                style: { ...inputStyle(p), fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace' },
              })),
            h(Button, { p, tone: 'primary', onClick: saveKey, disabled: state.keySaving || !credentialsAvailable || !keyInput.trim() || keyRefPending }, state.keySaving ? '保存中…' : '保存 Key'),
            h(Button, { p, onClick: clearKey, disabled: state.keySaving || !keyInfo?.configured || !credentialsAvailable || keyRefPending }, '清除 Key')),
          keyRefPending ? h('div', { style: { color: p.warn, fontSize: 11.5, lineHeight: 1.7 } }, '凭据名改了还没保存：请先点「保存设置」，再保存或清除 Key。') : null,
          h('div', { style: { color: p.muted, fontSize: 11.5, lineHeight: 1.7 } },
            credentialsAvailable
              ? `Key 只写入 DSH 凭据库，浏览器与设置文件都拿不到它。修改 ${state.settings?.apiKeyRef || 'DEEPSEEK_API_KEY'} 可能影响正在使用它的模型路由。`
              : '当前 DSH 没有可用凭据服务；可改用环境变量，插件仍会尝试读取。'),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 } },
            h(Field, { p, label: 'API Key 凭据名', hint: '默认 DEEPSEEK_API_KEY；也可换成你自己的变量名。' },
              h(TextInput, { p, value: draft.apiKeyRef, onChange: (value) => update('apiKeyRef', value), placeholder: 'DEEPSEEK_API_KEY' })),
            h(Field, { p, label: 'API Base URL', hint: '默认官方地址；只改余额接口地址，不会改模型路由。' },
              h(TextInput, { p, value: draft.apiBaseUrl, onChange: (value) => update('apiBaseUrl', value), placeholder: 'https://api.deepseek.com' })))),
      '在 DSH 已有 DEEPSEEK_API_KEY 时，通常不需要再填；插件会优先读取凭据库。')),

    h(Card, { p, style: { marginBottom: 12 } },
      section('02 · 快速风格',
        h('div', { style: { display: 'flex', gap: 7, flexWrap: 'wrap' } },
          h(PresetButton, { p, onClick: () => applyPreset('minimal') }, '极简'),
          h(PresetButton, { p, onClick: () => applyPreset('standard') }, '标准'),
          h(PresetButton, { p, onClick: () => applyPreset('analytics') }, '数据控')),
        '只改显示项，不碰 API Key、地址、阈值、主题和刷新策略。')),

    h(Card, { p, style: { marginBottom: 12 } },
      section('03 · 显示什么',
        h('div', { style: { display: 'grid', gap: 10 } },
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 } },
            h(Field, { p, label: '侧栏标题', hint: '留空使用 Token Studio。' },
              h(TextInput, { p, value: draft.customTitle, onChange: (value) => update('customTitle', value), placeholder: 'Token Studio' })),
            h(Field, { p, label: '标题栏徽标' },
              h(Select, { p, value: draft.headerContent, onChange: (value) => update('headerContent', value), options: [['both', '余额 + Token'], ['balance', '只显示余额'], ['tokens', '只显示 Token']] })),
            h(Field, { p, label: 'Token 拆分方式' },
              h(Select, { p, value: draft.tokenBreakdown, onChange: (value) => update('tokenBreakdown', value), options: [['all', '全部 4 段'], ['io', '只有输入 / 输出'], ['simple', '只显示合计']] })),
            h(Field, { p, label: '密度' },
              h(Select, { p, value: draft.density, onChange: (value) => update('density', value), options: [['comfortable', '舒适'], ['compact', '紧凑']] }))),
          h(Toggle, { p, label: '显示标题栏徽标', hint: '关闭后仍可通过侧栏打开面板。', checked: draft.showHeader, onChange: (value) => update('showHeader', value) }),
          h(Toggle, { p, label: '标题栏紧凑模式', hint: '只显示数字，例如 ¥4.88 · 159M。', checked: draft.headerCompact, onChange: (value) => update('headerCompact', value) }),
          h(Toggle, { p, label: '显示余额卡片', hint: '关闭后不显示余额；若同时关闭浏览器通知，则也不再查询余额。', checked: draft.showBalance, onChange: (value) => update('showBalance', value) }),
          h(Toggle, { p, label: '显示 Token 卡片', hint: '仍会实时接收当前会话的 token 投影。', checked: draft.showTokens, onChange: (value) => update('showTokens', value) }),
          h(Toggle, { p, label: '显示历史会话汇总', hint: '汇总所有会话的 tokenUsage；含当前会话与子会话，同一会话只计一次。', checked: draft.showHistory, onChange: (value) => update('showHistory', value) }),
          h(Toggle, { p, label: '显示充值 / 赠送拆分', hint: '关闭后只显示总余额。', checked: draft.showGranted || draft.showToppedUp, onChange: (value) => setDraft({ ...draft, showGranted: value, showToppedUp: value }) }),
          h(Toggle, { p, label: '显示缓存命中率', checked: draft.showCacheHit, onChange: (value) => update('showCacheHit', value) }),
          h(Toggle, { p, label: '显示上下文占用', hint: '读取 DSH contextPressure 投影。', checked: draft.showContext, onChange: (value) => update('showContext', value) }),
          h(Toggle, { p, label: '显示会话标题', checked: draft.showSessionTitle, onChange: (value) => update('showSessionTitle', value) }),
          h(Toggle, { p, label: '显示更新时间', checked: draft.showUpdatedAt, onChange: (value) => update('showUpdatedAt', value) }),
          h(Toggle, { p, label: '隐藏金额（隐私遮罩）', hint: '金额显示为 ••••，仍保留状态颜色。', checked: draft.maskBalance, onChange: (value) => update('maskBalance', value) })),
      '这些都是纯显示选项，修改后可以立即在总览看到效果。')),

    h(Card, { p, style: { marginBottom: 12 } },
      section('04 · 刷新与提醒',
        h('div', { style: { display: 'grid', gap: 10 } },
          h(Toggle, { p, label: '自动刷新余额', checked: draft.autoRefresh, onChange: (value) => update('autoRefresh', value) }),
          h(Toggle, { p, label: '页面隐藏时暂停余额请求', hint: '启用浏览器通知时会继续检查余额，以便发送提醒。', checked: draft.pauseWhenHidden, onChange: (value) => update('pauseWhenHidden', value) }),
          h(Toggle, { p, label: '启用浏览器通知', hint: '余额低于阈值时发送系统通知；需要浏览器授权。', checked: draft.notifyEnabled, onChange: (value) => update('notifyEnabled', value) }),
          h(Toggle, { p, label: '低于黄色阈值时提醒', hint: '余额不高于黄色阈值时发送提醒。', checked: draft.notifyLowBalance, onChange: (value) => update('notifyLowBalance', value) }),
          h(Toggle, { p, label: '低于红色阈值时告警', hint: '余额不高于红色阈值时发送高优先级提醒。', checked: draft.notifyCriticalBalance, onChange: (value) => update('notifyCriticalBalance', value) }),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 } },
            h(Field, { p, label: '余额刷新间隔', hint: '15–3600 秒；宿主还有 10 秒缓存。' },
              h(NumberInput, { p, value: draft.refreshSeconds, min: 15, max: 3600, onChange: (value) => update('refreshSeconds', value), suffix: '秒' })),
            h(Field, { p, label: '请求超时', hint: '1000–60000 毫秒。' },
              h(NumberInput, { p, value: draft.requestTimeoutMs, min: 1000, max: 60000, step: 500, onChange: (value) => update('requestTimeoutMs', value), suffix: 'ms' })),
            h(Field, { p, label: '余额提醒：黄色阈值', hint: '总余额不高于此值时变黄。' },
              h(NumberInput, { p, value: draft.lowBalanceThreshold, min: 0, max: 1000000000, step: 1, onChange: (value) => update('lowBalanceThreshold', value) })),
            h(Field, { p, label: '余额告警：红色阈值', hint: '总余额不高于此值时变红。' },
              h(NumberInput, { p, value: draft.criticalBalanceThreshold, min: 0, max: 1000000000, step: 1, onChange: (value) => update('criticalBalanceThreshold', value) })),
            h(Field, { p, label: '币种' },
              h(Select, { p, value: draft.currency, onChange: (value) => update('currency', value), options: [['auto', '自动（全部显示）'], ['CNY', '人民币 CNY'], ['USD', '美元 USD']] })),
            h(Field, { p, label: '通知冷却时间', hint: '同一级别持续低于阈值时，至少间隔多久重复提醒一次。' },
              h(NumberInput, { p, value: draft.notificationCooldownMinutes, min: 5, max: 10080, step: 5, onChange: (value) => update('notificationCooldownMinutes', value), suffix: '分钟' }))),
          h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 } },
            h('span', { style: { color: p.muted } }, `浏览器通知权限：${notificationPermissionLabel}`),
            notificationPermission === 'default'
              ? h(Button, { p, onClick: () => store.ensureNotificationPermission() }, '授权通知')
              : null)),
      '阈值用于变色和浏览器通知；浏览器通知需要授权，页面隐藏时插件仍会检查余额。')),

    h(Card, { p, style: { marginBottom: 12 } },
      section('05 · 外观',
        h('div', { style: { display: 'grid', gap: 10 } },
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 } },
            h(Field, { p, label: '主题' },
              h(Select, { p, value: draft.theme, onChange: (value) => update('theme', value), options: [['auto', '跟随 DSH'], ['light', '浅色'], ['dark', '深色']] })),
            h(Field, { p, label: '界面语言', hint: '切换插件面板和设置页的显示语言，保存后生效。' },
              h(Select, { p, value: draft.language, onChange: (value) => update('language', value), options: [['zh', '中文'], ['en', 'English']] })),
            h(Field, { p, label: '强调色' },
              h('div', { style: { display: 'flex', gap: 6, alignItems: 'center' } },
                h('input', { type: 'color', value: draft.accentColor, onChange: (event) => update('accentColor', event.target.value), style: { width: 34, height: 32, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' } }),
                h(TextInput, { p, value: draft.accentColor, onChange: (value) => update('accentColor', value), placeholder: '#4f8cff' }))),
            h(Field, { p, label: '密度' },
              h(Select, { p, value: draft.density, onChange: (value) => update('density', value), options: [['comfortable', '舒适'], ['compact', '紧凑']] }))),
          h('div', { style: { color: p.muted, fontSize: 11.5, lineHeight: 1.7 } }, '强调色用于按钮、进度条和徽标；主题色只作用于 Token Studio 卡片。')),
      '想更像原生界面时，使用「跟随 DSH」和默认蓝色。')),

    h(Card, { p, style: { marginBottom: 12 } },
      section('06 · 关于与安全',
        h('div', { style: { color: p.muted, fontSize: 12, lineHeight: 1.8 } },
          `Token Studio ${VERSION} · 社区插件，非 DeepSeek 官方。`,
          h('br'),
          '余额：Host 通过 DSH 凭据服务读取 API Key，请求 DeepSeek 官方 /user/balance；Key 不回传浏览器、不写入设置文件、不记录日志。',
          h('br'),
          'Token：读取 DSH 会话的 tokenUsage / contextPressure 投影，不额外调用模型；历史汇总在本地计算。',
          h('br'),
          '设置保存在本机 $DSH_HOME/token-studio/settings.json；清空浏览器数据不会丢失设置。')),
        h('div', { style: { marginTop: 10, display: 'flex', gap: 7, flexWrap: 'wrap' } },
          h(Button, { p, onClick: () => onTab('overview') }, '返回总览'),
          h(Button, { p, onClick: save, disabled: state.saving || !dirty, tone: 'primary' }, state.saving ? '保存中…' : '保存设置'))),
  )
}

// ---------------------------------------------------------------------------
// 主面板
// ---------------------------------------------------------------------------
function PanelIcon() {
  return h('svg', { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
    h('rect', { x: 2, y: 2, width: 20, height: 20, rx: 6, fill: '#4f8cff' }),
    h('circle', { cx: 9, cy: 12, r: 4.2, fill: '#fff' }),
    h('path', { d: 'M9 9.2v5.6M7.2 12h3.6', stroke: '#4f8cff', strokeWidth: 1.2, strokeLinecap: 'round' }),
    h('path', { d: 'M15.2 8.5v7M15.2 8.5c2.1.2 3.1 1.3 3.1 3.2s-1 3-3.1 3.3', stroke: '#dbeafe', strokeWidth: 1.5, strokeLinecap: 'round' }))
}

function Panel({ useSessions, useTheme }) {
  const state = useStore()
  const sessions = useSessions((snapshot) => snapshot)
  const scheme = useTheme((snapshot) => snapshot.active?.colorScheme)
  const settings = state.settings || DEFAULTS
  const p = paletteFor(settings, scheme)
  const [tab, setTab] = useState('overview')
  const [draft, setDraft] = useState(() => ({ ...(state.settings || DEFAULTS) }))
  useEffect(() => {
    if (state.settings) setDraft({ ...state.settings })
  }, [state.settings])
  const currentId = useMemo(() => {
    const selected = state.selectedSessionId
    if (selected && sessions.byId?.[selected]) return selected
    return Object.values(sessions.byId || {}).find((session) => (session.retainedBy?.mainView ?? 0) > 0)?.id
  }, [state.selectedSessionId, sessions.byId])
  const history = useMemo(() => sumSessionTokenUsage(sessions), [sessions])
  const summary = currentId ? sessions.byId?.[currentId] : null
  const usage = currentId
    ? (sessions.projectionsBySession?.[currentId]?.values?.tokenUsage || summary?.projectionValues?.tokenUsage)
    : null
  const contextPressure = currentId
    ? (sessions.projectionsBySession?.[currentId]?.values?.contextPressure || summary?.projectionValues?.contextPressure)
    : null
  const compact = settings.density === 'compact'
  const title = settings.customTitle || 'Token Studio'

  if (!state.settingsLoaded) {
    return h('div', { style: { padding: 18, color: p.muted, fontSize: 13 } }, 'Token Studio 加载中…')
  }

  return h('div', {
    style: {
      height: '100%', overflow: 'auto', boxSizing: 'border-box',
      padding: compact ? '14px 14px 40px' : '18px 18px 48px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif',
      color: p.text, background: 'transparent',
    },
  },
  h('div', { style: { maxWidth: 860, margin: '0 auto' } },
    h('div', { style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 } },
      h('div', { style: { minWidth: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('div', { style: { fontSize: 21, fontWeight: 850, letterSpacing: '-0.02em' } }, title),
          h(Pill, { p, color: p.accent }, 'DIY')),
        h('div', { style: { color: p.muted, fontSize: 12, marginTop: 3, lineHeight: 1.6 } },
          'DeepSeek 官方 API 余额 · 当前会话 token · 本地只读')),
      h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' } },
        h(Button, { p, onClick: () => store.loadSettings(), title: '重新读取设置' }, icon('refresh', 14), '刷新设置'),
        h(Button, { p, onClick: () => store.refreshBalance(true), disabled: state.balanceLoading, title: '强制刷新余额' }, state.balanceLoading ? '查询中…' : '刷新余额')),
    ),
    h('div', { style: { display: 'flex', gap: 4, alignItems: 'center', borderBottom: `1px solid ${p.border}`, marginBottom: 14 } },
      [['overview', '总览'], ['settings', 'DIY 设置']].map(([key, label]) => h('button', {
        key, type: 'button', onClick: () => setTab(key),
        style: {
          border: 'none', borderBottom: `2px solid ${tab === key ? p.accent : 'transparent'}`,
          background: 'transparent', color: tab === key ? p.text : p.muted, cursor: 'pointer',
          padding: '8px 10px', font: 'inherit', fontSize: 13, fontWeight: tab === key ? 800 : 600,
        },
      }, label))),
    state.settingsError ? h('div', { style: { color: p.bad, fontSize: 12, marginBottom: 10 } }, state.settingsError) : null,
    tab === 'overview'
      ? h(Overview, {
        state, settings, p, usage, history, summary, contextPressure, sessionId: currentId,
        onSettings: () => { setDraft({ ...settings }); setTab('settings') },
      })
      : h(SettingsPanel, {
        state, settings, p, draft, setDraft, onTab: setTab,
      }),
    h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', color: p.faint, fontSize: 11, marginTop: 16 } },
      h('span', null, `Token Studio ${VERSION} · 设置保存在本机 DSH 目录`),
      h('span', null, '非 DeepSeek 官方插件'))))
}

// ---------------------------------------------------------------------------
// 客户端插件入口
// ---------------------------------------------------------------------------
function apply(ctx) {
  openPanel = () => ctx.layout.selectPanel(PANEL_ID)
  store.start()
  ctx.effect(() => () => store.stop(), 'token-studio: polling')

  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 21, label: () => 'Token Studio' }, PanelIcon))
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PANEL_ID }, Panel))
  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register({ name: 'conversation.session.header.actions', id: PANEL_ID, order: 40 }, HeaderBadge))
}

module.exports = {
  inject: ['slots', 'layout', 'theme'],
  apply,
}
