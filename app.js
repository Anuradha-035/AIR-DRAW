// ═══════════════════════════════════════════
// CANVAS SETUP
// ═══════════════════════════════════════════
const bgCanvas     = document.getElementById('bgCanvas')
const drawCanvas   = document.getElementById('drawCanvas')
const effectCanvas = document.getElementById('effectCanvas')
const video        = document.getElementById('webcam')
const bgCtx        = bgCanvas.getContext('2d')
const dCtx         = drawCanvas.getContext('2d')
const eCtx         = effectCanvas.getContext('2d')

function resizeAll() {
  [bgCanvas, drawCanvas, effectCanvas].forEach(c => {
    c.width  = window.innerWidth
    c.height = window.innerHeight
  })
}
resizeAll()
window.addEventListener('resize', resizeAll)

// ═══════════════════════════════════════════
// GLOBAL STATE
// ═══════════════════════════════════════════
let detector     = null
let fingerX      = -1, fingerY  = -1
let finger2X     = -1, finger2Y = -1
let palmX        = -1, palmY    = -1
let handDetected = false
let numHands     = 0
let landmarks1   = null, landmarks2 = null
let extendedCount = 0
let prevFingerX  = -1, prevFingerY = -1
let handSpeed    = 0,  velX = 0, velY = 0
let aimDirX      = 0,  aimDirY = -1
let frameCount   = 0
let lastDetectTime = 0

let currentMode    = 'airDraw'
let currentElement = 'fire'
let gameElement    = 'fire'
let mirrorType     = 'horizontal'
let colorIndex     = 0

const colorNames = ['Purple','Blue','Green','Pink','Gold']
const colorHex   = ['#a78bfa','#60a5fa','#34d399','#fb7185','#fbbf24']
const colorRGB   = [
  [167,139,250],[96,165,250],[52,211,153],[251,113,133],[251,191,36]
]

let lastDrawX = -1, lastDrawY = -1
let lastMoveTime = 0
let signatureComplete = false
let signaturePath = []
let spellPath = []
let galaxyRotAngle = 0
let shootingStars = []
let lastShootingStarTime = 0
let popBubbles = []
let popScore = 0
let lastBubbleSpawnTime = 0
let particles = []
let floatingTexts = []
let ripples = []
let bgStars = []
let bgSparkles = []
let auroraOffset = 0

const game = {
  active: false, enemies: [], projectiles: [],
  score: 0, lives: 3, combo: 0,
  lastKillTime: 0, lastShotTime: 0,
  enemiesDefeated: 0, nextId: 0, shakeAmount: 0
}

// ═══════════════════════════════════════════
// STARTUP
// ═══════════════════════════════════════════
async function startApp() {
  setStatus('📷 Requesting camera...')
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720, facingMode: 'user' },
      audio: false
    })
    video.srcObject = stream
    await video.play()

    await new Promise(resolve => {
      const check = () => {
        if (video.readyState >= 2 && video.videoWidth > 0) resolve()
        else setTimeout(check, 100)
      }
      check()
    })

    setStatus('🤖 Loading hand tracking model...')
    await loadDetector()

  } catch(err) {
    setStatus('❌ Camera error: ' + err.message)
    console.error(err)
  }
}

// ═══════════════════════════════════════════
// LOAD MEDIAPIPE - DYNAMIC IMPORT METHOD
// ═══════════════════════════════════════════
async function loadDetector() {
  try {
    setStatus('📦 Importing hand tracking library...')

    const vision = await import(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs'
    )

    setStatus('🔧 Setting up hand detector...')

    const filesetResolver = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    )

    detector = await vision.HandLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'CPU'
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.3,
minHandPresenceConfidence: 0.3,
minTrackingConfidence: 0.3
    })

    console.log('✅ Hand detector ready!')
    setStatus('✅ Ready! Show your hand ✋')

    initBgElements()
    startDetectionLoop()
    startRenderLoop()
    startBgLoop()
    document.getElementById('btnAirDraw').classList.add('active')

  } catch(err) {
    setStatus('❌ Model error: ' + err.message)
    console.error('Full detector error:', err)
  }
}

// ═══════════════════════════════════════════
// DETECTION LOOP
// ═══════════════════════════════════════════
let detecting = false

function startDetectionLoop() {
 async function detect() {
    if (detector && video.readyState >= 2 && video.videoWidth > 0 && !detecting) {
      detecting = true
      try {
        const nowMs = performance.now()
        const results = detector.detectForVideo(video, nowMs)
        if (results && results.landmarks) {
          console.log('detect ran, hands found:', results.landmarks.length)
          processResults(results)
        } else {
          handDetected = false
          setStatus('👋 No hand detected - show your hand closer to camera')
        }
      } catch(e) {
        console.error('DETECT ERROR:', e)
        setStatus('❌ Detection error: ' + e.message)
      }
      detecting = false
    }
    setTimeout(() => requestAnimationFrame(detect), 30)
  }
  detect()
}

function processResults(results) {
  handDetected = false
  numHands     = 0
  fingerX = fingerY = finger2X = finger2Y = -1
  palmX   = palmY   = -1
  landmarks1 = landmarks2 = null
  extendedCount = 0

  if (!results.landmarks || results.landmarks.length === 0) return

  numHands     = results.landmarks.length
  handDetected = true
  const lm = results.landmarks[0]
  landmarks1   = lm

  const W = window.innerWidth
const H = window.innerHeight

fingerX = (1 - lm[8].x) * W
fingerY = lm[8].y * H
palmX   = (1 - lm[9].x) * W
palmY   = lm[9].y * H

console.log('HAND FOUND - fingerX:', fingerX, 'fingerY:', fingerY, 'extCount will be:', 
  [[8,6],[12,10],[16,14],[20,18]].filter(([t,p]) => lm[t].y < lm[p].y - 0.02).length
)

  if (isNaN(fingerX) || isNaN(fingerY)) {
    handDetected = false; return
  }

  if (prevFingerX >= 0) {
    velX      = fingerX - prevFingerX
    velY      = fingerY - prevFingerY
    handSpeed = Math.hypot(velX, velY)
  }
  prevFingerX = fingerX
  prevFingerY = fingerY

  const pipX = (1 - lm[6].x) * W
  const pipY = lm[6].y * H
  const dax  = fingerX - pipX
  const day  = fingerY - pipY
  const dlen = Math.hypot(dax, day)
  if (dlen > 0) { aimDirX = dax / dlen; aimDirY = day / dlen }

  extendedCount = 0
[[8,6],[12,10],[16,14],[20,18]].forEach(([t,p]) => {
  if (lm[t].y < lm[p].y - 0.02) extendedCount++
})

  if (numHands >= 2) {
    landmarks2 = results.landmarks[1]
    finger2X   = (1 - landmarks2[8].x) * W
    finger2Y   = landmarks2[8].y * H
  }

  setStatus(`✋ Hand | Fingers up: ${extendedCount} | X:${Math.round(fingerX)} Y:${Math.round(fingerY)} | Speed:${Math.round(handSpeed)}`)
}
// ═══════════════════════════════════════════
// MAIN RENDER LOOP
// ═══════════════════════════════════════════
function startRenderLoop() {
  function render() {
    frameCount++
    eCtx.clearRect(0, 0, effectCanvas.width, effectCanvas.height)

    if (handDetected && fingerX > 0) {
      switch(currentMode) {
        case 'airDraw':       runAirDraw();       break
        case 'signature':     runSignature();     break
        case 'magicBubble':   runMagicBubble();   break
        case 'particleBurst': runParticleBurst(); break
        case 'spellCast':     runSpellCast();     break
        case 'elements':      runElements();      break
        case 'galaxy':        runGalaxy();        break
        case 'mirror':        runMirror();        break
        case 'bubblePop':     runBubblePop();     break
        case 'gravity':       runGravity();       break
        case 'game':          runGameMode();      break
      }
      if (frameCount % 30 === 0) {
        ripples.push({
          x: fingerX, y: fingerY,
          r: 5, maxR: 160,
          life: 28, maxLife: 28
        })
      }
    } else {
      lastDrawX = -1; lastDrawY = -1
      if (currentMode === 'bubblePop') runBubblePop()
    }

    updateParticles()
    drawParticles()
    updateFloatingTexts()
    updateRipples()
    updateShootingStars()

    if (game.active) {
      updateGame()
      drawGame()
    }

    if (game.shakeAmount > 0.5) game.shakeAmount *= 0.88
    else game.shakeAmount = 0

    requestAnimationFrame(render)
  }
  render()
}

// ═══════════════════════════════════════════
// AIR DRAW
// ═══════════════════════════════════════════
function runAirDraw() {
  const [r,g,b] = colorRGB[colorIndex]
  const col     = colorHex[colorIndex]

  if (extendedCount >= 1 && extendedCount <= 2) {
    if (lastDrawX >= 0) {
      dCtx.beginPath()
      dCtx.moveTo(lastDrawX, lastDrawY)
      dCtx.lineTo(fingerX, fingerY)
      dCtx.strokeStyle = `rgba(${r},${g},${b},0.9)`
      dCtx.lineWidth   = 14
      dCtx.lineCap     = 'round'
      dCtx.lineJoin    = 'round'
      dCtx.shadowBlur  = 20
      dCtx.shadowColor = col
      dCtx.stroke()
      dCtx.shadowBlur  = 0
      dCtx.beginPath()
      dCtx.moveTo(lastDrawX, lastDrawY)
      dCtx.lineTo(fingerX, fingerY)
      dCtx.strokeStyle = `rgba(${r},${g},${b},0.18)`
      dCtx.lineWidth   = 32
      dCtx.stroke()
    }
    lastDrawX = fingerX; lastDrawY = fingerY
    eCtx.beginPath()
    eCtx.arc(fingerX, fingerY, 8, 0, Math.PI * 2)
    eCtx.fillStyle   = col
    eCtx.shadowBlur  = 15
    eCtx.shadowColor = col
    eCtx.fill()
    eCtx.shadowBlur = 0

  } else if (extendedCount >= 4) {
    dCtx.save()
    dCtx.globalCompositeOperation = 'destination-out'
    dCtx.beginPath()
    dCtx.arc(fingerX, fingerY, 35, 0, Math.PI * 2)
    dCtx.fillStyle = 'rgba(0,0,0,1)'
    dCtx.fill()
    dCtx.restore()
    lastDrawX = -1; lastDrawY = -1
    eCtx.beginPath()
    eCtx.arc(fingerX, fingerY, 35, 0, Math.PI * 2)
    eCtx.strokeStyle = 'rgba(255,255,255,0.7)'
    eCtx.lineWidth   = 2
    eCtx.stroke()
  } else {
    lastDrawX = -1; lastDrawY = -1
  }
}

// ═══════════════════════════════════════════
// SIGNATURE
// ═══════════════════════════════════════════
function runSignature() {
  if (extendedCount === 1) {
    if (lastDrawX >= 0) {
      dCtx.beginPath()
      dCtx.moveTo(lastDrawX, lastDrawY)
      dCtx.lineTo(fingerX, fingerY)
      dCtx.strokeStyle = 'rgba(255,255,255,0.92)'
      dCtx.lineWidth   = 6
      dCtx.lineCap     = 'round'
      dCtx.lineJoin    = 'round'
      dCtx.shadowBlur  = 22
      dCtx.shadowColor = '#fbbf24'
      dCtx.stroke()
      dCtx.shadowBlur  = 0
      dCtx.beginPath()
      dCtx.moveTo(lastDrawX, lastDrawY)
      dCtx.lineTo(fingerX, fingerY)
      dCtx.strokeStyle = 'rgba(251,191,36,0.15)'
      dCtx.lineWidth   = 22
      dCtx.stroke()
      signaturePath.push({ x: fingerX, y: fingerY })
    }
    lastDrawX = fingerX; lastDrawY = fingerY
    lastMoveTime = Date.now()
    signatureComplete = false

  } else if (extendedCount >= 2) {
    dCtx.save()
    dCtx.globalCompositeOperation = 'destination-out'
    dCtx.beginPath()
    dCtx.arc(fingerX, fingerY, 35, 0, Math.PI * 2)
    dCtx.fillStyle = 'rgba(0,0,0,1)'
    dCtx.fill()
    dCtx.restore()
    lastDrawX = -1; lastDrawY = -1

  } else {
    if (!signatureComplete && signaturePath.length > 5
        && Date.now() - lastMoveTime > 2000) {
      signatureComplete = true
      signaturePath.slice(-20).forEach(pt => {
        for (let i = 0; i < 3; i++) {
          spawnParticle(
            pt.x + (Math.random() - .5) * 20,
            pt.y + (Math.random() - .5) * 20,
            (Math.random() - .5) * 3, -Math.random() * 3 - 1,
            Math.random() * 6 + 2, 80, [251,191,36], 1.2
          )
        }
      })
      showPopup('Signature Saved ✨', '#fbbf24', 2500)
      signaturePath = []
    }
    lastDrawX = -1; lastDrawY = -1
  }
}

// ═══════════════════════════════════════════
// MAGIC BUBBLE
// ═══════════════════════════════════════════
function runMagicBubble() {
  let cx, cy, radius, rot

  if (numHands >= 2 && finger2X > 0) {
    cx     = (fingerX + finger2X) / 2
    cy     = (fingerY + finger2Y) / 2
    const dist = Math.hypot(finger2X - fingerX, finger2Y - fingerY)
    radius = Math.min(Math.max(dist * 0.35, 40), 220)
    rot    = Math.atan2(finger2Y - fingerY, finger2X - fingerX)
    const [r,g,b] = colorRGB[colorIndex]
    eCtx.beginPath()
    eCtx.moveTo(fingerX, fingerY)
    eCtx.lineTo(finger2X, finger2Y)
    eCtx.strokeStyle = `rgba(${r},${g},${b},0.4)`
    eCtx.lineWidth   = 1
    eCtx.setLineDash([8, 8])
    eCtx.stroke()
    eCtx.setLineDash([])
  } else {
    cx     = fingerX
    cy     = fingerY
    radius = 80
    rot    = frameCount * 0.012
  }

  drawSphere(cx, cy, radius, rot)

  const [r,g,b] = colorRGB[colorIndex]
  const g2 = eCtx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.7)
  g2.addColorStop(0, 'rgba(255,255,255,0.22)')
  g2.addColorStop(1, `rgba(${r},${g},${b},0)`)
  eCtx.beginPath()
  eCtx.arc(cx, cy, radius * 0.7, 0, Math.PI * 2)
  eCtx.fillStyle = g2
  eCtx.fill()
}

function drawSphere(cx, cy, radius, rot) {
  const [r,g,b] = colorRGB[colorIndex]
  for (let i = 0; i < 300; i++) {
    const phi   = Math.acos(1 - 2 * (i + .5) / 300)
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + rot
    const px    = cx + radius * Math.sin(phi) * Math.cos(theta)
    const py    = cy + radius * Math.cos(phi) * 0.45
    const pz    = Math.sin(phi) * Math.sin(theta)
    const sz    = (pz + 1) * 2.5 + 0.5
    const op    = (pz + 1) * 0.4 + 0.08
    eCtx.beginPath()
    eCtx.arc(px, py, sz, 0, Math.PI * 2)
    eCtx.fillStyle = `rgba(${r},${g},${b},${op})`
    eCtx.fill()
  }
}

// ═══════════════════════════════════════════
// PARTICLE BURST
// ═══════════════════════════════════════════
function runParticleBurst() {
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2
    const s = Math.random() * 8 + 3
    spawnParticle(
      fingerX, fingerY,
      Math.cos(a) * s, Math.sin(a) * s,
      Math.random() * 12 + 4, 60,
      colorRGB[colorIndex], 2, 0.1
    )
  }
  drawGlowOrb(eCtx, fingerX, fingerY, 30, colorRGB[colorIndex])
}

// ═══════════════════════════════════════════
// SPELL CAST
// ═══════════════════════════════════════════
function runSpellCast() {
  if (extendedCount >= 2) { spellPath = []; return }

  const now = Date.now()
  spellPath.push({ x: fingerX, y: fingerY, t: now })
  spellPath = spellPath.filter(p => now - p.t < 1500)

  if (spellPath.length > 2) {
    eCtx.beginPath()
    eCtx.moveTo(spellPath[0].x, spellPath[0].y)
    spellPath.forEach(p => eCtx.lineTo(p.x, p.y))
    const [r,g,b] = colorRGB[colorIndex]
    eCtx.strokeStyle = `rgba(${r},${g},${b},0.5)`
    eCtx.lineWidth   = 3
    eCtx.lineCap     = 'round'
    eCtx.stroke()
  }

  if (spellPath.length < 10) return

  const s = spellPath[0]
  const e = spellPath[spellPath.length - 1]
  const closeDist  = Math.hypot(e.x - s.x, e.y - s.y)
  let   totalLen   = 0
  for (let i = 1; i < spellPath.length; i++)
    totalLen += Math.hypot(
      spellPath[i].x - spellPath[i-1].x,
      spellPath[i].y - spellPath[i-1].y
    )

  if (closeDist < 100 && totalLen > 180) {
    const cx = spellPath.reduce((a, p) => a + p.x, 0) / spellPath.length
    const cy = spellPath.reduce((a, p) => a + p.y, 0) / spellPath.length
    for (let i = 0; i < 400; i++) {
      const a  = Math.random() * Math.PI * 2
      const sp = Math.random() * 14 + 4
      spawnParticle(cx, cy,
        Math.cos(a) * sp, Math.sin(a) * sp,
        Math.random() * 16 + 5, 55,
        colorRGB[Math.floor(Math.random() * 5)], 1.5, 0.08
      )
    }
    flashScreen('rgba(255,255,255,0.35)', 200)
    showPopup('✨ SPELL CAST!', '#fbbf24', 2000)
    spellPath = []; return
  }

  const yVals = spellPath.map(p => p.y)
  const xVals = spellPath.map(p => p.x)
  const yVar  = Math.max(...yVals) - Math.min(...yVals)
  const xSpan = Math.max(...xVals) - Math.min(...xVals)

  if (yVar < 55 && xSpan > 220) {
    const avgY = yVals.reduce((a,v) => a + v, 0) / yVals.length
    eCtx.save()
    eCtx.beginPath()
    eCtx.moveTo(0, avgY)
    eCtx.lineTo(window.innerWidth, avgY)
    eCtx.strokeStyle = '#fff'
    eCtx.lineWidth   = 4
    eCtx.shadowBlur  = 35
    eCtx.shadowColor = '#fff'
    eCtx.stroke()
    const [r,g,b] = colorRGB[colorIndex]
    eCtx.strokeStyle = `rgba(${r},${g},${b},0.3)`
    eCtx.lineWidth   = 22
    eCtx.shadowBlur  = 0
    eCtx.stroke()
    eCtx.restore()
    showPopup('🔥 LASER BEAM!', '#fb7185', 1800)
    spellPath = []; return
  }

  let dirChanges = 0, lastDir = 0
  for (let i = 1; i < spellPath.length; i++) {
    const dx  = spellPath[i].x - spellPath[i-1].x
    const dir = dx > 0 ? 1 : (dx < 0 ? -1 : 0)
    if (dir !== 0 && dir !== lastDir && lastDir !== 0) dirChanges++
    if (dir !== 0) lastDir = dir
  }
  if (dirChanges >= 3 && xSpan > 180) {
    for (let i = 0; i < 5; i++) {
      const y = fingerY + (Math.random() - .5) * 80
      eCtx.save()
      eCtx.strokeStyle = '#fff'
      eCtx.lineWidth   = 2
      eCtx.shadowBlur  = 20
      eCtx.shadowColor = '#00ffff'
      eCtx.beginPath()
      eCtx.moveTo(0, y)
      drawBoltPath(eCtx, 0, y, window.innerWidth, y + (Math.random() - .5) * 60, 3)
      eCtx.stroke()
      eCtx.restore()
    }
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2
      spawnParticle(fingerX, fingerY,
        Math.cos(a) * (Math.random() * 10 + 4),
        Math.sin(a) * (Math.random() * 10 + 4),
        Math.random() * 5 + 1, 25, [96,165,250], 2
      )
    }
    showPopup('⚡ LIGHTNING!', '#60a5fa', 1800)
    spellPath = []
  }
}

// ═══════════════════════════════════════════
// ELEMENTS
// ═══════════════════════════════════════════
function runElements() {
  if (!landmarks1) return
  const W = window.innerWidth
  const H = window.innerHeight
  const tips = [4,8,12,16,20].map(i => ({
    x: (1 - landmarks1[i].x) * W,
    y: landmarks1[i].y * H
  }))

  if      (currentElement === 'fire')      runFire(tips)
  else if (currentElement === 'water')     runWater(tips)
  else if (currentElement === 'lightning') runLightning(tips)
  else if (currentElement === 'nature')    runNature(tips)
}

function runFire(tips) {
  const src = [...tips, { x: palmX, y: palmY }]
  src.forEach(s => {
    for (let i = 0; i < 6; i++) {
      const cols = [
        [255,247,161],[255,215,0],[255,107,0],[255,51,0],[139,0,0]
      ]
      spawnParticle(
        s.x + (Math.random() - .5) * 12,
        s.y + (Math.random() - .5) * 5,
        (Math.random() - .5) * 3,
        -(Math.random() * 8 + 4),
        Math.random() * 18 + 8,
        Math.random() * 30 + 20,
        cols[Math.floor(Math.random() * 5)],
        1.8, 0, 1.5, Math.random() * 100
      )
    }
  })
  const gr = eCtx.createRadialGradient(palmX, palmY, 0, palmX, palmY, 90)
  gr.addColorStop(0, 'rgba(255,150,0,0.5)')
  gr.addColorStop(1, 'rgba(255,50,0,0)')
  eCtx.fillStyle = gr
  eCtx.beginPath()
  eCtx.arc(palmX, palmY, 90, 0, Math.PI * 2)
  eCtx.fill()
}

function runWater(tips) {
  if (!landmarks1) return
  const W = window.innerWidth, H = window.innerHeight
  const wristX = (1 - landmarks1[0].x) * W
  const wristY = landmarks1[0].y * H
  const midX   = (1 - landmarks1[12].x) * W
  const midY   = landmarks1[12].y * H
  let dX = midX - wristX, dY = midY - wristY
  const len = Math.hypot(dX, dY)
  if (len > 0) { dX /= len; dY /= len }

  for (let i = 0; i < 15; i++) {
    const sp = Math.random() * 6 + 10
    spawnParticle(
      palmX + (Math.random() - .5) * 8,
      palmY + (Math.random() - .5) * 8,
      dX * sp + (Math.random() - .5) * 2,
      dY * sp + (Math.random() - .5) * 2,
      Math.random() * 8 + 4, 50,
      [[0,180,216],[0,119,182],[144,224,239],[202,240,248]][Math.floor(Math.random()*4)],
      1.5, 0.2
    )
  }

  [30,50,70].forEach((rad, ri) => {
    const speed = [0.06,0.09,0.13][ri]
    for (let i = 0; i < 12; i++) {
      const a  = frameCount * speed + i * (Math.PI * 2 / 12)
      const px = wristX + Math.cos(a) * rad
      const py = wristY + Math.sin(a) * rad
      eCtx.beginPath()
      eCtx.arc(px, py, 3, 0, Math.PI * 2)
      eCtx.fillStyle = 'rgba(0,180,216,0.7)'
      eCtx.fill()
    }
  })

  const gb = eCtx.createRadialGradient(palmX, palmY, 0, palmX, palmY, 90)
  gb.addColorStop(0, 'rgba(0,119,182,0.5)')
  gb.addColorStop(1, 'rgba(0,180,216,0)')
  eCtx.fillStyle = gb
  eCtx.beginPath()
  eCtx.arc(palmX, palmY, 90, 0, Math.PI * 2)
  eCtx.fill()
}

function runLightning(tips) {
  if (frameCount % 3 === 0) {
    tips.forEach(tip => {
      const tx = tip.x + (Math.random() - .5) * 360
      const ty = tip.y + (Math.random() - .5) * 360
      eCtx.save()
      eCtx.strokeStyle = '#fff'
      eCtx.lineWidth   = 2.5
      eCtx.shadowBlur  = 20
      eCtx.shadowColor = '#fff'
      eCtx.beginPath()
      eCtx.moveTo(tip.x, tip.y)
      drawBoltPath(eCtx, tip.x, tip.y, tx, ty, 3)
      eCtx.stroke()
      eCtx.restore()
    })
  }

  if (frameCount % 2 === 0 && tips.length >= 2) {
    eCtx.save()
    eCtx.strokeStyle = 'rgba(0,255,255,0.7)'
    eCtx.lineWidth   = 1.5
    eCtx.shadowBlur  = 15
    eCtx.shadowColor = '#00ffff'
    eCtx.beginPath()
    eCtx.moveTo(tips[0].x, tips[0].y)
    for (let i = 1; i < tips.length; i++) {
      const mx = (tips[i-1].x + tips[i].x) / 2 + (Math.random() - .5) * 20
      const my = (tips[i-1].y + tips[i].y) / 2 + (Math.random() - .5) * 20
      eCtx.lineTo(mx, my)
      eCtx.lineTo(tips[i].x, tips[i].y)
    }
    eCtx.stroke()
    eCtx.restore()
  }

  for (let i = 0; i < 25; i++) {
    const a  = Math.random() * Math.PI * 2
    const sp = Math.random() * 12 + 6
    spawnParticle(palmX, palmY,
      Math.cos(a) * sp, Math.sin(a) * sp,
      Math.random() * 3 + 1, 12, [255,255,255], 2.5
    )
  }

  if (frameCount % 15 === 0) {
    ripples.push({
      x: palmX, y: palmY,
      r: 0, maxR: 120,
      life: 25, maxLife: 25,
      color: [0,255,255]
    })
  }

  const gg = eCtx.createRadialGradient(palmX, palmY, 0, palmX, palmY, 60)
  gg.addColorStop(0, 'rgba(180,130,255,0.4)')
  gg.addColorStop(1, 'rgba(0,255,255,0)')
  eCtx.fillStyle = gg
  eCtx.beginPath()
  eCtx.arc(palmX, palmY, 60, 0, Math.PI * 2)
  eCtx.fill()
}

function runNature(tips) {
  for (let i = 0; i < 20; i++) {
    const a  = Math.random() * Math.PI * 2
    const sp = Math.random() * 5 + 4
    particles.push({
      type: 'leaf',
      x: palmX + (Math.random() - .5) * 10,
      y: palmY + (Math.random() - .5) * 10,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: 0.15,
      life: 65, maxLife: 65,
      color: [[45,106,79],[64,145,108],[82,183,136],[116,198,157]][Math.floor(Math.random()*4)],
      size: Math.random() * 10 + 8,
      decay: 1
    })
  }

  if (frameCount % 30 === 0) {
    const tip = tips[Math.floor(Math.random() * tips.length)]
    particles.push({
      type: 'flower',
      x: tip.x, y: tip.y,
      vy: -0.4, scale: 0, targetScale: 1,
      life: 150, maxLife: 150, decay: 0.5
    })
  }

  for (let i = 0; i < 20; i++) {
    const fx = palmX + Math.cos(frameCount * 0.04 + i * (Math.PI * 2 / 20)) * 40
    const fy = palmY + Math.sin(frameCount * 0.06 + i * (Math.PI * 2 / 20)) * 25
    const pulse = 0.5 + Math.sin(frameCount * 0.08 + i) * 0.5
    eCtx.beginPath()
    eCtx.arc(fx, fy, 3, 0, Math.PI * 2)
    eCtx.fillStyle   = `rgba(183,228,199,${pulse})`
    eCtx.shadowBlur  = 8 + pulse * 12
    eCtx.shadowColor = '#b7e4c7'
    eCtx.fill()
    eCtx.shadowBlur = 0
  }

  for (let i = 0; i < 3; i++) {
    spawnParticle(
      palmX + (Math.random() - .5) * 20, palmY,
      (Math.random() - .5) * 0.5,
      -Math.random() * 0.8 - 0.3,
      Math.random() * 4 + 2, 100, [251,191,36], 0.4
    )
  }

  const gn = eCtx.createRadialGradient(palmX, palmY, 0, palmX, palmY, 85)
  gn.addColorStop(0, 'rgba(52,211,153,0.4)')
  gn.addColorStop(1, 'rgba(52,211,153,0)')
  eCtx.fillStyle = gn
  eCtx.beginPath()
  eCtx.arc(palmX, palmY, 85, 0, Math.PI * 2)
  eCtx.fill()
}

// ═══════════════════════════════════════════
// GALAXY
// ═══════════════════════════════════════════
function runGalaxy() {
  galaxyRotAngle += 0.008
  for (let i = 0; i < 200; i++) {
    const arm   = i < 100 ? 0 : 1
    const t     = (i % 100) / 100
    const angle = t * Math.PI * 4 + galaxyRotAngle + arm * Math.PI
    const rad   = t * 140
    const px    = fingerX + Math.cos(angle) * rad
    const py    = fingerY + Math.sin(angle) * rad * 0.4
    const pz    = Math.sin(angle)
    const op    = (1 - t) * 0.85
    const sz    = (pz + 1) * 1.8 + 0.4
    const col   = arm === 0 ? [167,139,250] : [96,165,250]
    eCtx.beginPath()
    eCtx.arc(px, py, sz, 0, Math.PI * 2)
    eCtx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${op})`
    eCtx.fill()
  }

  for (let i = 0; i < 20; i++) {
    const a = frameCount * 0.12 + i * (Math.PI * 2 / 20)
    eCtx.beginPath()
    eCtx.arc(
      fingerX + Math.cos(a) * 18,
      fingerY + Math.sin(a) * 18,
      1.5, 0, Math.PI * 2
    )
    eCtx.fillStyle = 'rgba(255,255,255,0.9)'
    eCtx.fill()
  }

  dCtx.beginPath()
  dCtx.arc(fingerX, fingerY, 50, 0, Math.PI * 2)
  dCtx.fillStyle = 'rgba(30,27,75,0.04)'
  dCtx.fill()

  const now = Date.now()
  if (now - lastShootingStarTime > 2000) {
    lastShootingStarTime = now
    shootingStars.push({
      x: -50, y: Math.random() * window.innerHeight * 0.6,
      vx: 15 + Math.random() * 5,
      vy: (Math.random() - .5) * 3,
      trail: [], life: 80
    })
  }

  if (extendedCount >= 2) {
    dCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height)
  }
}

function updateShootingStars() {
  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const s = shootingStars[i]
    s.trail.unshift({ x: s.x, y: s.y })
    if (s.trail.length > 14) s.trail.pop()
    s.x += s.vx; s.y += s.vy; s.life--
    if (s.x > window.innerWidth + 50 || s.life <= 0) {
      shootingStars.splice(i, 1); continue
    }
    s.trail.forEach((pt, ti) => {
      const op = (1 - ti / s.trail.length) * 0.8
      eCtx.beginPath()
      eCtx.arc(pt.x, pt.y, 2 * (1 - ti / s.trail.length), 0, Math.PI * 2)
      eCtx.fillStyle = `rgba(255,255,255,${op})`
      eCtx.fill()
    })
    eCtx.beginPath()
    eCtx.arc(s.x, s.y, 2.5, 0, Math.PI * 2)
    eCtx.fillStyle = '#fff'
    eCtx.fill()
  }
}

// ═══════════════════════════════════════════
// MIRROR
// ═══════════════════════════════════════════
function runMirror() {
  const mX = window.innerWidth  - fingerX
  const mY = window.innerHeight - fingerY
  const [r,g,b] = colorRGB[colorIndex]
  const col     = colorHex[colorIndex]

  const drawAt = (px, py, lx, ly) => {
    if (lx >= 0) {
      dCtx.beginPath()
      dCtx.moveTo(lx, ly)
      dCtx.lineTo(px, py)
      dCtx.strokeStyle = `rgba(${r},${g},${b},0.9)`
      dCtx.lineWidth   = 14
      dCtx.lineCap     = 'round'
      dCtx.lineJoin    = 'round'
      dCtx.shadowBlur  = 20
      dCtx.shadowColor = col
      dCtx.stroke()
      dCtx.shadowBlur  = 0
    }
    if (px !== fingerX || py !== fingerY) {
      eCtx.beginPath()
      eCtx.arc(px, py, 15, 0, Math.PI * 2)
      eCtx.strokeStyle = 'rgba(255,255,255,0.25)'
      eCtx.lineWidth   = 1.5
      eCtx.stroke()
    }
  }

  const lmX = lastDrawX >= 0 ? window.innerWidth  - lastDrawX : -1
  const lmY = lastDrawX >= 0 ? window.innerHeight - lastDrawY : -1

  if (mirrorType === 'horizontal') {
    drawAt(fingerX, fingerY, lastDrawX, lastDrawY)
    drawAt(mX,      fingerY, lmX,       lastDrawY)
  } else if (mirrorType === 'vertical') {
    drawAt(fingerX, fingerY, lastDrawX, lastDrawY)
    drawAt(fingerX, mY,      lastDrawX, lmY)
  } else {
    drawAt(fingerX, fingerY, lastDrawX, lastDrawY)
    drawAt(mX,      fingerY, lmX,       lastDrawY)
    drawAt(fingerX, mY,      lastDrawX, lmY)
    drawAt(mX,      mY,      lmX,       lmY)
  }

  lastDrawX = fingerX; lastDrawY = fingerY
}

// ═══════════════════════════════════════════
// BUBBLE POP
// ═══════════════════════════════════════════
function initBubbles() {
  popBubbles = []
  for (let i = 0; i < 40; i++) spawnBubble()
  popScore = 0
}

function spawnBubble() {
  const ci = Math.floor(Math.random() * 5)
  popBubbles.push({
    x: Math.random() * window.innerWidth,
    y: window.innerHeight + Math.random() * 100,
    radius:    Math.random() * 40 + 20,
    color:     colorHex[ci],
    colorRGB:  colorRGB[ci],
    speed:     Math.random() * 1 + 0.5,
    driftAngle: Math.random() * Math.PI * 2,
    driftSpeed: Math.random() * 0.02 + 0.01,
    popped:    false
  })
}

function runBubblePop() {
  const now = Date.now()
  if (now - lastBubbleSpawnTime > 4000 && popBubbles.length < 60) {
    spawnBubble(); lastBubbleSpawnTime = now
  }

  for (let i = popBubbles.length - 1; i >= 0; i--) {
    const b = popBubbles[i]
    b.y -= b.speed
    b.driftAngle += b.driftSpeed
    b.x += Math.sin(b.driftAngle) * 0.9
    if (b.y < -b.radius) {
      b.y = window.innerHeight + 10
      b.x = Math.random() * window.innerWidth
    }

    if (handDetected && fingerX > 0) {
      const dist = Math.hypot(fingerX - b.x, fingerY - b.y)
      if (dist < b.radius + 25) { popTheBubble(i); continue }
    }

    eCtx.beginPath()
    eCtx.arc(b.x, b.y, b.radius, 0, Math.PI * 2)
    eCtx.strokeStyle = b.color
    eCtx.lineWidth   = 2
    eCtx.shadowBlur  = 15
    eCtx.shadowColor = b.color
    eCtx.stroke()
    eCtx.shadowBlur  = 0
    eCtx.beginPath()
    eCtx.ellipse(
      b.x - b.radius * 0.3, b.y - b.radius * 0.3,
      b.radius * 0.2, b.radius * 0.12,
      -0.5, 0, Math.PI * 2
    )
    eCtx.fillStyle = 'rgba(255,255,255,0.6)'
    eCtx.fill()
  }

  eCtx.fillStyle = 'rgba(255,255,255,0.85)'
  eCtx.font      = 'bold 16px system-ui'
  eCtx.textAlign = 'right'
  eCtx.fillText(`💥 Popped: ${popScore}`, window.innerWidth - 16, 50)
  eCtx.textAlign = 'left'
}

function popTheBubble(idx, depth = 0) {
  if (idx < 0 || idx >= popBubbles.length || popBubbles[idx].popped) return
  const b = popBubbles[idx]
  b.popped = true
  for (let i = 0; i < 12; i++) {
    const a  = Math.random() * Math.PI * 2
    const sp = Math.random() * 7 + 4
    spawnParticle(b.x, b.y,
      Math.cos(a) * sp, Math.sin(a) * sp,
      Math.random() * 8 + 3, 35, b.colorRGB, 2
    )
  }
  floatingTexts.push({
    x: b.x, y: b.y, text: '+1',
    color: '#fff', size: 18,
    life: 50, maxLife: 50, vy: -1.5
  })
  popScore++
  popBubbles.splice(idx, 1)
  if (depth < 5) {
    for (let j = popBubbles.length - 1; j >= 0; j--) {
      if (Math.hypot(b.x - popBubbles[j].x, b.y - popBubbles[j].y) < 40)
        popTheBubble(j, depth + 1)
    }
  }
}

// ═══════════════════════════════════════════
// GRAVITY
// ═══════════════════════════════════════════
function runGravity() {
  if (handSpeed < 5) {
    for (let i = 0; i < 3; i++) {
      spawnParticle(
        fingerX + (Math.random() - .5) * 10, fingerY,
        (Math.random() - .5) * 0.8,
        -(Math.random() * 1.2 + 0.8),
        Math.random() * 8 + 5, 90,
        colorRGB[colorIndex], 0.4
      )
    }
  } else if (handSpeed > 22) {
    for (let i = 0; i < 35; i++) {
      spawnParticle(
        fingerX, fingerY,
        velX * (Math.random() * .45 + .4) + (Math.random() - .5) * 2,
        velY * (Math.random() * .45 + .4) + (Math.random() - .5) * 2,
        Math.random() * 12 + 8, 70,
        colorRGB[colorIndex], 2, 0.4, 0, 0, true
      )
    }
  }

  eCtx.beginPath()
  eCtx.moveTo(0, window.innerHeight - 10)
  eCtx.lineTo(window.innerWidth, window.innerHeight - 10)
  eCtx.strokeStyle = colorHex[colorIndex]
  eCtx.lineWidth   = 2
  eCtx.shadowBlur  = 10
  eCtx.shadowColor = colorHex[colorIndex]
  eCtx.stroke()
  eCtx.shadowBlur  = 0
}

// ═══════════════════════════════════════════
// GAME MODE
// ═══════════════════════════════════════════
function runGameMode() {
  if (!game.active) return
  if (!handDetected || fingerX <= 0) return

  const now = Date.now()

  eCtx.save()
  eCtx.beginPath()
  eCtx.moveTo(fingerX, fingerY)
  eCtx.lineTo(fingerX + aimDirX * 85, fingerY + aimDirY * 85)
  eCtx.strokeStyle = colorHex[colorIndex]
  eCtx.lineWidth   = 2
  eCtx.setLineDash([6, 6])
  eCtx.globalAlpha = 0.75
  eCtx.stroke()
  eCtx.setLineDash([])
  eCtx.globalAlpha = 1
  eCtx.restore()

  if (now - game.lastShotTime >= 300) {
    game.projectiles.push({
      x: fingerX, y: fingerY,
      vx: aimDirX * 18, vy: aimDirY * 18,
      element: gameElement,
      life: 50, id: game.nextId++,
      trailPts: []
    })
    game.lastShotTime = now
  }
}

function updateGame() {
  const W = window.innerWidth
  const H = window.innerHeight
  const tx = fingerX > 0 ? fingerX : W / 2
  const ty = fingerY > 0 ? fingerY : H / 2

  game.enemies.forEach(en => {
    if (en.dead) return
    if (en.opacity < 1) en.opacity = Math.min(1, en.opacity + 0.04)

    const dx   = tx - en.x
    const dy   = ty - en.y
    const dist = Math.hypot(dx, dy)
    const escaped = Date.now() - en.spawnTime > 6000

    if (escaped) {
      en.x += (dx / Math.max(dist, 1)) * 8
      en.y += (dy / Math.max(dist, 1)) * 8
      if (en.x < -120 || en.x > W + 120 || en.y < -120 || en.y > H + 120) {
        game.score = Math.max(0, game.score - 10)
        updateScoreDisplay()
        en.dead = true
        setTimeout(spawnEnemy, 500)
      }
      return
    }

    if (en.type === 'fireDemon') {
      en.x += (dx / Math.max(dist,1)) * en.speed
      en.y += (dy / Math.max(dist,1)) * en.speed
    } else if (en.type === 'waterSerpent') {
      en.angle = (en.angle || 0) + 0.04
      en.x += Math.sin(en.angle) * 3 + (dx / Math.max(dist,1)) * en.speed
      en.y += (dy / Math.max(dist,1)) * en.speed
      if (en.segments) {
        en.segments[0] = { x: en.x, y: en.y }
        for (let i = 1; i < en.segments.length; i++) {
          en.segments[i].x += (en.segments[i-1].x - en.segments[i].x) * 0.3
          en.segments[i].y += (en.segments[i-1].y - en.segments[i].y) * 0.3
        }
      }
    } else if (en.type === 'stormCrow') {
      en.angle = (en.angle || 0) + 0.03
      en.x += Math.cos(en.angle) * 2 + (dx / Math.max(dist,1)) * en.speed
      en.y += Math.sin(en.angle) * 1.5 + (dy / Math.max(dist,1)) * en.speed
    } else if (en.type === 'earthGolem') {
      en.stompAngle = (en.stompAngle || 0) + 0.1
      en.x += (dx / Math.max(dist,1)) * en.speed
      en.y += (dy / Math.max(dist,1)) * en.speed + Math.sin(en.stompAngle) * 0.5
      if (Math.sin(en.stompAngle) > 0.95) game.shakeAmount = 3
    } else if (en.type === 'shadowWitch') {
      en.x += (dx / Math.max(dist,1)) * en.speed
      en.y += (dy / Math.max(dist,1)) * en.speed
      const now = Date.now()
      if (now - (en.lastTeleport || 0) > 4000) {
        en.x = Math.random() * W
        en.y = Math.random() * H * 0.7 + H * 0.1
        en.lastTeleport = now
        for (let i = 0; i < 8; i++) {
          spawnParticle(en.x, en.y,
            (Math.random() - .5) * 4, (Math.random() - .5) * 4,
            Math.random() * 10 + 5, 30, [167,85,255], 1.5
          )
        }
      }
    }

    if (dist < 70 && handDetected) {
      game.lives--
      updateLivesDisplay()
      const ang = Math.atan2(en.y - ty, en.x - tx)
      en.x += Math.cos(ang) * 120
      en.y += Math.sin(ang) * 120
      flashScreen('rgba(220,0,0,0.28)', 200)
      if (game.lives <= 0) showGameOver()
    }
  })

  game.enemies = game.enemies.filter(en => !en.dead)

  game.projectiles.forEach(pr => {
    pr.trailPts.unshift({ x: pr.x, y: pr.y })
    if (pr.trailPts.length > 6) pr.trailPts.pop()
    pr.x += pr.vx; pr.y += pr.vy; pr.life--
    if (pr.x < 0 || pr.x > W || pr.y < 0 || pr.y > H) pr.life = 0
  })

  game.projectiles.forEach(pr => {
    if (pr.life <= 0) return
    game.enemies.forEach(en => {
      if (en.dead || pr.life <= 0) return
      const dist = Math.hypot(pr.x - en.x, pr.y - en.y)
      if (dist < 55) {
        const isWeak = pr.element === en.weakness ||
          (en.type === 'shadowWitch' &&
           (pr.element === 'lightning' || pr.element === 'fire'))
        const dmg = isWeak ? 20 : 5
        en.health -= dmg
        pr.life = 0
        for (let i = 0; i < (isWeak ? 15 : 6); i++) {
          const a  = Math.random() * Math.PI * 2
          const sp = Math.random() * 8 + 3
          spawnParticle(pr.x, pr.y,
            Math.cos(a) * sp, Math.sin(a) * sp,
            Math.random() * 8 + 3, 30,
            isWeak ? colorRGB[colorIndex] : [128,128,128], 2
          )
        }
        floatingTexts.push({
          x: en.x, y: en.y - 40,
          text: isWeak ? '💥 SUPER!' : 'weak...',
          color: isWeak ? '#fbbf24' : '#888',
          size: isWeak ? 20 : 14,
          life: 50, maxLife: 50, vy: -1.2
        })
        game.score += isWeak ? 100 : 10
        updateScoreDisplay()
        if (en.health <= 0) killEnemy(en)
      }
    })
  })

  game.projectiles = game.projectiles.filter(pr => pr.life > 0)
  if (game.projectiles.length > 20)
    game.projectiles.splice(0, game.projectiles.length - 20)
}

function killEnemy(en) {
  en.dead = true
  for (let i = 0; i < 50; i++) {
    const a  = Math.random() * Math.PI * 2
    const sp = Math.random() * 12 + 5
    spawnParticle(en.x, en.y,
      Math.cos(a) * sp, Math.sin(a) * sp,
      Math.random() * 14 + 6, 45,
      en.color || [255,100,100], 1.8
    )
  }
  ripples.push({
    x: en.x, y: en.y,
    r: 0, maxR: 110,
    life: 22, maxLife: 22
  })
  flashScreen('rgba(255,255,255,0.12)', 80)

  const now = Date.now()
  if (now - game.lastKillTime < 8000) game.combo++
  else game.combo = 1
  game.lastKillTime = now
  if (game.combo >= 3)
    showPopup(`COMBO x${game.combo}! 🔥`, '#fb7185', 1500)

  floatingTexts.push({
    x: en.x, y: en.y,
    text: '+100',
    color: '#fbbf24', size: 22,
    life: 60, maxLife: 60, vy: -1.5
  })
  game.enemiesDefeated++
  updateScoreDisplay()
  setTimeout(spawnEnemy, 3000)
}

function drawGame() {
  const shake = game.shakeAmount
  if (shake > 0) {
    eCtx.save()
    eCtx.translate(
      (Math.random() - .5) * shake,
      (Math.random() - .5) * shake
    )
  }

  game.projectiles.forEach(pr => {
    pr.trailPts.forEach((pt, ti) => {
      const op = (1 - ti / pr.trailPts.length) * 0.6
      eCtx.beginPath()
      eCtx.arc(pt.x, pt.y, 6 * (1 - ti / pr.trailPts.length), 0, Math.PI * 2)
      if      (pr.element === 'fire')      eCtx.fillStyle = `rgba(255,107,0,${op})`
      else if (pr.element === 'water')     eCtx.fillStyle = `rgba(0,180,216,${op})`
      else if (pr.element === 'nature')    eCtx.fillStyle = `rgba(52,211,153,${op})`
      else                                 eCtx.fillStyle = `rgba(255,255,255,${op})`
      eCtx.fill()
    })

    eCtx.beginPath()
    eCtx.arc(pr.x, pr.y, 10, 0, Math.PI * 2)
    if      (pr.element === 'fire')      eCtx.fillStyle = '#ff6b00'
    else if (pr.element === 'water')     eCtx.fillStyle = '#00b4d8'
    else if (pr.element === 'lightning') eCtx.fillStyle = '#00ffff'
    else                                 eCtx.fillStyle = '#34d399'
    eCtx.shadowBlur  = 20
    eCtx.shadowColor = eCtx.fillStyle
    eCtx.fill()
    eCtx.shadowBlur  = 0
  })

  game.enemies.forEach(en => {
    if (!en.dead) drawEnemy(en)
  })

  if (shake > 0) eCtx.restore()
}

function drawEnemy(en) {
  eCtx.save()
  eCtx.globalAlpha = en.opacity || 1
  eCtx.translate(en.x, en.y)

  if (en.type === 'fireDemon') {
    eCtx.fillStyle = '#7f0000'
    eCtx.beginPath(); eCtx.roundRect(-27,-37,54,75,8); eCtx.fill()
    eCtx.fillStyle = '#ff4500'
    eCtx.beginPath(); eCtx.arc(0,-70,38,0,Math.PI*2); eCtx.fill()
    eCtx.fillStyle = '#8b0000'
    eCtx.beginPath()
    eCtx.moveTo(-18,-95); eCtx.lineTo(-10,-70); eCtx.lineTo(-5,-95); eCtx.fill()
    eCtx.beginPath()
    eCtx.moveTo(18,-95); eCtx.lineTo(10,-70); eCtx.lineTo(5,-95); eCtx.fill()
    eCtx.fillStyle = '#fff'
    eCtx.beginPath(); eCtx.arc(-13,-68,11,0,Math.PI*2); eCtx.fill()
    eCtx.beginPath(); eCtx.arc(13,-68,11,0,Math.PI*2); eCtx.fill()
    eCtx.fillStyle    = '#ff0000'
    eCtx.shadowBlur   = 8
    eCtx.shadowColor  = '#ff0000'
    eCtx.beginPath(); eCtx.arc(-13,-68,6,0,Math.PI*2); eCtx.fill()
    eCtx.beginPath(); eCtx.arc(13,-68,6,0,Math.PI*2); eCtx.fill()
    eCtx.shadowBlur   = 0

  } else if (en.type === 'waterSerpent') {
    const segs = en.segments || []
    for (let i = segs.length - 1; i >= 0; i--) {
      const sx = segs[i].x - en.x
      const sy = segs[i].y - en.y
      const sr = Math.max(5, 35 - i * 3)
      eCtx.beginPath(); eCtx.arc(sx, sy, sr, 0, Math.PI*2)
      eCtx.fillStyle = `hsl(${175+i*3},70%,${35+i*2}%)`; eCtx.fill()
    }
    eCtx.beginPath(); eCtx.ellipse(0,0,22,17,0,0,Math.PI*2)
    eCtx.fillStyle = '#0e9aa7'; eCtx.fill()
    eCtx.fillStyle = '#ffd700'
    eCtx.beginPath(); eCtx.ellipse(-8,-4,5,7,-.3,0,Math.PI*2); eCtx.fill()
    eCtx.beginPath(); eCtx.ellipse(8,-4,5,7,.3,0,Math.PI*2); eCtx.fill()

  } else if (en.type === 'stormCrow') {
    const flap = Math.sin(Date.now() * 0.008) * 25
    eCtx.fillStyle = '#4a0080'
    eCtx.beginPath(); eCtx.ellipse(0,0,20,27,0,0,Math.PI*2); eCtx.fill()
    eCtx.fillStyle = '#2d0057'
    eCtx.beginPath()
    eCtx.moveTo(-20,0)
    eCtx.bezierCurveTo(-50,-10,-70,flap-20,-75,flap)
    eCtx.bezierCurveTo(-60,flap+10,-30,5,-20,10)
    eCtx.fill()
    eCtx.beginPath()
    eCtx.moveTo(20,0)
    eCtx.bezierCurveTo(50,-10,70,flap-20,75,flap)
    eCtx.bezierCurveTo(60,flap+10,30,5,20,10)
    eCtx.fill()
    eCtx.fillStyle = '#3d0068'
    eCtx.beginPath(); eCtx.arc(0,-32,14,0,Math.PI*2); eCtx.fill()
    eCtx.fillStyle = '#ffd700'
    eCtx.beginPath()
    eCtx.moveTo(-6,-28); eCtx.lineTo(0,-38); eCtx.lineTo(6,-28); eCtx.fill()
    eCtx.fillStyle   = '#ff0'
    eCtx.shadowBlur  = 6; eCtx.shadowColor = '#ff0'
    eCtx.beginPath(); eCtx.arc(-5,-32,3,0,Math.PI*2); eCtx.fill()
    eCtx.beginPath(); eCtx.arc(5,-32,3,0,Math.PI*2); eCtx.fill()
    eCtx.shadowBlur  = 0

  } else if (en.type === 'earthGolem') {
    const stomp = Math.sin(en.stompAngle || 0) * 8
    eCtx.fillStyle = '#5c4033'
    eCtx.beginPath(); eCtx.roundRect(-45,-57+stomp,90,115,6); eCtx.fill()
    eCtx.fillStyle = '#4a3728'
    for (let i = 0; i < 14; i++) {
      eCtx.fillRect(
        -38 + Math.random()*72, -50 + Math.random()*100 + stomp,
        Math.random()*14+4, Math.random()*10+4
      )
    }
    eCtx.fillStyle = '#3e2723'
    eCtx.beginPath(); eCtx.roundRect(-30,-80+stomp,60,60,4); eCtx.fill()
    eCtx.fillStyle   = '#ff6d00'
    eCtx.shadowBlur  = 10; eCtx.shadowColor = '#ff6d00'
    eCtx.beginPath(); eCtx.arc(-10,-52+stomp,7,0,Math.PI*2); eCtx.fill()
    eCtx.beginPath(); eCtx.arc(10,-52+stomp,7,0,Math.PI*2); eCtx.fill()
    eCtx.shadowBlur  = 0

  } else if (en.type === 'shadowWitch') {
    const waveY = 60 + Math.sin(Date.now() * 0.003) * 8
    eCtx.fillStyle = '#1a0030'
    eCtx.beginPath()
    eCtx.moveTo(-35, 60); eCtx.lineTo(0, -80); eCtx.lineTo(35, 60)
    eCtx.bezierCurveTo(20,waveY,-20,waveY,-35,60)
    eCtx.fill()
    eCtx.fillStyle = '#c8b8d4'
    eCtx.beginPath(); eCtx.arc(0,-90,22,0,Math.PI*2); eCtx.fill()
    eCtx.fillStyle = '#0d0020'
    eCtx.beginPath()
    eCtx.moveTo(-18,-110); eCtx.lineTo(0,-145); eCtx.lineTo(18,-110)
    eCtx.lineTo(24,-105); eCtx.lineTo(-24,-105)
    eCtx.fill()
    eCtx.fillStyle   = '#9d4edd'
    eCtx.shadowBlur  = 10; eCtx.shadowColor = '#9d4edd'
    for (let i = 0; i < 5; i++) {
      const oa = frameCount * 0.04 + i * (Math.PI * 2 / 5)
      eCtx.beginPath()
      eCtx.arc(Math.cos(oa)*45, Math.sin(oa)*30-10, 6, 0, Math.PI*2)
      eCtx.fill()
    }
    eCtx.shadowBlur  = 0
    eCtx.fillStyle   = '#e040fb'
    eCtx.beginPath(); eCtx.arc(-7,-88,4,0,Math.PI*2); eCtx.fill()
    eCtx.beginPath(); eCtx.arc(7,-88,4,0,Math.PI*2); eCtx.fill()
  }

  // Health bar
  const dh = en.drawHeight || 100
  eCtx.fillStyle = 'rgba(0,0,0,0.55)'
  eCtx.fillRect(-40, -dh-22, 80, 8)
  const hpW = (en.health / en.maxHealth) * 80
  eCtx.fillStyle = en.hpColor || '#ef4444'
  eCtx.fillRect(-40, -dh-22, hpW, 8)

  // Timer bar
  const timeLeft   = Math.max(0, 6000 - (Date.now() - en.spawnTime))
  const timerColor = timeLeft > 3000 ? '#22c55e' : timeLeft > 1500 ? '#eab308' : '#ef4444'
  eCtx.fillStyle   = 'rgba(0,0,0,0.5)'
  eCtx.fillRect(-40, -dh-32, 80, 5)
  eCtx.fillStyle   = timerColor
  eCtx.fillRect(-40, -dh-32, (timeLeft/6000)*80, 5)

  // Weakness icon
  eCtx.fillStyle   = '#fff'
  eCtx.font        = '14px system-ui'
  eCtx.textAlign   = 'center'
  eCtx.fillText(en.weakIcon || '?', 0, -dh-36)

  eCtx.restore()
}

function spawnEnemy() {
  if (!game.active) return
  if (game.enemies.filter(e => !e.dead).length >= 8) return

  const W = window.innerWidth, H = window.innerHeight
  let ex, ey
  const side = Math.random()
  if      (side < 0.25) { ex = -60;    ey = Math.random() * H }
  else if (side < 0.50) { ex = W + 60; ey = Math.random() * H }
  else if (side < 0.75) { ex = Math.random() * W; ey = -60 }
  else                  { ex = Math.random() * W; ey = Math.random() * H * 0.7 + H * 0.15 }

  const types = ['fireDemon','waterSerpent','stormCrow','earthGolem','shadowWitch']
  const type  = types[Math.floor(Math.random() * types.length)]

  const cfgMap = {
    fireDemon:   { health:100, maxHealth:100, speed:1.5,  weakness:'water',
                   color:[255,100,50], hpColor:'#ef4444', weakIcon:'💧', drawHeight:110 },
    waterSerpent:{ health:80,  maxHealth:80,  speed:1.2,  weakness:'lightning',
                   color:[0,180,216],  hpColor:'#06b6d4', weakIcon:'⚡', drawHeight:50,
                   segments: Array.from({length:9},(_,i)=>({x:ex,y:ey+i*10})) },
    stormCrow:   { health:60,  maxHealth:60,  speed:1.8,  weakness:'nature',
                   color:[100,0,180],  hpColor:'#7c3aed', weakIcon:'🌿', drawHeight:65 },
    earthGolem:  { health:220, maxHealth:220, speed:0.7,  weakness:'fire',
                   color:[100,70,50],  hpColor:'#92400e', weakIcon:'🔥', drawHeight:120, stompAngle:0 },
    shadowWitch: { health:120, maxHealth:120, speed:1.3,  weakness:'lightning',
                   color:[130,0,200],  hpColor:'#9d4edd', weakIcon:'⚡', drawHeight:150 }
  }

  game.enemies.push({
    id: game.nextId++, type,
    x: ex, y: ey,
    angle: 0, opacity: 0,
    spawnTime: Date.now(),
    lastTeleport: 0,
    ...cfgMap[type]
  })
}

function startGame() {
  game.active          = true
  game.score           = 0
  game.lives           = 3
  game.enemies         = []
  game.projectiles     = []
  game.combo           = 0
  game.enemiesDefeated = 0
  game.lastShotTime    = 0
  game.lastKillTime    = 0
  updateLivesDisplay()
  updateScoreDisplay()
  for (let i = 0; i < 5; i++) spawnEnemy()
  document.getElementById('gameOverScreen').style.display = 'none'
}

function showGameOver() {
  game.active = false
  document.getElementById('finalScore').textContent   = 'Score: ' + game.score
  document.getElementById('finalEnemies').textContent = 'Enemies Defeated: ' + game.enemiesDefeated
  const gs = document.getElementById('gameOverScreen')
  gs.style.display = 'flex'
}

function restartGame() {
  document.getElementById('gameOverScreen').style.display = 'none'
  startGame()
}

function updateLivesDisplay() {
  const h = '❤️'.repeat(Math.max(0,game.lives)) + '🖤'.repeat(Math.max(0,3-game.lives))
  document.getElementById('livesDisplay').textContent = h
}

function updateScoreDisplay() {
  document.getElementById('scoreDisplay').textContent = '⚔️ Score: ' + game.score
}

// ═══════════════════════════════════════════
// PARTICLE SYSTEM
// ═══════════════════════════════════════════
function spawnParticle(x,y,vx,vy,size,life,color,decay=2,gravity=0,wobble=0,wobbleId=0,bouncy=false) {
  if (particles.length > 900) particles.splice(0, 50)
  particles.push({
    x,y,vx,vy,size,life,maxLife:life,
    color,decay,gravity,wobble,
    wobbleId: wobbleId || Math.random()*100,
    bouncy, bounces:0, dead:false
  })
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]

    if (p.type === 'leaf') {
      p.x += p.vx; p.y += p.vy
      p.rot += (p.rotSpeed || 0.15)
      p.life -= (p.decay || 1)
      if (p.life <= 0) { particles.splice(i,1); continue }
      continue
    }
    if (p.type === 'flower') {
      if (p.scale < p.targetScale) p.scale += 0.05
      p.y += (p.vy || 0)
      p.life -= (p.decay || 0.5)
      if (p.life <= 0) { particles.splice(i,1); continue }
      continue
    }

    p.x  += p.vx; p.y += p.vy
    if (p.gravity) p.vy += p.gravity
    if (p.wobble)  p.x  += Math.sin(frameCount*0.3 + p.wobbleId) * p.wobble
    p.vx  *= 0.988
    p.size *= 0.968
    p.life -= p.decay

    if (p.bouncy && p.y > window.innerHeight - 10) {
      p.vy     *= -0.58
      p.vx     *= 0.78
      p.bounces++
      if (p.bounces > 4) {
        p.dead = true
      } else {
        dCtx.save()
        dCtx.translate(p.x, window.innerHeight - 8)
        const [r,g,b] = p.color
        dCtx.beginPath()
        dCtx.ellipse(0,0,Math.random()*12+4,Math.random()*5+2,Math.random()*Math.PI,0,Math.PI*2)
        dCtx.fillStyle = `rgba(${r},${g},${b},0.82)`
        dCtx.fill()
        dCtx.restore()
      }
    }

    if (p.life <= 0 || p.size < 0.3 || p.dead) {
      particles.splice(i, 1)
    }
  }
}

function drawParticles() {
  particles.forEach(p => {
    if (p.type === 'leaf') {
      const alpha = p.life / p.maxLife
      eCtx.save()
      eCtx.globalAlpha = alpha
      eCtx.translate(p.x, p.y)
      eCtx.rotate(p.rot)
      const [r,g,b] = p.color
      eCtx.fillStyle = `rgb(${r},${g},${b})`
      eCtx.beginPath()
      eCtx.moveTo(0, -p.size)
      eCtx.bezierCurveTo( p.size*.5,-.25*p.size,  p.size*.5,.25*p.size, 0,p.size)
      eCtx.bezierCurveTo(-p.size*.5, .25*p.size, -p.size*.5,-.25*p.size, 0,-p.size)
      eCtx.fill()
      eCtx.strokeStyle = `rgba(${Math.max(0,r-40)},${Math.max(0,g-40)},${Math.max(0,b-40)},${alpha})`
      eCtx.lineWidth   = 0.8
      eCtx.beginPath()
      eCtx.moveTo(0,-p.size); eCtx.lineTo(0,p.size)
      eCtx.stroke()
      eCtx.restore()
      return
    }

    if (p.type === 'flower') {
      const alpha = p.life / p.maxLife
      eCtx.save()
      eCtx.globalAlpha = alpha
      eCtx.translate(p.x, p.y)
      eCtx.scale(p.scale, p.scale)
      const petalColors = ['#ffb7c5','#fff','#dda0dd','#ffcccb']
      for (let i = 0; i < 8; i++) {
        eCtx.save()
        eCtx.rotate(i * (Math.PI / 4))
        eCtx.fillStyle = petalColors[i % 4]
        eCtx.beginPath()
        eCtx.ellipse(0,-14,7,14,0,0,Math.PI*2)
        eCtx.fill()
        eCtx.restore()
      }
      eCtx.fillStyle = '#fbbf24'
      eCtx.beginPath(); eCtx.arc(0,0,6,0,Math.PI*2); eCtx.fill()
      eCtx.restore()
      return
    }

    const alpha  = p.life / p.maxLife
    const [r,g,b] = p.color
    eCtx.beginPath()
    eCtx.arc(p.x, p.y, Math.max(p.size*2.2,.1), 0, Math.PI*2)
    eCtx.fillStyle = `rgba(${r},${g},${b},${alpha*.18})`
    eCtx.fill()
    eCtx.beginPath()
    eCtx.arc(p.x, p.y, Math.max(p.size,.1), 0, Math.PI*2)
    eCtx.fillStyle = `rgba(${r},${g},${b},${alpha*.92})`
    eCtx.fill()
  })
}

// ═══════════════════════════════════════════
// FLOATING TEXTS
// ═══════════════════════════════════════════
function updateFloatingTexts() {
  eCtx.save()
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const t = floatingTexts[i]
    t.y    += t.vy
    t.life--
    if (t.life <= 0) { floatingTexts.splice(i,1); continue }
    const alpha = t.life / t.maxLife
    eCtx.globalAlpha  = alpha
    eCtx.fillStyle    = t.color
    eCtx.font         = `bold ${t.size}px system-ui`
    eCtx.textAlign    = 'center'
    eCtx.shadowBlur   = 10
    eCtx.shadowColor  = t.color
    eCtx.fillText(t.text, t.x, t.y)
  }
  eCtx.shadowBlur  = 0
  eCtx.globalAlpha = 1
  eCtx.restore()
}

// ═══════════════════════════════════════════
// RIPPLES
// ═══════════════════════════════════════════
function updateRipples() {
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i]
    r.r   += (r.maxR - r.r) * 0.08
    r.life--
    if (r.life <= 0) { ripples.splice(i,1); continue }
    const alpha = (r.life / r.maxLife) * 0.5
    const col   = r.color || colorRGB[colorIndex]
    eCtx.beginPath()
    eCtx.arc(r.x, r.y, r.r, 0, Math.PI * 2)
    eCtx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${alpha})`
    eCtx.lineWidth   = 1.5
    eCtx.stroke()
  }
}

// ═══════════════════════════════════════════
// BACKGROUND
// ═══════════════════════════════════════════
function initBgElements() {
  bgStars    = []
  bgSparkles = []
  for (let i = 0; i < 150; i++) {
    bgStars.push({
      x:       Math.random() * window.innerWidth,
      y:       Math.random() * window.innerHeight,
      size:    Math.random() * 2.5 + 0.5,
      speed:   Math.random() * 0.6 + 0.2,
      twinkle: Math.random() * Math.PI * 2
    })
  }
  for (let i = 0; i < 80; i++) {
    bgSparkles.push({
      x:         Math.random() * window.innerWidth,
      y:         Math.random() * window.innerHeight,
      size:      Math.random() * 6 + 3,
      rot:       Math.random() * Math.PI * 2,
      rotSpeed:  (Math.random() - .5) * 0.06,
      fallSpeed: Math.random() * 1.5 + 0.5,
      colorIdx:  Math.floor(Math.random() * 5),
      opacity:   Math.random() * 0.5 + 0.3
    })
  }
}

function startBgLoop() {
  function bgRender() {
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height)
    auroraOffset += 0.003
    const W = bgCanvas.width, H = bgCanvas.height

    // Aurora
    bgCtx.save()
    bgCtx.globalAlpha = 0.12
    const aColors = [
      ['#7c3aed','#1e40af'],
      ['#1e40af','#065f46'],
      ['#065f46','#7c3aed']
    ]
    aColors.forEach((ac, w) => {
      const grd = bgCtx.createLinearGradient(0,0,W,H)
      grd.addColorStop(0, ac[0])
      grd.addColorStop(1, ac[1])
      bgCtx.fillStyle = grd
      bgCtx.beginPath()
      bgCtx.moveTo(0, H*0.3 + Math.sin(auroraOffset + w)*H*0.15)
      bgCtx.bezierCurveTo(
        W*0.33, H*0.25 + Math.sin(auroraOffset*1.3+w)*H*0.12,
        W*0.66, H*0.35 + Math.cos(auroraOffset*0.9+w)*H*0.12,
        W,      H*0.3  + Math.sin(auroraOffset*1.1+w+1)*H*0.15
      )
      bgCtx.lineTo(W,H); bgCtx.lineTo(0,H)
      bgCtx.closePath(); bgCtx.fill()
    })
    bgCtx.restore()

    // Stars
    bgStars.forEach(s => {
      s.y       -= s.speed
      s.twinkle += 0.05
      if (s.y < 0) { s.y = H; s.x = Math.random() * W }
      const op = 0.3 + Math.sin(s.twinkle) * 0.35
      bgCtx.beginPath()
      bgCtx.arc(s.x, s.y, s.size, 0, Math.PI * 2)
      bgCtx.fillStyle = `rgba(255,255,255,${op})`
      bgCtx.fill()
    })

    // Sparkles
    bgSparkles.forEach(sp => {
      sp.y   += sp.fallSpeed
      sp.rot += sp.rotSpeed
      if (sp.y > H + 10) { sp.y = -10; sp.x = Math.random() * W }
      const [r,g,b] = colorRGB[sp.colorIdx]
      bgCtx.save()
      bgCtx.translate(sp.x, sp.y)
      bgCtx.rotate(sp.rot)
      bgCtx.globalAlpha   = sp.opacity
      bgCtx.strokeStyle   = `rgb(${r},${g},${b})`
      bgCtx.lineWidth     = 1.5
      bgCtx.beginPath()
      bgCtx.moveTo(0,-sp.size); bgCtx.lineTo(0,sp.size)
      bgCtx.moveTo(-sp.size,0); bgCtx.lineTo(sp.size,0)
      bgCtx.stroke()
      bgCtx.restore()
    })

    // Edge glow
    const pulse  = 0.7 + Math.sin(Date.now() * 0.002) * 0.3
    const [er,eg,eb] = colorRGB[colorIndex]
    const edgeData = [
      [0,0,W,0,  true,  80],
      [0,H,W,H,  true,  -80],
      [0,0,0,H,  false, 80],
      [W,0,W,H,  false, -80]
    ]
    edgeData.forEach(([x1,y1,x2,y2,horiz,offset]) => {
      const grd = horiz
        ? bgCtx.createLinearGradient(0,y1,0,y1+offset)
        : bgCtx.createLinearGradient(x1,0,x1+offset,0)
      grd.addColorStop(0, `rgba(${er},${eg},${eb},${0.3*pulse})`)
      grd.addColorStop(1, `rgba(${er},${eg},${eb},0)`)
      bgCtx.fillStyle = grd
      bgCtx.fillRect(
        Math.min(x1,x1+(horiz?0:offset)) - 1,
        Math.min(y1,y1+(horiz?offset:0)) - 1,
        horiz ? W+2 : Math.abs(offset)+2,
        horiz ? Math.abs(offset)+2 : H+2
      )
    })

    requestAnimationFrame(bgRender)
  }
  bgRender()
}

// ═══════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════
function drawGlowOrb(ctx, x, y, r, rgb) {
  const [ri,gi,bi] = rgb
  const g = ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.4, `rgba(${ri},${gi},${bi},0.6)`)
  g.addColorStop(1,   `rgba(${ri},${gi},${bi},0)`)
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill()
}

function drawBoltPath(ctx, x1, y1, x2, y2, depth) {
  if (depth === 0) { ctx.lineTo(x2,y2); return }
  const mx = (x1+x2)/2 + (Math.random()-.5)*28*depth
  const my = (y1+y2)/2 + (Math.random()-.5)*28*depth
  drawBoltPath(ctx, x1,y1, mx,my, depth-1)
  drawBoltPath(ctx, mx,my, x2,y2, depth-1)
}

function flashScreen(color, duration) {
  const div = document.createElement('div')
  div.style.cssText = `position:fixed;top:0;left:0;width:100vw;height:100vh;background:${color};z-index:99;pointer-events:none;`
  document.body.appendChild(div)
  setTimeout(() => {
    div.style.transition = `opacity ${duration}ms`
    div.style.opacity    = '0'
  }, 16)
  setTimeout(() => div.remove(), duration + 60)
}

function showPopup(text, color, duration) {
  const el  = document.getElementById('popupText')
  el.textContent  = text
  el.style.color  = color
  el.style.opacity = '1'
  clearTimeout(el._t)
  el._t = setTimeout(() => el.style.opacity = '0', duration)
}

function showToast(text) {
  const el = document.getElementById('toast')
  el.textContent = text
  el.classList.add('show')
  setTimeout(() => el.classList.remove('show'), 2500)
}

function setStatus(t) {
  document.getElementById('statusText').textContent = t
}

// ═══════════════════════════════════════════
// UI CONTROLS
// ═══════════════════════════════════════════
function setMode(mode) {
  if (mode === 'game' && !game.active) startGame()
  if (currentMode === 'game' && mode !== 'game') game.active = false

  currentMode       = mode
  lastDrawX         = -1; lastDrawY = -1
  spellPath         = []
  signaturePath     = []
  signatureComplete = false

  document.querySelectorAll('#buttonPanel button').forEach(b => b.classList.remove('active'))
  const btnMap = {
    airDraw:'btnAirDraw', signature:'btnSignature',
    magicBubble:'btnMagicBubble', particleBurst:'btnParticleBurst',
    spellCast:'btnSpellCast', elements:'btnElements',
    galaxy:'btnGalaxy', mirror:'btnMirror',
    bubblePop:'btnBubblePop', gravity:'btnGravity', game:'btnGame'
  }
  if (btnMap[mode]) document.getElementById(btnMap[mode])?.classList.add('active')

  document.getElementById('elementSubBtns').style.display  = mode==='elements' ? 'flex':'none'
  document.getElementById('mirrorSubBtns').style.display   = mode==='mirror'   ? 'flex':'none'
  document.getElementById('gameElementBtns').style.display = mode==='game'     ? 'flex':'none'
  document.getElementById('livesDisplay').style.display    = mode==='game'     ? 'block':'none'
  document.getElementById('scoreDisplay').style.display    = mode==='game'     ? 'block':'none'

  if (mode === 'bubblePop' && popBubbles.length === 0) initBubbles()
  if (mode === 'game') {
    document.getElementById('gElFire')?.classList.add('active')
  }
}

function setElement(el) {
  currentElement = el
  document.querySelectorAll('#elementSubBtns button').forEach(b => b.classList.remove('active'))
  const ids = { fire:'elFire', water:'elWater', lightning:'elLightning', nature:'elNature' }
  document.getElementById(ids[el])?.classList.add('active')
}

function setGameElement(el) {
  gameElement = el
  document.querySelectorAll('#gameElementBtns button').forEach(b => b.classList.remove('active'))
  const ids = { fire:'gElFire', water:'gElWater', lightning:'gElLightning', nature:'gElNature' }
  document.getElementById(ids[el])?.classList.add('active')
}

function setMirrorType(type) {
  mirrorType = type
  document.querySelectorAll('#mirrorSubBtns button').forEach(b => b.classList.remove('active'))
  const ids = { horizontal:'mirH', vertical:'mirV', quad:'mirQ' }
  document.getElementById(ids[type])?.classList.add('active')
}

function cycleColor() {
  colorIndex = (colorIndex + 1) % 5
  document.getElementById('btnColor').textContent = '🎨 Color: ' + colorNames[colorIndex]
}

function clearDrawing() {
  dCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height)
}

function captureAllLayers() {
  const tmp = document.createElement('canvas')
  tmp.width  = window.innerWidth
  tmp.height = window.innerHeight
  const tc   = tmp.getContext('2d')
  tc.save()
  tc.translate(window.innerWidth, 0)
  tc.scale(-1, 1)
  tc.drawImage(video, 0, 0, window.innerWidth, window.innerHeight)
  tc.restore()
  tc.drawImage(bgCanvas,     0, 0)
  tc.drawImage(drawCanvas,   0, 0)
  tc.drawImage(effectCanvas, 0, 0)
  tc.font        = '16px system-ui'
  tc.fillStyle   = 'rgba(255,255,255,0.65)'
  tc.textAlign   = 'right'
  tc.shadowBlur  = 10
  tc.shadowColor = '#fbbf24'
  tc.fillText('✨ Hand Gesture Magic Art', window.innerWidth - 14, window.innerHeight - 14)
  return tmp.toDataURL('image/png')
}

function triggerPhotoBooth() {
  let count = 3
  const tick = () => {
    if (count > 0) {
      showPopup(String(count), '#fff', 900)
      count--
      setTimeout(tick, 1000)
    } else {
      showPopup('📸', '#fbbf24', 800)
      setTimeout(() => {
        const url = captureAllLayers()
        document.getElementById('photoImg').src = url
        document.getElementById('photoPreview').style.display = 'block'
        setTimeout(hidePhoto, 3000)
      }, 200)
    }
  }
  tick()
}

function hidePhoto() {
  document.getElementById('photoPreview').style.display = 'none'
}

function saveImage() {
  const url = captureAllLayers()
  const a   = document.createElement('a')
  a.href     = url
  a.download = 'magic-art-' + Date.now() + '.png'
  a.click()
  showToast('💾 Saved! Share on TikTok 🎉')
}

// ═══════════════════════════════════════════
// START
// ═══════════════════════════════════════════
startApp()