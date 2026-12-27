// Runs before styles load. Dark mode is opt-in on all devices.
;(() => {
  const key = 'burnone.theme'
  const root = document.documentElement
  const color = document.querySelector('meta[name="theme-color"]')
  let chosen
  function read() {
    try { return localStorage.getItem(key) } catch { return null }
  }
  function apply() {
    const dark = chosen === 'dark'
    root.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="color-scheme"]').content = root.dataset.theme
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
