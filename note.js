// A proportional supply diagram, engraved with parametric line patterns.
const tau = Math.PI * 2
const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const paths = (n, fn, w = 0.55) =>
  '<g fill="none" stroke="currentColor" stroke-width="' +
  w +
  '">' +
  seq(n, (i) => '<path d="' + fn(i) + '"/>') +
  '</g>'
function curve(n, f) {
  const coords = Array.from({ length: n + 1 }, (_, i) =>
    f(i / n)
      .map((v) => v.toFixed(2))
      .join(','),
  )
  return 'M' + coords.join('L')
}
function guilloche(cx, cy, a, b, p, freq, lines = 25) {
  return paths(
    lines,
    (i) =>
      curve(freq * 19, (u) => {
        const t = u * tau,
          v = i / lines,
          r = 1 - p * (1.1 - Math.cos(t * freq + v * tau)) + 0.026 * Math.cos(2 * t * freq - v * tau)
        return [cx + r * a * Math.cos(t), cy + r * b * Math.sin(t)]
      }),
    0.54,
  )
}
function border(x, y, w, h) {
  const edge = (x, y, len, turn) =>
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ') rotate(' +
    turn +
    ')">' +
    paths(
      11,
      (i) =>
        curve(Math.ceil(len / 1.1), (t) => [
          len * t,
          6 * Math.sin(t * tau * Math.round(len / 17) + i * 0.54),
        ]),
      0.55,
    ) +
    '</g>'
  return edge(x, y, w, 0) + edge(x + w, y, h, 90) + edge(x + w, y + h, w, 180) + edge(x, y + h, h, -90)
}
export function note(el) {
  const medallion = guilloche(0, 0, 28, 28, 0.18, 9, 14)
  const rosette =
    '<g id="seal"><circle r="28" fill="white"/>' +
    medallion +
    '<circle r="13" fill="currentColor"/><text y="8" font-size="23" fill="white" text-anchor="middle" font-family="Georgia,serif" font-weight="bold">1</text></g>'
  const design = `<rect x="5" y="5" width="320" height="673" fill="#fff" stroke="currentColor" stroke-width="2"/>
 <rect x="9" y="9" width="312" height="665" fill="none" stroke="currentColor" stroke-width="1"/>
 <rect x="24" y="24" width="282" height="635" fill="none" stroke="currentColor" stroke-width="2"/>
 ${border(17, 17, 296, 649)}
 <path d="M29 29H301V654H29Z" fill="url(#lines)" stroke="currentColor"/>
 ${[1, -1].map((dir) => '<g transform="translate(165 341.5) scale(1 ' + dir + ')">' + guilloche(0, -230, 126, 81, 0.15, 18, 26) + '</g>').join('')}
 ${[46, 637].map((y) => `<g transform="translate(165 ${y})"><rect x="-91" y="-17" width="182" height="34" fill="currentColor"/><text y="6" fill="white" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="13" letter-spacing="1">THE $1 EXPERIMENT</text></g>`).join('')}
 ${[47, 283].map((x) => [46, 637].map((y) => `<use href="#seal" x="${x}" y="${y}"/>`).join('')).join('')}
 ${[112, 571].map((y) => `<g transform="translate(165 ${y})"><ellipse rx="58" ry="28" fill="white" stroke="currentColor" stroke-width="2"/><ellipse rx="54" ry="24" fill="none" stroke="currentColor"/><text text-anchor="middle" font-size="32" font-family="Georgia,serif" fill="currentColor" font-weight="bold" y="11">$1</text></g>`).join('')}
 <ellipse cx="165" cy="341.5" rx="134" ry="196" fill="#fff" stroke="currentColor" stroke-width="2"/>
 ${guilloche(165, 341.5, 128, 189, 0.105, 32, 32)}
 <ellipse cx="165" cy="341.5" rx="98" ry="143" stroke="currentColor" fill="white" stroke-width="2"/>
 <ellipse cx="165" cy="341.5" rx="93" ry="137" fill="url(#rays)" stroke="currentColor"/>
 <path d="M109 289L168 244H193V409H223V440H105V409H139V304L109 322Z" fill="currentColor" stroke="white" stroke-linejoin="round" stroke-width="11" paint-order="stroke"/>
 <path d="M118 291L173 251H186V416H216V433H112V416H146V291L118 307Z" fill="none" stroke="white" stroke-width="1.2"/>
 <path d="M44 203V171H286V203M44 480V512H286V480" fill="none" stroke="currentColor" stroke-width="1.5"/>
 ${[177, 506].map((y, k) => `<g transform="translate(165 ${y})"><rect x="-83" y="-12" width="166" height="24" fill="white" stroke="currentColor"/><text text-anchor="middle" y="4" font-size="11" font-weight="600" letter-spacing="2" fill="currentColor">${k ? 'SUPPLY STUDY' : 'THE EXPERIMENT'}</text></g>`).join('')}
 ${[216, 465].map((y) => `<g transform="translate(165 ${y})"><rect x="-56" y="-10" width="112" height="20" fill="white" stroke="currentColor"/><text text-anchor="middle" y="4" font-size="12" letter-spacing="2" font-family="monospace" fill="currentColor">${y < 300 ? 'OD 00000001' : '1 / 1B'}</text></g>`).join('')}`
  el.innerHTML = `<svg viewBox="0 0 330 683" role="img" aria-label="Supply diagram">
 <defs>
 <pattern id="lines" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0L6 6M0 6L6 0" stroke="currentColor" stroke-width=".36" fill="none"/></pattern>
 <pattern id="rays" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path stroke="currentColor" d="M1 0V4" stroke-width=".7"/></pattern>
 ${rosette}<g id="engraving">${design}</g>
 <clipPath id="alive"><rect width="330" height="683"/></clipPath>
 <clipPath id="gone"><rect width="330" height="683"/></clipPath>
 </defs>
 <use href="#engraving" clip-path="url(#alive)" color="#101010"/>
 <use href="#engraving" clip-path="url(#gone)" color="#ed581a"/>
 <path id="edge" stroke="#f15514" stroke-width="2"/>
 </svg>`
  const a = el.querySelector('#alive rect'),
    g = el.querySelector('#gone rect'),
    line = el.querySelector('#edge')
  return (burn) => {
    const y = 5 + 673 * (1 - burn / 100)
    a.setAttribute('height', y)
    g.setAttribute('y', y)
    line.setAttribute('d', burn > 0 ? 'M0 ' + y + 'h330' : '')
    el.querySelector('svg').setAttribute(
      'aria-label',
      burn + '% burned in orange, ' + +(100 - burn).toFixed(2) + '% remaining in black',
    )
  }
}
