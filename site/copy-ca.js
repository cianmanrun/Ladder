const button = document.querySelector('[data-copy-mint]')
const original = button.cloneNode(true)
let reset
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(button.dataset.copyMint)
    clearTimeout(reset)
    button.setAttribute('aria-label', 'Contract address copied')
    button.textContent = 'Copied!'
    reset = setTimeout(() => {
      button.setAttribute('aria-label', original.getAttribute('aria-label'))
      button.replaceChildren(...original.cloneNode(true).childNodes)
    }, 1800)
  } catch {
    window.prompt('Copy the official $BURNONE contract address', button.dataset.copyMint)
  }
})
