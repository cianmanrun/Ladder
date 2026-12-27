// Runs before styles load. Only an explicit choice overrides the OS setting.
;(() => {
  const key = 'burnone.theme'
  const system = window.matchMedia('(prefers-color-scheme: dark)')
  const root = document.documentElement
  const color = document.querySelector('meta[name="theme-color"]')
  let chosen
  function read() {
    try { return localStorage.getItem(key) } catch { return null }
  }
  function apply() {
    const dark = chosen === 'dark' || (chosen !== 'light' && system.matches)
    root.dataset.theme = dark ? 'dark' : 'light'
    color.content = dark ? '#101112' : '#ffffff'
    const button = document.getElementById('theme-toggle')
    if (button) {
      button.setAttribute('aria-pressed', String(dark))
      button.title = dark ? 'Switch to light mode' : 'Switch to dark mode'
    }
  }
  chosen = read()
  apply()
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle')
    button.onclick = () => {
      chosen = root.dataset.theme === 'dark' ? 'light' : 'dark'
      apply()
      try { localStorage.setItem(key, chosen) } catch { /* Keep the page usable without storage. */ }
    }
    apply()
  })
  system.addEventListener('change', apply)
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      chosen = read()
      apply()
    }
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      chosen = read()
      apply()
    }
  })
})()
