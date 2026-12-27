// The moment on the social card. scripts/artwork.mjs runs this in the game: a burning ball has just arrived.
const g = game, wait = ms => new Promise(r => setTimeout(r, ms))
document.querySelectorAll('#hud, #title, .top, #splash, #status').forEach(e => { e.style.display = 'none' })
g.who = 'easy'; g.begin(); await wait(300); cancelAnimationFrame(g.request)
g.score.hot.fill(2); g.stage.jolt = 0; g.lit = 1
const { frame } = g.stage; g.stage.frame = (x, follow, aside) => frame.call(g.stage, 0, 0.93, aside, { x: 0.2, y: 0.07 })
g.roll({ x: 0.075, angle: 0, speed: 5 })
for (let i = 0; i < 400 && !(g.alley.touched && (g.hits = (g.hits ?? 0) + 1) > 16); i++) g.tick(1 / 120)
g.jolt = 0; g.tick(0.0001)
const logo = new Image(); logo.src = 'assets/ui/logo.webp?' + Date.now()
logo.style.cssText = 'position:absolute;left:25%;top:52%;translate:-50% -50%;width:560px;height:auto;filter:drop-shadow(0 12px 22px rgb(0 0 0 / 0.5))'
document.getElementById('app').append(logo); await logo.decode()
