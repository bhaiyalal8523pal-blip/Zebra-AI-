import * as THREE from 'three';

export interface AvatarTextureBundle {
  skinMap: THREE.CanvasTexture;
  bodySkinMap: THREE.CanvasTexture;
  skinBumpMap: THREE.CanvasTexture;
  skinRoughnessMap: THREE.CanvasTexture;
  irisMap: THREE.CanvasTexture;
  lipMap: THREE.CanvasTexture;
  browMap: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  hairBumpMap: THREE.CanvasTexture;
  // 7 Outfit Textures
  denimMap: THREE.CanvasTexture;
  denimBumpMap: THREE.CanvasTexture;
  casualTopMap: THREE.CanvasTexture;
  suitFabricMap: THREE.CanvasTexture;
  suitBumpMap: THREE.CanvasTexture;
  kurtiMap: THREE.CanvasTexture;
  shirtPoplinMap: THREE.CanvasTexture;
  trouserMap: THREE.CanvasTexture;
  salwarKameezMap: THREE.CanvasTexture;
  dupattaMap: THREE.CanvasTexture;
  jacketMap: THREE.CanvasTexture;
  partyDressMap: THREE.CanvasTexture;
  fabricMicroBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D context for avatar textures.');
  }
  return [canvas, ctx];
}

function configureColorTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createAvatarTextures(): AvatarTextureBundle {
  const drawRadialGlow = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    innerColor: string,
    outerColor: string
  ) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, innerColor);
    g.addColorStop(1, outerColor);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  // 1A. Lifelike Natural Adult Female Face Skin Albedo (512x512, u=0.5 mapped to front +Z)
  const [skinCanvas, sCtx] = makeCanvas(512, 512);
  const baseGrad = sCtx.createLinearGradient(0, 0, 0, 512);
  baseGrad.addColorStop(0, '#f4cfb7');
  baseGrad.addColorStop(0.35, '#efc5ab');
  baseGrad.addColorStop(0.75, '#e8b698');
  baseGrad.addColorStop(1, '#dfa787');
  sCtx.fillStyle = baseGrad;
  sCtx.fillRect(0, 0, 512, 512);

  // Warm forehead highlight, subtle rosy cheek apples, natural nose bridge sheen, under-eye warmth & jawline depth
  drawRadialGlow(sCtx, 256, 174, 72, 'rgba(255, 240, 226, 0.28)', 'rgba(255, 240, 226, 0)');
  drawRadialGlow(sCtx, 200, 272, 48, 'rgba(228, 126, 118, 0.22)', 'rgba(228, 126, 118, 0)');
  drawRadialGlow(sCtx, 312, 272, 48, 'rgba(228, 126, 118, 0.22)', 'rgba(228, 126, 118, 0)');
  drawRadialGlow(sCtx, 256, 260, 14, 'rgba(255, 238, 224, 0.22)', 'rgba(255, 238, 224, 0)');
  drawRadialGlow(sCtx, 256, 290, 18, 'rgba(176, 108, 84, 0.10)', 'rgba(176, 108, 84, 0)');
  // Subtle eye socket soft shading for lifelike depth
  drawRadialGlow(sCtx, 222, 226, 26, 'rgba(164, 104, 84, 0.11)', 'rgba(164, 104, 84, 0)');
  drawRadialGlow(sCtx, 290, 226, 26, 'rgba(164, 104, 84, 0.11)', 'rgba(164, 104, 84, 0)');
  // Soft jawline warmth
  drawRadialGlow(sCtx, 256, 378, 58, 'rgba(168, 104, 82, 0.10)', 'rgba(168, 104, 82, 0)');
  // Subtle beauty mark near right cheek-jawline for distinct human realism
  sCtx.fillStyle = 'rgba(110, 66, 52, 0.34)';
  sCtx.beginPath();
  sCtx.arc(294, 304, 1.5, 0, Math.PI * 2);
  sCtx.fill();

  // Ultra-fine skin pore & melanin micro-variation (prevents flat/plastic CGI look)
  for (let i = 0; i < 6500; i++) {
    const px = (i * 73 + (i % 13) * 5) % 512;
    const py = (i * 139 + Math.floor(i / 7) * 19) % 512;
    sCtx.fillStyle = i % 3 === 0 ? 'rgba(255, 236, 220, 0.032)' : 'rgba(156, 92, 68, 0.025)';
    sCtx.fillRect(px, py, 1.6, 1.6);
  }
  const skinMap = configureColorTexture(skinCanvas);

  // 1B. Body / Neck / Collarbone / Arms / Hands Skin Albedo (256x256, seamless warm match)
  const [bodyCanvas, bodyCtx] = makeCanvas(256, 256);
  const bodyGrad = bodyCtx.createLinearGradient(0, 0, 0, 256);
  bodyGrad.addColorStop(0, '#efc5ab');
  bodyGrad.addColorStop(0.5, '#e9ba9c');
  bodyGrad.addColorStop(1, '#e1ad8e');
  bodyCtx.fillStyle = bodyGrad;
  bodyCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const px = (i * 53) % 256;
    const py = (i * 97) % 256;
    bodyCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 238, 225, 0.028)' : 'rgba(156, 92, 68, 0.022)';
    bodyCtx.fillRect(px, py, 1.5, 1.5);
  }
  const bodySkinMap = configureColorTexture(bodyCanvas);

  // 1C. Micro-pore Skin Bump Map (linear grayscale)
  const [skinBumpCanvas, sbCtx] = makeCanvas(256, 256);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const px = (i * 67 + (i % 11) * 3) % 256;
    const py = (i * 113 + (i % 17) * 2) % 256;
    sbCtx.fillStyle = i % 2 === 0 ? '#8c8c8c' : '#737373';
    sbCtx.fillRect(px, py, 1.5, 1.5);
  }
  const skinBumpMap = configureDataTexture(skinBumpCanvas, true);
  skinBumpMap.repeat.set(2, 2);

  // 2. Skin Roughness Map (linear grayscale: natural satin-matte 0.68..0.82)
  const [roughCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#cfcfcf'; // ~0.81 natural skin matte
  rCtx.fillRect(0, 0, 256, 256);
  // Slightly dewier cheekbones, forehead & nose bridge (~0.66)
  drawRadialGlow(rCtx, 128, 122, 46, 'rgba(168, 168, 168, 0.45)', 'rgba(207, 207, 207, 0)');
  for (let i = 0; i < 2400; i++) {
    const px = (i * 53) % 256;
    const py = (i * 97) % 256;
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(225,225,225,0.05)' : 'rgba(135,135,135,0.05)';
    rCtx.fillRect(px, py, 2, 2);
  }
  const skinRoughnessMap = configureDataTexture(roughCanvas);

  // 3. Detailed Realistic Iris & Sclera Texture (256x256, warm dark-hazel brown iris)
  const [irisCanvas, iCtx] = makeCanvas(256, 256);
  iCtx.fillStyle = '#faf8f6'; // natural warm off-white sclera
  iCtx.fillRect(0, 0, 256, 256);

  // Subtle corner vascular warmth + upper eyelid ambient occlusion arc
  const scleraShade = iCtx.createRadialGradient(128, 128, 66, 128, 128, 128);
  scleraShade.addColorStop(0, 'rgba(255,255,255,0)');
  scleraShade.addColorStop(0.75, 'rgba(232,205,205,0.20)');
  scleraShade.addColorStop(1, 'rgba(205,168,168,0.40)');
  iCtx.fillStyle = scleraShade;
  iCtx.fillRect(0, 0, 256, 256);

  // Proportionally larger, warm dark-brown iris + crisp limbal ring
  const irisRadius = 52;
  const irisGrad = iCtx.createRadialGradient(128, 128, 12, 128, 128, irisRadius);
  irisGrad.addColorStop(0, '#6e4526');
  irisGrad.addColorStop(0.38, '#4f2f1c');
  irisGrad.addColorStop(0.78, '#2e1b13');
  irisGrad.addColorStop(1, '#140b08');
  iCtx.fillStyle = irisGrad;
  iCtx.beginPath();
  iCtx.arc(128, 128, irisRadius, 0, Math.PI * 2);
  iCtx.fill();

  // Radial organic iris fibers
  for (let a = 0; a < 120; a++) {
    const theta = (a / 120) * Math.PI * 2;
    const r0 = 19 + (a % 4) * 2.0;
    const r1 = irisRadius - 3;
    iCtx.strokeStyle = a % 3 === 0 ? 'rgba(218, 168, 108, 0.30)' : 'rgba(130, 82, 50, 0.28)';
    iCtx.lineWidth = 1.05;
    iCtx.beginPath();
    iCtx.moveTo(128 + Math.cos(theta) * r0, 128 + Math.sin(theta) * r0);
    iCtx.lineTo(128 + Math.cos(theta) * r1, 128 + Math.sin(theta) * r1);
    iCtx.stroke();
  }

  // Deep pupil + realistic corneal studio catchlights
  iCtx.fillStyle = '#070607';
  iCtx.beginPath();
  iCtx.arc(128, 128, 20, 0, Math.PI * 2);
  iCtx.fill();
  iCtx.fillStyle = 'rgba(255, 252, 248, 0.96)';
  iCtx.beginPath();
  iCtx.arc(116, 114, 5.4, 0, Math.PI * 2);
  iCtx.fill();
  iCtx.fillStyle = 'rgba(255, 245, 235, 0.58)';
  iCtx.beginPath();
  iCtx.arc(140, 138, 2.3, 0, Math.PI * 2);
  iCtx.fill();
  const irisMap = configureColorTexture(irisCanvas);

  // 4. Natural Rose-Terracotta Lip Texture (256x128)
  const [lipCanvas, lCtx] = makeCanvas(256, 128);
  const lipGrad = lCtx.createLinearGradient(0, 0, 0, 128);
  lipGrad.addColorStop(0, '#b96469');
  lipGrad.addColorStop(0.48, '#cb787d');
  lipGrad.addColorStop(1, '#ac575d');
  lCtx.fillStyle = lipGrad;
  lCtx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 3) {
    lCtx.strokeStyle = x % 6 === 0 ? 'rgba(130, 48, 56, 0.16)' : 'rgba(248, 198, 200, 0.14)';
    lCtx.lineWidth = 1;
    lCtx.beginPath();
    lCtx.moveTo(x, 0);
    lCtx.lineTo(x + ((x % 10) - 5) * 0.4, 128);
    lCtx.stroke();
  }
  const lipMap = configureColorTexture(lipCanvas);

  // 4B. Feathered Natural Eyebrow Strand Texture (256x64)
  const [browCanvas, brCtx] = makeCanvas(256, 64);
  brCtx.fillStyle = '#241816';
  brCtx.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 2) {
    brCtx.strokeStyle = x % 4 === 0 ? 'rgba(56, 38, 34, 0.55)' : 'rgba(18, 11, 10, 0.65)';
    brCtx.lineWidth = 1.1;
    brCtx.beginPath();
    brCtx.moveTo(x, 64);
    brCtx.lineTo(x + 8, 0);
    brCtx.stroke();
  }
  const browMap = configureColorTexture(browCanvas);

  // 5. Realistic Dark Espresso-Chestnut Hair Strand Texture (512x512, zero neon purple!)
  const [hairCanvas, hCtx] = makeCanvas(512, 512);
  const hGrad = hCtx.createLinearGradient(0, 0, 0, 512);
  hGrad.addColorStop(0, '#181211');
  hGrad.addColorStop(0.38, '#231917');
  hGrad.addColorStop(0.70, '#2b1e1b');
  hGrad.addColorStop(1, '#191210');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, 512, 512);

  const [hairBumpCanvas, hbCtx] = makeCanvas(512, 512);
  hbCtx.fillStyle = '#808080';
  hbCtx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 2) {
    const shimmer = (Math.sin(x * 0.08) + 1) * 0.5;
    hCtx.strokeStyle =
      x % 6 === 0
        ? `rgba(116, 82, 66, ${0.12 + shimmer * 0.10})`
        : `rgba(10, 7, 6, ${0.32 + (1 - shimmer) * 0.24})`;
    hCtx.lineWidth = 1.1;
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + Math.sin(x * 0.16) * 2.6, 512);
    hCtx.stroke();

    hbCtx.strokeStyle = x % 4 === 0 ? '#a4a4a4' : '#5c5c5c';
    hbCtx.lineWidth = 1.1;
    hbCtx.beginPath();
    hbCtx.moveTo(x, 0);
    hbCtx.lineTo(x + Math.sin(x * 0.16) * 2.6, 512);
    hbCtx.stroke();
  }
  // Natural warm sunlight sheen across hair mid-crown
  const hSheen = hCtx.createLinearGradient(0, 130, 0, 220);
  hSheen.addColorStop(0, 'rgba(214, 178, 152, 0)');
  hSheen.addColorStop(0.5, 'rgba(214, 178, 152, 0.16)');
  hSheen.addColorStop(1, 'rgba(214, 178, 152, 0)');
  hCtx.fillStyle = hSheen;
  hCtx.fillRect(0, 130, 512, 90);
  const hairMap = configureColorTexture(hairCanvas, true);
  const hairBumpMap = configureDataTexture(hairBumpCanvas, true);

  // 6. Outfit Procedural Textures & Bump Maps
  // 6A. Indigo Denim Jeans (diagonal twill weave + subtle fade)
  const [denimCanvas, dCtx] = makeCanvas(256, 256);
  const dGrad = dCtx.createLinearGradient(0, 0, 0, 256);
  dGrad.addColorStop(0, '#2a4a7a');
  dGrad.addColorStop(0.5, '#243f6b');
  dGrad.addColorStop(1, '#1d345a');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 256, 256);

  const [denimBumpCanvas, dbCtx] = makeCanvas(256, 256);
  dbCtx.fillStyle = '#808080';
  dbCtx.fillRect(0, 0, 256, 256);
  for (let i = -256; i < 512; i += 4) {
    dCtx.strokeStyle = i % 8 === 0 ? 'rgba(180, 206, 240, 0.08)' : 'rgba(12, 22, 42, 0.16)';
    dCtx.lineWidth = 1.4;
    dCtx.beginPath();
    dCtx.moveTo(i, 0);
    dCtx.lineTo(i + 256, 256);
    dCtx.stroke();

    dbCtx.strokeStyle = i % 8 === 0 ? '#9e9e9e' : '#646464';
    dbCtx.lineWidth = 1.4;
    dbCtx.beginPath();
    dbCtx.moveTo(i, 0);
    dbCtx.lineTo(i + 256, 256);
    dbCtx.stroke();
  }
  const denimMap = configureColorTexture(denimCanvas, true);
  denimMap.repeat.set(3, 2);
  const denimBumpMap = configureDataTexture(denimBumpCanvas, true);
  denimBumpMap.repeat.set(3, 2);

  // 6B. Soft Ribbed Casual Top (coral-rose blush knit)
  const [cTopCanvas, ctCtx] = makeCanvas(256, 256);
  const ctGrad = ctCtx.createLinearGradient(0, 0, 0, 256);
  ctGrad.addColorStop(0, '#e2888d');
  ctGrad.addColorStop(0.6, '#d47479');
  ctGrad.addColorStop(1, '#c36268');
  ctCtx.fillStyle = ctGrad;
  ctCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    ctCtx.fillStyle = 'rgba(255, 228, 230, 0.07)';
    ctCtx.fillRect(x, 0, 2, 256);
    ctCtx.fillStyle = 'rgba(120, 42, 48, 0.09)';
    ctCtx.fillRect(x + 3, 0, 2, 256);
  }
  const casualTopMap = configureColorTexture(cTopCanvas, true);
  casualTopMap.repeat.set(3, 1);

  // 6C. Traditional Suit Fabric (deep royal maroon heritage suiting + fine twill bump)
  const [suitCanvas, suCtx] = makeCanvas(256, 256);
  const suGrad = suCtx.createLinearGradient(0, 0, 256, 256);
  suGrad.addColorStop(0, '#621f31');
  suGrad.addColorStop(0.5, '#521828');
  suGrad.addColorStop(1, '#411220');
  suCtx.fillStyle = suGrad;
  suCtx.fillRect(0, 0, 256, 256);
  const [suitBumpCanvas, subCtx] = makeCanvas(256, 256);
  subCtx.fillStyle = '#808080';
  subCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      suCtx.fillStyle = alt ? 'rgba(218, 175, 110, 0.045)' : 'rgba(25, 6, 12, 0.14)';
      suCtx.fillRect(x, y, 3, 3);
      subCtx.fillStyle = alt ? '#969696' : '#6c6c6c';
      subCtx.fillRect(x, y, 3, 3);
    }
  }
  const suitFabricMap = configureColorTexture(suitCanvas, true);
  suitFabricMap.repeat.set(3, 3);
  const suitBumpMap = configureDataTexture(suitBumpCanvas, true);
  suitBumpMap.repeat.set(3, 3);

  // 6D. Kurti & Jeans (emerald-teal kurti with delicate gold ethnic print & border at bottom UV)
  const [kurtiCanvas, kCtx] = makeCanvas(256, 256);
  const kGrad = kCtx.createLinearGradient(0, 0, 0, 256);
  kGrad.addColorStop(0, '#178577');
  kGrad.addColorStop(0.75, '#126e63');
  kGrad.addColorStop(1, '#0e584f');
  kCtx.fillStyle = kGrad;
  kCtx.fillRect(0, 0, 256, 256);
  // Subtle gold block-print diamond motifs across kurti body
  kCtx.fillStyle = 'rgba(238, 200, 112, 0.24)';
  for (let y = 24; y < 215; y += 28) {
    for (let x = 16; x < 256; x += 32) {
      const ox = x + ((y / 28) % 2) * 16;
      kCtx.beginPath();
      kCtx.moveTo(ox, y - 5);
      kCtx.lineTo(ox + 4, y);
      kCtx.lineTo(ox, y + 5);
      kCtx.lineTo(ox - 4, y);
      kCtx.closePath();
      kCtx.fill();
    }
  }
  // Ornate gold & coral zari border along kurti bottom hem
  kCtx.fillStyle = '#d9a441';
  kCtx.fillRect(0, 224, 256, 8);
  kCtx.fillStyle = '#c8554d';
  kCtx.fillRect(0, 232, 256, 10);
  kCtx.fillStyle = '#ecc56a';
  kCtx.fillRect(0, 242, 256, 6);
  const kurtiMap = configureColorTexture(kurtiCanvas, false);

  // 6E. Crisp Collared Poplin Shirt (soft ivory/ice-pearl woven cotton)
  const [shirtCanvas, shCtx] = makeCanvas(256, 256);
  const shGrad = shCtx.createLinearGradient(0, 0, 0, 256);
  shGrad.addColorStop(0, '#f4f7fb');
  shGrad.addColorStop(0.6, '#e6edf6');
  shGrad.addColorStop(1, '#d7e0ed');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    shCtx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(148,163,184,0.08)';
    shCtx.fillRect(x, 0, 1, 256);
  }
  const shirtPoplinMap = configureColorTexture(shirtCanvas, true);

  // 6F. Tailored Dark Charcoal Trousers
  const [trouserCanvas, trCtx] = makeCanvas(256, 256);
  const trGrad = trCtx.createLinearGradient(0, 0, 0, 256);
  trGrad.addColorStop(0, '#2b3242');
  trGrad.addColorStop(1, '#1c212e');
  trCtx.fillStyle = trGrad;
  trCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    trCtx.fillStyle = 'rgba(255,255,255,0.025)';
    trCtx.fillRect(x, 0, 1, 256);
  }
  const trouserMap = configureColorTexture(trouserCanvas, true);

  // 6G. Festive Salwar Suit Kameez & Silk Dupatta
  const [salwarCanvas, saCtx] = makeCanvas(256, 256);
  const saGrad = saCtx.createLinearGradient(0, 0, 0, 256);
  saGrad.addColorStop(0, '#a8275f');
  saGrad.addColorStop(0.65, '#8f1e4f');
  saGrad.addColorStop(1, '#75153f');
  saCtx.fillStyle = saGrad;
  saCtx.fillRect(0, 0, 256, 256);
  // Delicate gold floral dots + festive hem zari border
  saCtx.fillStyle = 'rgba(244, 206, 118, 0.34)';
  for (let y = 20; y < 214; y += 26) {
    for (let x = 14; x < 256; x += 28) {
      saCtx.beginPath();
      saCtx.arc(x + ((y / 26) % 2) * 14, y, 2.2, 0, Math.PI * 2);
      saCtx.fill();
    }
  }
  saCtx.fillStyle = '#e5bd64';
  saCtx.fillRect(0, 222, 256, 12);
  saCtx.fillStyle = '#5e0f32';
  saCtx.fillRect(0, 234, 256, 8);
  saCtx.fillStyle = '#f2cf7e';
  saCtx.fillRect(0, 242, 256, 8);
  const salwarKameezMap = configureColorTexture(salwarCanvas, false);

  const [dupCanvas, duCtx] = makeCanvas(256, 256);
  const duGrad = duCtx.createLinearGradient(0, 0, 256, 0);
  duGrad.addColorStop(0, '#e5bd64');
  duGrad.addColorStop(0.08, '#c93472');
  duGrad.addColorStop(0.5, '#d64582');
  duGrad.addColorStop(0.92, '#c93472');
  duGrad.addColorStop(1, '#e5bd64');
  duCtx.fillStyle = duGrad;
  duCtx.fillRect(0, 0, 256, 256);
  duCtx.fillStyle = 'rgba(255, 226, 148, 0.25)';
  for (let y = 16; y < 256; y += 32) {
    for (let x = 36; x < 224; x += 36) {
      duCtx.beginPath();
      duCtx.arc(x, y, 2, 0, Math.PI * 2);
      duCtx.fill();
    }
  }
  const dupattaMap = configureColorTexture(dupCanvas, true);

  // 6H. Structured Plum-Charcoal Moto / Casual Jacket
  const [jackCanvas, jCtx] = makeCanvas(256, 256);
  const jGrad = jCtx.createLinearGradient(0, 0, 256, 256);
  jGrad.addColorStop(0, '#3e334c');
  jGrad.addColorStop(0.5, '#31283d');
  jGrad.addColorStop(1, '#251e2f');
  jCtx.fillStyle = jGrad;
  jCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const px = (i * 59) % 256;
    const py = (i * 101) % 256;
    jCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    jCtx.fillRect(px, py, 2, 2);
  }
  const jacketMap = configureColorTexture(jackCanvas, true);

  // 6I. Midnight Sapphire Satin Party Dress
  const [partyCanvas, pCtx] = makeCanvas(256, 256);
  const pGrad = pCtx.createLinearGradient(0, 0, 0, 256);
  pGrad.addColorStop(0, '#223572');
  pGrad.addColorStop(0.45, '#19295c');
  pGrad.addColorStop(1, '#101a3e');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 256, 256);
  // Subtle shimmering diagonal satin folds
  for (let x = 0; x < 256; x += 18) {
    const sheen = pCtx.createLinearGradient(x, 0, x + 12, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(180, 204, 255, 0.11)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    pCtx.fillStyle = sheen;
    pCtx.fillRect(x, 0, 12, 256);
  }
  const partyDressMap = configureColorTexture(partyCanvas, false);

  // Shared subtle cotton micro-weave bump
  const fabricMicroBump = configureDataTexture(suitBumpCanvas, true);
  fabricMicroBump.repeat.set(4, 4);

  return {
    skinMap,
    bodySkinMap,
    skinBumpMap,
    skinRoughnessMap,
    irisMap,
    lipMap,
    browMap,
    hairMap,
    hairBumpMap,
    denimMap,
    denimBumpMap,
    casualTopMap,
    suitFabricMap,
    suitBumpMap,
    kurtiMap,
    shirtPoplinMap,
    trouserMap,
    salwarKameezMap,
    dupattaMap,
    jacketMap,
    partyDressMap,
    fabricMicroBump,
    dispose: () => {
      skinMap.dispose();
      bodySkinMap.dispose();
      skinBumpMap.dispose();
      skinRoughnessMap.dispose();
      irisMap.dispose();
      lipMap.dispose();
      browMap.dispose();
      hairMap.dispose();
      hairBumpMap.dispose();
      denimMap.dispose();
      denimBumpMap.dispose();
      casualTopMap.dispose();
      suitFabricMap.dispose();
      suitBumpMap.dispose();
      kurtiMap.dispose();
      shirtPoplinMap.dispose();
      trouserMap.dispose();
      salwarKameezMap.dispose();
      dupattaMap.dispose();
      jacketMap.dispose();
      partyDressMap.dispose();
      fabricMicroBump.dispose();
    },
  };
}
