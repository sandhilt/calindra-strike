/* global window, document */
(function (global) {
  'use strict';

  function BaseAssets(THREE) {
    // -------------------------------------------------------------------------
    // Deterministic PRNG (Mulberry32) & Seamless Tileable Value Noise
    // -------------------------------------------------------------------------
    function createRng(seed) {
      let a = (seed >>> 0) || 1;
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function fade(t) {
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    function clamp01(v) {
      return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    function clampByte(v) {
      return v < 0 ? 0 : v > 255 ? 255 : v | 0;
    }

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    // Build a 100% seamlessly tileable 2D FBM heightfield in [0, 1]
    function buildTileFbm(w, h, basePeriodX, basePeriodY, octaves, seed, persistence) {
      const pers = persistence !== undefined ? persistence : 0.5;
      const out = new Float32Array(w * h);
      const grids = [];
      let amp = 1;
      let totalAmp = 0;
      const rng = createRng(seed);

      for (let o = 0; o < octaves; o++) {
        const px = Math.max(2, (basePeriodX << o));
        const py = Math.max(2, (basePeriodY << o));
        const g = new Float32Array(px * py);
        for (let i = 0; i < g.length; i++) g[i] = rng();
        grids.push({ px, py, g, amp });
        totalAmp += amp;
        amp *= pers;
      }

      const invTotal = 1 / totalAmp;
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          let sum = 0;
          for (let o = 0; o < grids.length; o++) {
            const gr = grids[o];
            const fx = u * gr.px;
            const fy = v * gr.py;
            const x0 = Math.floor(fx) % gr.px;
            const y0 = Math.floor(fy) % gr.py;
            const x1 = (x0 + 1) % gr.px;
            const y1 = (y0 + 1) % gr.py;
            const tx = fade(fx - Math.floor(fx));
            const ty = fade(fy - Math.floor(fy));
            const r0 = y0 * gr.px;
            const r1 = y1 * gr.px;
            const n00 = gr.g[r0 + x0];
            const n10 = gr.g[r0 + x1];
            const n01 = gr.g[r1 + x0];
            const n11 = gr.g[r1 + x1];
            const nx0 = n00 + (n10 - n00) * tx;
            const nx1 = n01 + (n11 - n01) * tx;
            sum += (nx0 + (nx1 - nx0) * ty) * gr.amp;
          }
          out[y * w + x] = sum * invTotal;
        }
      }
      return out;
    }

    // -------------------------------------------------------------------------
    // Canvas PBR Texture Synthesis (All <= 512px, Tileable, Seeded, sRGB Albedo)
    // -------------------------------------------------------------------------
    function makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }

    function toCanvasTex(canvas, isColor, repeatX, repeatY) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
      tex.anisotropy = 4;
      if (repeatX !== undefined && repeatY !== undefined) {
        tex.repeat.set(repeatX, repeatY);
      }
      tex.needsUpdate = true;
      return tex;
    }

    function heightToNormalCanvas(height, w, h, strength) {
      const c = makeCanvas(w, h);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let y = 0; y < h; y++) {
        const ym = ((y + h - 1) % h) * w;
        const y0 = y * w;
        const yp = ((y + 1) % h) * w;
        for (let x = 0; x < w; x++) {
          const xm = (x + w - 1) % w;
          const xp = (x + 1) % w;
          const dx = (height[y0 + xp] - height[y0 + xm]) * strength;
          const dy = (height[yp + x] - height[ym + x]) * strength;
          let nx = -dx;
          let ny = dy;
          let nz = 1;
          const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
          nx *= inv;
          ny *= inv;
          nz *= inv;
          const idx = (y0 + x) * 4;
          d[idx] = clampByte((nx * 0.5 + 0.5) * 255);
          d[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
          d[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    function roughnessToCanvas(rough, w, h) {
      const c = makeCanvas(w, h);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let i = 0; i < w * h; i++) {
        const v = clampByte(rough[i] * 255);
        const idx = i * 4;
        d[idx] = v;
        d[idx + 1] = v;
        d[idx + 2] = v;
        d[idx + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return c;
    }

    function hexToRgb(hex) {
      const c = new THREE.Color(hex);
      return [c.r * 255, c.g * 255, c.b * 255];
    }

    // Generic tileable PBR material builder with rich surface archetypes
    function createPbrMaterial(opts) {
      const w = opts.w || 256;
      const h = opts.h || 256;
      const seed = opts.seed || 101;
      const rng = createRng(seed * 7919 + 17);
      const baseRgb = hexToRgb(opts.color || '#808080');
      const altRgb = hexToRgb(opts.altColor || opts.color || '#606060');
      const grimeRgb = hexToRgb(opts.grimeColor || '#26231e');
      const rMin = opts.roughMin !== undefined ? opts.roughMin : 0.5;
      const rMax = opts.roughMax !== undefined ? opts.roughMax : 0.85;
      const normalStr = opts.normalStrength !== undefined ? opts.normalStrength : 2.8;
      const style = opts.style || 'metal';

      const n1 = buildTileFbm(w, h, opts.freqX || 4, opts.freqY || 4, 4, seed, 0.52);
      const n2 = buildTileFbm(w, h, (opts.freqX || 4) * 3, (opts.freqY || 4) * 3, 3, seed + 313, 0.5);

      const height = new Float32Array(w * h);
      const rough = new Float32Array(w * h);

      const albedoC = makeCanvas(w, h);
      const ctx = albedoC.getContext('2d');
      const img = ctx.createImageData(w, h);
      const d = img.data;

      // Optional 1D periodic streak field for concrete/rust
      let streak = null;
      if (style === 'concrete' || style === 'metalStreak' || style === 'glass') {
        streak = new Float32Array(w);
        const sN = buildTileFbm(w, 8, 12, 2, 3, seed + 911, 0.55);
        for (let x = 0; x < w; x++) streak[x] = sN[x];
      }

      for (let y = 0; y < h; y++) {
        const v = y / h;
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const idx = row + x;
          const f1 = n1[idx];
          const f2 = n2[idx];
          let mix = f1 * 0.68 + f2 * 0.32;
          let ht = f1 * 0.55 + f2 * 0.45;
          let grime = clamp01((f1 - 0.52) * 2.2);
          let rVal = lerp(rMin, rMax, mix);

          let cr = lerp(baseRgb[0], altRgb[0], mix);
          let cg = lerp(baseRgb[1], altRgb[1], mix);
          let cb = lerp(baseRgb[2], altRgb[2], mix);

          if (style === 'metal') {
            // Subtle directional brushing + oil mottling
            const brush = n2[(row + ((x * 2) % w))] * 0.4 + f2 * 0.6;
            ht = brush * 0.6 + f1 * 0.4;
            const wear = clamp01((f2 - 0.65) * 3.5);
            cr = lerp(cr, cr + 26, wear);
            cg = lerp(cg, cg + 26, wear);
            cb = lerp(cb, cb + 26, wear);
            rVal = lerp(rVal, Math.max(0.18, rMin - 0.14), wear);
            if (opts.panels) {
              const gx = Math.min(x % (w >> 1), (w >> 1) - (x % (w >> 1)));
              const gy = Math.min(y % (h >> 1), (h >> 1) - (y % (h >> 1)));
              if (gx < 2 || gy < 2) {
                ht *= 0.25;
                cr *= 0.55;
                cg *= 0.55;
                cb *= 0.55;
                rVal = Math.min(0.95, rVal + 0.2);
              }
            }
          } else if (style === 'concrete') {
            const st = streak[x];
            // Vertical mineral / rain streaks + lift-joint bands
            const rain = clamp01((st - 0.45) * 2.4) * (0.4 + 0.6 * (1 - v));
            const dampBot = clamp01((v - 0.62) * 2.2) * (0.45 + 0.55 * f1);
            const sootTop = clamp01((0.18 - v) * 4.5) * (0.4 + 0.6 * st);
            const stain = clamp01(rain * 0.58 + dampBot * 0.55 + sootTop * 0.5);
            const band = y % (h >> 3);
            if (band === 0 || band === 1) {
              ht *= 0.45;
              cr *= 0.80;
              cg *= 0.80;
              cb *= 0.80;
            }
            cr = lerp(cr, grimeRgb[0], stain * 0.72);
            cg = lerp(cg, grimeRgb[1], stain * 0.72);
            cb = lerp(cb, grimeRgb[2], stain * 0.72);
            ht = ht * 0.75 + f2 * 0.25;
            rVal = lerp(rMin, rMax, clamp01(mix * 0.7 + stain * 0.35));
          } else if (style === 'fabric') {
            const weave = ((x & 1) ^ (y & 1)) ? 0.14 : -0.14;
            const warp = Math.sin(u * Math.PI * 64) * 0.08 + Math.sin(v * Math.PI * 64) * 0.08;
            ht = clamp01(0.5 + weave + warp + (f1 - 0.5) * 0.45);
            cr = lerp(cr, grimeRgb[0], grime * 0.42);
            cg = lerp(cg, grimeRgb[1], grime * 0.42);
            cb = lerp(cb, grimeRgb[2], grime * 0.42);
            rVal = lerp(rMin, rMax, clamp01(0.6 + grime * 0.35 + weave * 0.3));
          } else if (style === 'camo') {
            const c2 = hexToRgb('#1f261c');
            const c3 = hexToRgb('#4f5940');
            const c4 = hexToRgb('#35372d');
            if (f1 > 0.62) {
              cr = c2[0]; cg = c2[1]; cb = c2[2];
            } else if (f1 > 0.44) {
              cr = c3[0]; cg = c3[1]; cb = c3[2];
            } else if (f1 > 0.28) {
              cr = c4[0]; cg = c4[1]; cb = c4[2];
            }
            const rip = ((x % 6 === 0) || (y % 6 === 0)) ? 0.14 : 0;
            ht = clamp01(0.45 + rip + f2 * 0.35);
            cr *= 0.92 + f2 * 0.16;
            cg *= 0.92 + f2 * 0.16;
            cb *= 0.92 + f2 * 0.16;
            rVal = lerp(rMin, rMax, f2);
          } else if (style === 'hazard') {
            const stripe = ((Math.floor((u + v) * 8) & 1) === 0);
            if (!stripe) {
              cr = 22 + f2 * 16;
              cg = 22 + f2 * 16;
              cb = 18 + f2 * 14;
            }
            const chip = clamp01((f2 - 0.72) * 4.2);
            cr = lerp(cr, 78, chip * 0.65);
            cg = lerp(cg, 74, chip * 0.65);
            cb = lerp(cb, 68, chip * 0.65);
            cr = lerp(cr, grimeRgb[0], grime * 0.32);
            cg = lerp(cg, grimeRgb[1], grime * 0.32);
            cb = lerp(cb, grimeRgb[2], grime * 0.32);
            ht = clamp01(0.55 - chip * 0.3 + (f1 - 0.5) * 0.25);
            rVal = lerp(rMin, rMax, clamp01(0.5 + grime * 0.35 - chip * 0.3));
          } else if (style === 'grille') {
            const cell = 12;
            const rowIdx = Math.floor(y / cell);
            const lx = ((x + (rowIdx & 1) * (cell * 0.5)) % cell) - cell * 0.5;
            const ly = (y % cell) - cell * 0.5;
            const dist = Math.hypot(lx, ly);
            const hole = dist < cell * 0.33;
            if (hole) {
              cr = 8; cg = 10; cb = 11;
              ht = 0.05;
              rVal = 0.92;
            } else {
              ht = 0.85 + f2 * 0.15;
              rVal = lerp(0.35, 0.58, f1);
            }
          } else if (style === 'fresnel') {
            const ridge = Math.abs(Math.sin(v * Math.PI * 16));
            ht = 0.25 + ridge * 0.72;
            cr = clampByte(cr * (0.85 + ridge * 0.25));
            cg = clampByte(cg * (0.85 + ridge * 0.25));
            cb = clampByte(cb * (0.85 + ridge * 0.25));
            rVal = lerp(0.08, 0.24, 1 - ridge);
          } else if (style === 'glass') {
            const st = streak[x];
            const fog = clamp01(f1 * 0.55 + st * 0.45);
            ht = 0.5 + (f2 - 0.5) * 0.15;
            cr = lerp(cr, cr + 25, fog * 0.35);
            cg = lerp(cg, cg + 25, fog * 0.35);
            cb = lerp(cb, cb + 25, fog * 0.35);
            rVal = lerp(rMin, rMax, fog);
          } else if (style === 'skin') {
            const vein = clamp01((0.52 - Math.abs(f2 - 0.5) * 6) * 2.2) * (opts.veins || 0);
            cr = lerp(cr, grimeRgb[0], grime * 0.38 + vein * 0.45);
            cg = lerp(cg, grimeRgb[1], grime * 0.32 + vein * 0.38);
            cb = lerp(cb, grimeRgb[2], grime * 0.35 + vein * 0.48);
            ht = clamp01(0.5 + (f2 - 0.5) * 0.35 - vein * 0.2);
            rVal = lerp(rMin, rMax, clamp01(f1 * 0.6 + f2 * 0.4));
          } else if (style === 'tie') {
            const diag = ((Math.floor((u * 3 + v * 7) * 2) & 1) === 0);
            if (diag) {
              cr = altRgb[0]; cg = altRgb[1]; cb = altRgb[2];
            }
            const silk = Math.sin((u + v) * Math.PI * 48) * 0.08;
            ht = clamp01(0.5 + silk + (f2 - 0.5) * 0.2);
            cr = lerp(cr, grimeRgb[0], grime * 0.35);
            cg = lerp(cg, grimeRgb[1], grime * 0.35);
            cb = lerp(cb, grimeRgb[2], grime * 0.35);
            rVal = lerp(rMin, rMax, clamp01(0.45 + grime * 0.45));
          } else {
            cr = lerp(cr, grimeRgb[0], grime * 0.4);
            cg = lerp(cg, grimeRgb[1], grime * 0.4);
            cb = lerp(cb, grimeRgb[2], grime * 0.4);
          }

          height[idx] = ht;
          rough[idx] = clamp01(rVal);
          const p = idx * 4;
          d[p] = clampByte(cr);
          d[p + 1] = clampByte(cg);
          d[p + 2] = clampByte(cb);
          d[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      // Optional seeded rivets/scratches/blood/stencils overlay
      if (opts.drawExtra) {
        opts.drawExtra(ctx, w, h, rng, height, rough);
      } else if (opts.scratches) {
        ctx.save();
        ctx.strokeStyle = 'rgba(210,218,215,0.22)';
        for (let i = 0; i < opts.scratches; i++) {
          const sx = rng() * w;
          const sy = rng() * h;
          const ang = rng() * Math.PI * 2;
          const len = 8 + rng() * 28;
          ctx.lineWidth = 0.7 + rng() * 1.1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
          ctx.stroke();
        }
        ctx.restore();
      }

      const normalC = heightToNormalCanvas(height, w, h, normalStr);
      const roughC = roughnessToCanvas(rough, w, h);

      const repX = opts.repeatX || 1;
      const repY = opts.repeatY || 1;
      const map = toCanvasTex(albedoC, true, repX, repY);
      const normalMap = toCanvasTex(normalC, false, repX, repY);
      const roughnessMap = toCanvasTex(roughC, false, repX, repY);

      const matParams = {
        map: map,
        normalMap: normalMap,
        roughnessMap: roughnessMap,
        roughness: 1.0,
        metalness: opts.metalness !== undefined ? opts.metalness : 0.25,
        normalScale: new THREE.Vector2(opts.ns || 0.85, opts.ns || 0.85)
      };
      if (opts.transparent) {
        matParams.transparent = true;
        matParams.opacity = opts.opacity !== undefined ? opts.opacity : 0.45;
        matParams.depthWrite = opts.depthWrite !== undefined ? opts.depthWrite : false;
      }
      if (opts.side !== undefined) matParams.side = opts.side;
      if (opts.emissive) {
        matParams.emissive = new THREE.Color(opts.emissive);
        matParams.emissiveIntensity = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0.6;
        if (opts.emissiveFromMap) matParams.emissiveMap = map;
      }
      return new THREE.MeshStandardMaterial(matParams);
    }

    // -------------------------------------------------------------------------
    // Shared Procedural Material Library (Built Once & Reused Across All Calls)
    // -------------------------------------------------------------------------
    const MAT = {};

    MAT.gunmetalDark = createPbrMaterial({
      seed: 101, color: '#262b30', altColor: '#353c42', grimeColor: '#121416',
      style: 'metal', metalness: 0.78, roughMin: 0.34, roughMax: 0.60, scratches: 18
    });

    MAT.turretArmor = createPbrMaterial({
      seed: 102, color: '#616a5c', altColor: '#4e564a', grimeColor: '#25261e',
      style: 'metal', panels: true, metalness: 0.46, roughMin: 0.48, roughMax: 0.78, scratches: 26,
      drawExtra: function (ctx, w, h, rng) {
        // Subtle riveted armor panel bolts
        ctx.fillStyle = '#323830';
        const step = w >> 1;
        for (let py = 0; py < h; py += step) {
          for (let px = 0; px < w; px += step) {
            const pts = [[10, 10], [step - 10, 10], [10, step - 10], [step - 10, step - 10]];
            for (let k = 0; k < pts.length; k++) {
              ctx.beginPath();
              ctx.arc(px + pts[k][0], py + pts[k][1], 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.strokeStyle = 'rgba(215,220,210,0.22)';
        for (let i = 0; i < 20; i++) {
          const sx = rng() * w, sy = rng() * h, a = rng() * 6.28, l = 10 + rng() * 24;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
          ctx.stroke();
        }
      }
    });

    MAT.steelIndustrial = createPbrMaterial({
      seed: 103, color: '#7d8689', altColor: '#636c70', grimeColor: '#383028',
      style: 'metal', metalness: 0.74, roughMin: 0.36, roughMax: 0.66, scratches: 22
    });

    MAT.steelDark = createPbrMaterial({
      seed: 104, color: '#343b3f', altColor: '#252a2d', grimeColor: '#3a271c',
      style: 'metal', metalness: 0.68, roughMin: 0.44, roughMax: 0.74, scratches: 16
    });

    MAT.brassAmmo = createPbrMaterial({
      seed: 105, color: '#cca246', altColor: '#a8812d', grimeColor: '#4e3c18',
      style: 'metal', metalness: 0.88, roughMin: 0.22, roughMax: 0.44
    });

    MAT.hazardYellow = createPbrMaterial({
      seed: 106, color: '#e2b220', altColor: '#c49518', grimeColor: '#2d2618',
      style: 'hazard', metalness: 0.24, roughMin: 0.44, roughMax: 0.78
    });

    MAT.valveRed = createPbrMaterial({
      seed: 107, color: '#b4261c', altColor: '#8d1b14', grimeColor: '#2a1612',
      style: 'metal', metalness: 0.36, roughMin: 0.38, roughMax: 0.68, scratches: 14
    });

    MAT.ammoBox = createPbrMaterial({
      seed: 108, color: '#455139', altColor: '#36402c', grimeColor: '#222218',
      style: 'metal', metalness: 0.35, roughMin: 0.52, roughMax: 0.80,
      drawExtra: function (ctx, w, h) {
        ctx.fillStyle = 'rgba(235, 200, 56, 0.82)';
        ctx.font = 'bold 26px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('7.62 NATO', w * 0.5, h * 0.44);
        ctx.font = 'bold 18px monospace';
        ctx.fillText('LINKED 200 RD', w * 0.5, h * 0.62);
        ctx.strokeStyle = 'rgba(235, 200, 56, 0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(20, 20, w - 40, h - 40);
      }
    });

    MAT.concreteStained = createPbrMaterial({
      w: 512, h: 512, seed: 109, color: '#838982', altColor: '#676e68', grimeColor: '#282c25',
      style: 'concrete', freqX: 6, freqY: 6, metalness: 0.04, roughMin: 0.78, roughMax: 0.96,
      normalStrength: 3.4, repeatX: 4, repeatY: 3, side: THREE.DoubleSide
    });

    MAT.concreteBase = createPbrMaterial({
      seed: 110, color: '#5b615b', altColor: '#454a45', grimeColor: '#232620',
      style: 'concrete', metalness: 0.05, roughMin: 0.82, roughMax: 0.97, normalStrength: 3.2
    });

    // Drum wrap textures (512x512) with canvas-drawn hazard stickers
    function createDrumMat(kind) {
      const isRad = kind === 'rad';
      return createPbrMaterial({
        w: 512, h: 512,
        seed: isRad ? 201 : 202,
        color: isRad ? '#d9ab1e' : '#355233',
        altColor: isRad ? '#b88914' : '#253b24',
        grimeColor: isRad ? '#472d18' : '#2b2416',
        style: 'metal',
        metalness: 0.42,
        roughMin: 0.42,
        roughMax: 0.78,
        normalStrength: 2.6,
        drawExtra: function (ctx, w, h, rng) {
          // Top & bottom dark rim paint bands + rolling hoop grime shadows
          ctx.fillStyle = isRad ? 'rgba(20,20,14,0.88)' : 'rgba(220,185,30,0.86)';
          ctx.fillRect(0, 0, w, 34);
          ctx.fillRect(0, h - 34, w, 34);

          // Subtle grime bands around rolling hoops (1/3 and 2/3 height)
          for (let bi = 0; bi < 2; bi++) {
            const by = bi === 0 ? h * 0.34 : h * 0.66;
            const g = ctx.createLinearGradient(0, by - 16, 0, by + 16);
            g.addColorStop(0, 'rgba(18,14,10,0)');
            g.addColorStop(0.5, 'rgba(18,14,10,0.38)');
            g.addColorStop(1, 'rgba(18,14,10,0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, by - 16, w, 32);
          }

          // Center black stripe for rad, yellow hazard band for toxic
          if (isRad) {
            ctx.fillStyle = 'rgba(20,20,16,0.9)';
            ctx.fillRect(0, h * 0.41, w, h * 0.18);
          } else {
            ctx.fillStyle = 'rgba(18,22,16,0.86)';
            ctx.fillRect(0, h * 0.39, w, h * 0.22);
          }

          // Draw primary hazard sticker at u = 0.5 (front -Z)
          const sx = w * 0.5, sy = h * 0.5;
          ctx.save();
          ctx.translate(sx, sy);
          // Sticker diamond/rectangle backing
          ctx.fillStyle = isRad ? '#ffd023' : '#b7e82a';
          ctx.fillRect(-74, -68, 148, 136);
          ctx.strokeStyle = '#14140e';
          ctx.lineWidth = 7;
          ctx.strokeRect(-68, -62, 136, 124);

          ctx.fillStyle = '#14140e';
          ctx.strokeStyle = '#14140e';
          if (isRad) {
            // Radiation trefoil
            ctx.save();
            ctx.translate(0, -14);
            for (let i = 0; i < 3; i++) {
              const a = -Math.PI / 2 + Math.PI / 3 + i * (Math.PI * 2 / 3);
              ctx.beginPath();
              ctx.arc(0, 0, 38, a - 0.52, a + 0.52);
              ctx.arc(0, 0, 12, a + 0.52, a - 0.52, true);
              ctx.closePath();
              ctx.fill();
            }
            ctx.beginPath();
            ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            ctx.font = 'bold 21px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('RADIOACTIVE', 0, 46);
          } else {
            // Biohazard / toxic emblem
            ctx.save();
            ctx.translate(0, -14);
            ctx.lineWidth = 7;
            for (let i = 0; i < 3; i++) {
              const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
              ctx.beginPath();
              ctx.arc(Math.cos(a) * 19, Math.sin(a) * 19 + 2, 17, a + 0.55, a - 0.55 + Math.PI * 2);
              ctx.stroke();
            }
            ctx.beginPath();
            ctx.arc(0, 2, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            ctx.font = 'bold 22px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('TOXIC WASTE', 0, 46);
          }
          ctx.restore();

          // Secondary serial stencil at rear (u = 0 / 1)
          ctx.fillStyle = isRad ? 'rgba(245,210,60,0.75)' : 'rgba(215,240,70,0.75)';
          ctx.font = 'bold 18px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(isRad ? 'ISO-238 // CLASS 7' : 'BIO-04 // CORROSIVE', 14, h * 0.51);

          // Weathered drips & rust patches
          for (let i = 0; i < 28; i++) {
            const dx = rng() * w;
            const dy = rng() * h;
            const dl = 14 + rng() * 58;
            ctx.fillStyle = isRad ? 'rgba(92,48,18,0.32)' : 'rgba(130,220,38,0.28)';
            ctx.fillRect(dx, dy, 2 + rng() * 4, dl);
          }
          for (let i = 0; i < 22; i++) {
            const rx = rng() * w, ry = rng() * h, rr = 4 + rng() * 14;
            ctx.fillStyle = 'rgba(78,38,16,0.28)';
            ctx.beginPath();
            ctx.arc(rx, ry, rr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
    }

    MAT.drumRad = createDrumMat('rad');
    MAT.drumToxic = createDrumMat('toxic');
    MAT.drumLidRad = createPbrMaterial({
      seed: 203, color: '#b48a18', altColor: '#7a5418', grimeColor: '#2c1e12',
      style: 'metal', metalness: 0.48, roughMin: 0.45, roughMax: 0.80, scratches: 18
    });
    MAT.drumLidToxic = createPbrMaterial({
      seed: 204, color: '#2b432a', altColor: '#1e301d', grimeColor: '#3a2c16',
      style: 'metal', metalness: 0.48, roughMin: 0.45, roughMax: 0.80, scratches: 18
    });

    MAT.glassReactor = createPbrMaterial({
      seed: 210, color: '#78dbff', altColor: '#48b8ee', grimeColor: '#b0ecff',
      style: 'glass', metalness: 0.14, roughMin: 0.08, roughMax: 0.24,
      transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide,
      emissive: '#145878', emissiveIntensity: 0.42, ns: 0.35
    });

    MAT.glassBio = createPbrMaterial({
      seed: 211, color: '#72ff88', altColor: '#40cf5a', grimeColor: '#c2ffca',
      style: 'glass', metalness: 0.12, roughMin: 0.08, roughMax: 0.26,
      transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide,
      emissive: '#185c22', emissiveIntensity: 0.46, ns: 0.35
    });

    MAT.glassLab = createPbrMaterial({
      seed: 212, color: '#cde8f2', altColor: '#a2cbd8', grimeColor: '#e0f4fa',
      style: 'glass', metalness: 0.10, roughMin: 0.06, roughMax: 0.18,
      transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, ns: 0.25
    });

    MAT.fuelRodCore = createPbrMaterial({
      seed: 213, color: '#6ae0ff', altColor: '#b8f4ff', grimeColor: '#2898cc',
      style: 'metal', metalness: 0.2, roughMin: 0.18, roughMax: 0.36,
      emissive: '#38c8ff', emissiveIntensity: 1.5
    });

    MAT.fuelRodHot = createPbrMaterial({
      seed: 214, color: '#d8f8ff', altColor: '#86e6ff', grimeColor: '#4cc4f0',
      style: 'metal', metalness: 0.15, roughMin: 0.15, roughMax: 0.30,
      emissive: '#88ecff', emissiveIntensity: 1.8
    });

    MAT.specimenFlesh = createPbrMaterial({
      seed: 215, color: '#587e45', altColor: '#789c60', grimeColor: '#2a3d24',
      style: 'skin', veins: 0.85, metalness: 0.05, roughMin: 0.28, roughMax: 0.56,
      emissive: '#1a4218', emissiveIntensity: 0.32
    });

    MAT.sirenDome = createPbrMaterial({
      seed: 216, color: '#ff281a', altColor: '#cc160e', grimeColor: '#580a06',
      style: 'fresnel', metalness: 0.12, roughMin: 0.10, roughMax: 0.26,
      transparent: true, opacity: 0.80, depthWrite: false, side: THREE.DoubleSide,
      emissive: '#e01b10', emissiveIntensity: 0.95, normalStrength: 3.6
    });

    MAT.sirenCore = createPbrMaterial({
      seed: 217, color: '#ffd8a8', altColor: '#ff7048', grimeColor: '#ff3420',
      style: 'metal', metalness: 0.4, roughMin: 0.15, roughMax: 0.3,
      emissive: '#ff4828', emissiveIntensity: 2.0
    });

    MAT.beaconRed = createPbrMaterial({
      seed: 218, color: '#ff3020', altColor: '#ff5840', grimeColor: '#98100a',
      style: 'glass', metalness: 0.1, roughMin: 0.12, roughMax: 0.25,
      emissive: '#ff2414', emissiveIntensity: 1.9
    });

    MAT.speakerCab = createPbrMaterial({
      seed: 220, color: '#262d31', altColor: '#1c2226', grimeColor: '#141718',
      style: 'metal', metalness: 0.34, roughMin: 0.58, roughMax: 0.82, scratches: 14
    });

    MAT.speakerGrille = createPbrMaterial({
      seed: 221, color: '#2b3236', altColor: '#1d2225', grimeColor: '#0e1012',
      style: 'grille', metalness: 0.72, roughMin: 0.36, roughMax: 0.86, normalStrength: 4.0
    });

    MAT.speakerCone = createPbrMaterial({
      seed: 222, color: '#2d353b', altColor: '#1d2327', grimeColor: '#121518',
      style: 'fabric', metalness: 0.12, roughMin: 0.68, roughMax: 0.88, side: THREE.DoubleSide
    });

    MAT.labEpoxy = createPbrMaterial({
      seed: 230, color: '#2d3336', altColor: '#23282b', grimeColor: '#171b1c',
      style: 'metal', metalness: 0.10, roughMin: 0.32, roughMax: 0.52, scratches: 22
    });

    MAT.labCabinet = createPbrMaterial({
      seed: 231, color: '#bcc6c1', altColor: '#9ea9a4', grimeColor: '#5d6560',
      style: 'metal', panels: true, metalness: 0.32, roughMin: 0.40, roughMax: 0.66, scratches: 12
    });

    MAT.consoleBody = createPbrMaterial({
      seed: 232, color: '#323f48', altColor: '#27323a', grimeColor: '#171d22',
      style: 'metal', panels: true, metalness: 0.48, roughMin: 0.44, roughMax: 0.72, scratches: 18
    });

    MAT.consoleDeck = createPbrMaterial({
      w: 512, h: 256, seed: 233, color: '#252e34', altColor: '#1e262b', grimeColor: '#12171a',
      style: 'metal', metalness: 0.36, roughMin: 0.44, roughMax: 0.70,
      drawExtra: function (ctx, w, h) {
        ctx.strokeStyle = 'rgba(130,175,185,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(14, 14, w - 28, h - 28);
        ctx.strokeRect(24, 24, 160, h - 48);
        ctx.strokeRect(194, 24, 160, h - 48);
        ctx.strokeRect(364, 24, 124, h - 48);
        ctx.fillStyle = 'rgba(210,230,220,0.75)';
        ctx.font = 'bold 14px monospace';
        ctx.fillText('SECTOR POWER', 36, 44);
        ctx.fillText('TURRET GRID', 208, 44);
        ctx.fillStyle = '#ffd023';
        ctx.fillText('MASTER', 392, 44);
        // Subtle silk-screened legends
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? 'rgba(80,240,180,0.45)' : 'rgba(255,190,60,0.45)';
          ctx.fillRect(36 + i * 22, h - 44, 14, 6);
        }
      }
    });

    function createScreenMat(kind, seed) {
      return createPbrMaterial({
        w: 512, h: 256, seed: seed, color: '#0a1c1a', altColor: '#071514', grimeColor: '#040c0c',
        style: 'glass', metalness: 0.12, roughMin: 0.10, roughMax: 0.24,
        emissive: '#ffffff', emissiveIntensity: 0.92, emissiveFromMap: true, ns: 0.25,
        drawExtra: function (ctx, w, h, rng) {
          ctx.fillStyle = '#071816';
          ctx.fillRect(0, 0, w, h);
          // Grid
          ctx.strokeStyle = 'rgba(42,210,168,0.18)';
          ctx.lineWidth = 1;
          for (let x = 0; x < w; x += 32) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
          }
          for (let y = 0; y < h; y += 32) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
          }
          if (kind === 'main') {
            // Tactical radar + reactor core schematic
            ctx.strokeStyle = '#3ef5c8';
            ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(140, 128, 86, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.arc(140, 128, 52, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(54, 128); ctx.lineTo(226, 128); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(140, 42); ctx.lineTo(140, 214); ctx.stroke();
            // Red hostile blips
            ctx.fillStyle = '#ff4232';
            for (let i = 0; i < 6; i++) {
              const a = rng() * 6.28, r = 20 + rng() * 60;
              ctx.beginPath();
              ctx.arc(140 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4.5, 0, Math.PI * 2);
              ctx.fill();
            }
            // Right telemetry bars
            ctx.fillStyle = '#48ffd4';
            ctx.font = 'bold 20px monospace';
            ctx.fillText('BASE PERIMETER // LIVE', 252, 46);
            const labels = ['CORE TEMP', 'CONTAINMENT', 'EAST TURRET', 'WEST TURRET'];
            const vals = [0.78, 0.92, 0.96, 0.18];
            for (let i = 0; i < 4; i++) {
              const y = 78 + i * 38;
              ctx.fillStyle = '#92ffe2';
              ctx.font = '14px monospace';
              ctx.fillText(labels[i], 252, y);
              ctx.strokeStyle = '#2ea88c';
              ctx.strokeRect(252, y + 6, 224, 14);
              ctx.fillStyle = i === 3 ? '#ff5238' : '#3ef5c8';
              ctx.fillRect(254, y + 8, 220 * vals[i], 10);
            }
          } else if (kind === 'side') {
            ctx.strokeStyle = '#52ff98';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let x = 20; x < w - 20; x += 6) {
              const y = 110 + Math.sin(x * 0.055) * 44 + Math.cos(x * 0.13) * 18;
              if (x === 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.fillStyle = '#ffbe30';
            ctx.font = 'bold 22px monospace';
            ctx.fillText('RAD: 4.82 mSv/h', 24, 42);
            ctx.fillStyle = '#52ff98';
            ctx.font = '18px monospace';
            ctx.fillText('COOLANT FLOW NOMINAL', 24, 218);
          } else {
            // Lab bio-waveform / spectrum
            ctx.strokeStyle = kind === 'lab1' ? '#4be0ff' : '#64ff88';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let x = 16; x < w - 16; x += 8) {
              const spike = ((x % 96) === 48) ? -68 : 0;
              const y = 148 + Math.sin(x * 0.08 + seed) * 20 + spike;
              if (x === 16) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.fillStyle = kind === 'lab1' ? '#8ceeff' : '#96ffaa';
            ctx.font = 'bold 20px monospace';
            ctx.fillText(kind === 'lab1' ? 'SPECIMEN 404 // DNA' : 'BIO-ASSAY SPECTRUM', 20, 42);
            for (let i = 0; i < 12; i++) {
              const bh = 18 + rng() * 58;
              ctx.fillRect(24 + i * 38, h - 22 - bh, 22, bh);
            }
          }
          // CRT scanlines
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.5);
        }
      });
    }

    MAT.screenMain = createScreenMat('main', 240);
    MAT.screenSide = createScreenMat('side', 241);
    MAT.screenLab0 = createScreenMat('lab1', 242);
    MAT.screenLab1 = createScreenMat('lab2', 243);

    MAT.gaugeFace = createPbrMaterial({
      seed: 245, color: '#e6e8df', altColor: '#cfd3c8', grimeColor: '#7c8074',
      style: 'glass', metalness: 0.08, roughMin: 0.16, roughMax: 0.34,
      drawExtra: function (ctx, w, h) {
        const cx = w * 0.5, cy = h * 0.5, r = w * 0.44;
        ctx.fillStyle = '#e8eae0';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#181a18';
        ctx.lineWidth = 6;
        ctx.stroke();
        // Danger red arc
        ctx.strokeStyle = '#cc2218';
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.80, -0.35, 0.65); ctx.stroke();
        // Tick marks
        ctx.strokeStyle = '#181a18';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
          ctx.lineTo(cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
          ctx.stroke();
        }
        // Needle
        ctx.strokeStyle = '#c81c14';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(-0.2) * r * 0.72, cy + Math.sin(-0.2) * r * 0.72);
        ctx.stroke();
        ctx.fillStyle = '#1a1c1a';
        ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();
      }
    });

    MAT.liquids = ['#4dff7e', '#3cd8ff', '#ff6438', '#d9ff32'].map(function (hex, idx) {
      return createPbrMaterial({
        seed: 250 + idx, color: hex, altColor: hex, grimeColor: '#122018',
        style: 'glass', metalness: 0.05, roughMin: 0.12, roughMax: 0.25,
        emissive: hex, emissiveIntensity: 0.72
      });
    });

    // Illuminated console buttons (shared across console desk)
    MAT.btnGreen = createPbrMaterial({
      seed: 260, color: '#38f084', altColor: '#22c060', grimeColor: '#104022',
      style: 'glass', metalness: 0.1, roughMin: 0.2, roughMax: 0.35,
      emissive: '#28e070', emissiveIntensity: 1.1
    });
    MAT.btnAmber = createPbrMaterial({
      seed: 261, color: '#ffc230', altColor: '#d89218', grimeColor: '#583808',
      style: 'glass', metalness: 0.1, roughMin: 0.2, roughMax: 0.35,
      emissive: '#ffaa18', emissiveIntensity: 1.1
    });
    MAT.btnRed = createPbrMaterial({
      seed: 262, color: '#ff3a28', altColor: '#c82014', grimeColor: '#480a06',
      style: 'glass', metalness: 0.1, roughMin: 0.2, roughMax: 0.35,
      emissive: '#ff2818', emissiveIntensity: 1.2
    });
    MAT.btnCyan = createPbrMaterial({
      seed: 263, color: '#42e8ff', altColor: '#22b0d0', grimeColor: '#0e3c48',
      style: 'glass', metalness: 0.1, roughMin: 0.2, roughMax: 0.35,
      emissive: '#2cd8ff', emissiveIntensity: 1.1
    });

    // Character Materials (Shared across all zombies and soldiers!)
    MAT.zombieSkins = [
      createPbrMaterial({
        seed: 301, color: '#7d9268', altColor: '#667855', grimeColor: '#3a2c26',
        style: 'skin', veins: 0.7, metalness: 0.02, roughMin: 0.58, roughMax: 0.84,
        drawExtra: function (ctx, w, h, rng) {
          for (let i = 0; i < 14; i++) {
            ctx.fillStyle = 'rgba(85,12,10,0.42)';
            ctx.beginPath();
            ctx.arc(rng() * w, rng() * h, 4 + rng() * 12, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }),
      createPbrMaterial({
        seed: 302, color: '#869478', altColor: '#6b7561', grimeColor: '#3d2824',
        style: 'skin', veins: 0.65, metalness: 0.02, roughMin: 0.58, roughMax: 0.84,
        drawExtra: function (ctx, w, h, rng) {
          for (let i = 0; i < 12; i++) {
            ctx.fillStyle = 'rgba(75,10,8,0.45)';
            ctx.beginPath();
            ctx.arc(rng() * w, rng() * h, 3 + rng() * 10, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      })
    ];

    // 4 Office-Worker Torn Shirt Variants (bloodstains + rips + grime baked in!)
    const shirtPalettes = [
      ['#bfc4b8', '#9ea498', '#3c382f'], // dirty office white
      ['#7c94a8', '#62788b', '#303638'], // faded pale blue
      ['#a89d82', '#8a7f67', '#3a3428'], // stained khaki beige
      ['#94999c', '#777d80', '#333634']  // weathered office grey
    ];
    MAT.zombieShirts = shirtPalettes.map(function (pal, idx) {
      return createPbrMaterial({
        seed: 310 + idx, color: pal[0], altColor: pal[1], grimeColor: pal[2],
        style: 'fabric', metalness: 0.02, roughMin: 0.74, roughMax: 0.94,
        drawExtra: function (ctx, w, h, rng, height, rough) {
          // Blood splatter across lower-right chest & rips
          const cx = w * (0.44 + (idx % 2) * 0.14);
          const cy = h * 0.52;
          for (let i = 0; i < 24; i++) {
            const bx = cx + (rng() - 0.5) * 86;
            const by = cy + (rng() - 0.5) * 90;
            const br = 4 + rng() * 18;
            ctx.fillStyle = i < 8 ? 'rgba(92,10,8,0.78)' : 'rgba(122,16,12,0.50)';
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
            // Wet blood lowers roughness locally
            const ix = Math.floor(bx), iy = Math.floor(by);
            if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
              rough[iy * w + ix] = 0.25;
            }
          }
          // Subtle front button placket at u = 0.5
          ctx.fillStyle = 'rgba(30,28,24,0.28)';
          ctx.fillRect(w * 0.5 - 3, 0, 6, h);
          // Dark torn fabric slashes
          ctx.strokeStyle = 'rgba(42,16,14,0.85)';
          ctx.lineWidth = 3;
          for (let i = 0; i < 4; i++) {
            const rx = w * (0.35 + rng() * 0.30);
            const ry = h * (0.28 + rng() * 0.45);
            ctx.beginPath();
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx + 18 + rng() * 14, ry + (rng() - 0.5) * 14);
            ctx.stroke();
          }
        }
      });
    });

    const tiePalettes = [
      ['#781f22', '#4c1216'],
      ['#223552', '#182438'],
      ['#7a6224', '#4d3c14'],
      ['#363a42', '#525864']
    ];
    MAT.zombieTies = tiePalettes.map(function (pal, idx) {
      return createPbrMaterial({
        seed: 320 + idx, color: pal[0], altColor: pal[1], grimeColor: '#261814',
        style: 'tie', metalness: 0.05, roughMin: 0.52, roughMax: 0.78
      });
    });

    MAT.zombiePants = [
      createPbrMaterial({
        seed: 330, color: '#343734', altColor: '#272a28', grimeColor: '#1d1c16',
        style: 'fabric', metalness: 0.02, roughMin: 0.78, roughMax: 0.95
      }),
      createPbrMaterial({
        seed: 331, color: '#29303c', altColor: '#1f252e', grimeColor: '#1a1b18',
        style: 'fabric', metalness: 0.02, roughMin: 0.78, roughMax: 0.95
      })
    ];

    MAT.zombieBadge = createPbrMaterial({
      seed: 335, color: '#dde2dc', altColor: '#c4cac2', grimeColor: '#6a5848',
      style: 'metal', metalness: 0.06, roughMin: 0.24, roughMax: 0.46,
      drawExtra: function (ctx, w, h) {
        ctx.fillStyle = '#b42018';
        ctx.fillRect(0, 0, w, h * 0.24);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('STAFF ID', w * 0.5, h * 0.17);
        // Photo box
        ctx.fillStyle = '#7e8c84';
        ctx.fillRect(24, h * 0.30, 82, 92);
        ctx.fillStyle = '#38423c';
        ctx.beginPath(); ctx.arc(65, h * 0.45, 20, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(65, h * 0.70, 32, Math.PI, Math.PI * 2); ctx.fill();
        // Text lines
        ctx.fillStyle = '#222624';
        ctx.fillRect(120, h * 0.36, 112, 12);
        ctx.fillRect(120, h * 0.50, 90, 10);
        ctx.fillRect(120, h * 0.62, 102, 10);
        // Barcode
        for (let x = 24; x < w - 24; x += 6) {
          ctx.fillRect(x, h * 0.76, (x % 12 === 0) ? 4 : 2, 34);
        }
        // Blood smudge on corner
        ctx.fillStyle = 'rgba(110,14,10,0.55)';
        ctx.beginPath(); ctx.arc(w - 34, h - 32, 28, 0, Math.PI * 2); ctx.fill();
      }
    });

    MAT.woundWet = createPbrMaterial({
      seed: 336, color: '#640c0a', altColor: '#3a0605', grimeColor: '#1e0303',
      style: 'skin', metalness: 0.05, roughMin: 0.16, roughMax: 0.34, normalStrength: 3.4
    });

    MAT.hairDark = createPbrMaterial({
      seed: 337, color: '#28231e', altColor: '#1b1714', grimeColor: '#100e0c',
      style: 'fabric', metalness: 0.02, roughMin: 0.78, roughMax: 0.94
    });

    MAT.leatherBoot = createPbrMaterial({
      seed: 338, color: '#221f1c', altColor: '#171513', grimeColor: '#2d261c',
      style: 'metal', metalness: 0.10, roughMin: 0.46, roughMax: 0.74, scratches: 16
    });

    MAT.zombieEye = createPbrMaterial({
      seed: 339, color: '#c4cf9e', altColor: '#98a678', grimeColor: '#6a1814',
      style: 'skin', metalness: 0.05, roughMin: 0.14, roughMax: 0.28,
      emissive: '#3a4a20', emissiveIntensity: 0.35
    });

    MAT.soldierSkin = createPbrMaterial({
      seed: 340, color: '#c69372', altColor: '#ad7c5e', grimeColor: '#6a4e3a',
      style: 'skin', metalness: 0.02, roughMin: 0.54, roughMax: 0.76
    });

    MAT.soldierCamo = createPbrMaterial({
      seed: 341, color: '#424d39', altColor: '#2c3426', grimeColor: '#1f221b',
      style: 'camo', metalness: 0.02, roughMin: 0.76, roughMax: 0.94
    });

    MAT.soldierVest = createPbrMaterial({
      seed: 342, color: '#333b2f', altColor: '#262d23', grimeColor: '#1a1e18',
      style: 'fabric', metalness: 0.06, roughMin: 0.72, roughMax: 0.90
    });

    MAT.soldierHelmet = createPbrMaterial({
      seed: 343, color: '#3e4a38', altColor: '#2e382a', grimeColor: '#1e221b',
      style: 'metal', metalness: 0.14, roughMin: 0.56, roughMax: 0.78, scratches: 18
    });

    MAT.goggleLens = createPbrMaterial({
      seed: 344, color: '#243a48', altColor: '#14222b', grimeColor: '#0c161c',
      style: 'glass', metalness: 0.82, roughMin: 0.08, roughMax: 0.20,
      emissive: '#102838', emissiveIntensity: 0.25
    });

    // Turret Eye Template (textures reused; material cloned per turret so color toggles independently!)
    MAT.turretEyeTemplate = createPbrMaterial({
      seed: 350, color: '#ff3426', altColor: '#d01e14', grimeColor: '#480a08',
      style: 'glass', metalness: 0.18, roughMin: 0.08, roughMax: 0.20,
      emissive: '#ff2818', emissiveIntensity: 0.65,
      drawExtra: function (ctx, w, h) {
        const cx = w * 0.5, cy = h * 0.5;
        ctx.strokeStyle = 'rgba(255,220,200,0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, w * 0.34, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, w * 0.16, 0, Math.PI * 2); ctx.stroke();
      }
    });

    // -------------------------------------------------------------------------
    // Geometry Helpers & Merger (100% Three.js r128 compatible)
    // -------------------------------------------------------------------------
    function mergeGeos(list) {
      const prepared = [];
      let totalVerts = 0;

      for (let i = 0; i < list.length; i++) {
        let g = list[i];
        if (!g) continue;
        if (g.index) g = g.toNonIndexed();
        const pos = g.attributes.position;
        if (!pos || pos.count === 0) continue;
        if (!g.attributes.normal) g.computeVertexNormals();
        prepared.push(g);
        totalVerts += pos.count;
      }

      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const uvs = new Float32Array(totalVerts * 2);

      let offset3 = 0;
      let offset2 = 0;
      for (let i = 0; i < prepared.length; i++) {
        const g = prepared[i];
        const pos = g.attributes.position.array;
        const norm = g.attributes.normal.array;
        const uvAttr = g.attributes.uv;
        const count = g.attributes.position.count;

        positions.set(pos, offset3);
        normals.set(norm, offset3);
        if (uvAttr) {
          uvs.set(uvAttr.array, offset2);
        } else {
          for (let k = 0; k < count; k++) {
            uvs[offset2 + k * 2] = 0.5;
            uvs[offset2 + k * 2 + 1] = 0.5;
          }
        }
        offset3 += count * 3;
        offset2 += count * 2;
      }

      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      return out;
    }

    function scaleUVs(geo, sx, sy) {
      const uv = geo.attributes.uv;
      if (uv) {
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
        }
        uv.needsUpdate = true;
      }
      return geo;
    }

    function tx(geo, x, y, z, rx, ry, rz, sx, sy, sz) {
      if (sx !== undefined) geo.scale(sx, sy !== undefined ? sy : sx, sz !== undefined ? sz : sx);
      if (rx) geo.rotateX(rx);
      if (ry) geo.rotateY(ry);
      if (rz) geo.rotateZ(rz);
      if (x || y || z) geo.translate(x || 0, y || 0, z || 0);
      return geo;
    }

    // Tapered capsule built via LatheGeometry (no CapsuleGeometry in r128!)
    function makeCapsuleGeo(rBot, rTop, bodyLen, radSegs, capSegs) {
      const rs = radSegs || 12;
      const cs = capSegs || 5;
      const half = bodyLen * 0.5;
      const pts = [];
      for (let i = 0; i <= cs; i++) {
        const a = -Math.PI * 0.5 + (i / cs) * (Math.PI * 0.5);
        pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * rBot), -half + Math.sin(a) * rBot));
      }
      for (let i = 0; i <= cs; i++) {
        const a = (i / cs) * (Math.PI * 0.5);
        pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * rTop), half + Math.sin(a) * rTop));
      }
      return new THREE.LatheGeometry(pts, rs);
    }

    // Anatomical lathe from [radius, y] pairs (bottom to top), optionally elliptical
    function makeLimbLathe(pairs, radSegs, scaleX, scaleZ) {
      const pts = pairs.map(function (p) {
        return new THREE.Vector2(Math.max(0.002, p[0]), p[1]);
      });
      const g = new THREE.LatheGeometry(pts, radSegs || 12);
      if ((scaleX && scaleX !== 1) || (scaleZ && scaleZ !== 1)) {
        g.scale(scaleX || 1, 1, scaleZ || 1);
        g.computeVertexNormals();
      }
      return g;
    }

    // Chamfered / beveled mechanical box via ExtrudeGeometry with normalized UVs
    function makeBeveledBox(w, h, d, bevel, uvScale) {
      const b = Math.min(bevel || 1.0, w * 0.2, h * 0.2, d * 0.2);
      const hw = w * 0.5 - b;
      const hh = h * 0.5 - b;
      const sh = new THREE.Shape();
      sh.moveTo(-hw, -hh);
      sh.lineTo(hw, -hh);
      sh.lineTo(hw, hh);
      sh.lineTo(-hw, hh);
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, {
        depth: Math.max(0.1, d - b * 2),
        bevelEnabled: true,
        bevelThickness: b,
        bevelSize: b,
        bevelSegments: 1,
        curveSegments: 1
      });
      g.translate(0, 0, -(d - b * 2) * 0.5);
      const uvs = 1 / (uvScale || 24);
      scaleUVs(g, uvs, uvs);
      return g;
    }

    function makePipeGeo(ptsArr, radius, tubSegs, radSegs) {
      const vecs = ptsArr.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); });
      const curve = new THREE.CatmullRomCurve3(vecs);
      const g = new THREE.TubeGeometry(curve, tubSegs || 14, radius, radSegs || 8, false);
      scaleUVs(g, 2, 1);
      return g;
    }

    function addValveParts(steelList, redList, x, y, z, rx, ry, rz, r) {
      const rad = r || 7.5;
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)),
        new THREE.Vector3(1, 1, 1)
      );
      const bonnet = new THREE.CylinderGeometry(rad * 0.34, rad * 0.44, rad * 0.75, 8);
      bonnet.translate(0, rad * 0.35, 0);
      bonnet.applyMatrix4(m);
      steelList.push(bonnet);

      const stem = new THREE.CylinderGeometry(rad * 0.14, rad * 0.14, rad * 0.9, 6);
      stem.translate(0, rad * 0.8, 0);
      stem.applyMatrix4(m);
      steelList.push(stem);

      const wheel = new THREE.TorusGeometry(rad, rad * 0.14, 6, 14);
      wheel.rotateX(Math.PI * 0.5);
      wheel.translate(0, rad * 1.25, 0);
      wheel.applyMatrix4(m);
      redList.push(wheel);

      for (let i = 0; i < 4; i++) {
        const sp = new THREE.CylinderGeometry(rad * 0.09, rad * 0.09, rad * 1.9, 5);
        sp.rotateZ(Math.PI * 0.5);
        sp.rotateY((i / 4) * Math.PI);
        sp.translate(0, rad * 1.25, 0);
        sp.applyMatrix4(m);
        redList.push(sp);
      }
    }

    function addBoltRing(list, radius, y, count, boltR, boltH) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const b = new THREE.CylinderGeometry(boltR, boltR, boltH, 6);
        b.translate(Math.cos(a) * radius, y, Math.sin(a) * radius);
        list.push(b);
      }
    }

    function makeMesh(geo, mat, castShadow) {
      const m = new THREE.Mesh(geo, mat);
      const cs = castShadow !== undefined ? castShadow : !mat.transparent;
      m.castShadow = cs;
      m.receiveShadow = true;
      return m;
    }

    // -------------------------------------------------------------------------
    // Shared Geometry Caches (Allocated Once, Reused Across Calls)
    // -------------------------------------------------------------------------
    const CACHE = {};

    // =========================================================================
    // 1. TURRET
    // =========================================================================
    function getTurretCache() {
      if (CACHE.turret) return CACHE.turret;

      const baseDark = [];
      const baseSteel = [];
      const baseHazard = [];

      // Floor mounting collar & 3 splayed heavy armored tripod legs (feet flush at y=0)
      baseDark.push(tx(new THREE.CylinderGeometry(11.5, 13.5, 4, 12), 0, 2, 0));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const ca = Math.cos(a), sa = Math.sin(a);
        // Foot pad flush at y = 0..2.5
        baseDark.push(tx(new THREE.CylinderGeometry(5.5, 6.8, 2.5, 8), ca * 22, 1.25, sa * 22));
        // Anchor bolts on foot
        baseSteel.push(tx(new THREE.CylinderGeometry(0.9, 0.9, 3.4, 6), ca * 24.5, 1.7, sa * 24.5));
        // Diagonal leg strut from foot (22, 2.5) to upper pedestal collar (9, 26)
        const legVec = new THREE.Vector3(ca * (9 - 22), 26 - 2.5, sa * (9 - 22));
        const legLen = legVec.length();
        const strut = new THREE.CylinderGeometry(2.6, 3.6, legLen, 8);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), legVec.clone().normalize());
        const mat4 = new THREE.Matrix4().compose(
          new THREE.Vector3(ca * 15.5, 14.25, sa * 15.5), q, new THREE.Vector3(1, 1, 1)
        );
        strut.applyMatrix4(mat4);
        baseDark.push(strut);

        // Hydraulic cross-brace
        const brace = new THREE.CylinderGeometry(1.3, 1.3, 16, 6);
        const bv = new THREE.Vector3(ca * -14, 11, sa * -14);
        const bq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), bv.clone().normalize());
        brace.applyMatrix4(new THREE.Matrix4().compose(
          new THREE.Vector3(ca * 11, 7.5, sa * 11), bq, new THREE.Vector3(1, 1, 1)
        ));
        baseSteel.push(brace);
      }

      // Central hydraulic pedestal column & azimuth turret bearing ring
      baseDark.push(tx(new THREE.CylinderGeometry(9.5, 11.5, 28, 14), 0, 16, 0));
      baseHazard.push(tx(new THREE.CylinderGeometry(10.6, 10.6, 4.5, 14), 0, 27.5, 0));
      baseSteel.push(tx(new THREE.CylinderGeometry(12.2, 12.6, 4.5, 16), 0, 32, 0));
      addBoltRing(baseSteel, 11.2, 34.6, 10, 0.75, 1.4);

      // U-shaped steel trunnion yoke rising to y = 42
      baseDark.push(tx(makeBeveledBox(24, 3.6, 14, 0.8, 20), 0, 35.8, 0));
      for (let s = -1; s <= 1; s += 2) {
        baseDark.push(tx(makeBeveledBox(3.4, 9.5, 11, 0.7, 20), s * 11.5, 40.5, 0));
        baseSteel.push(tx(new THREE.CylinderGeometry(2.6, 2.6, 4.4, 10), s * 11.5, 42, 0, 0, 0, Math.PI * 0.5));
      }

      // Head geometries (in head local space, origin at y=42 above floor, looks along -z)
      const headArmor = [];
      const headGun = [];
      const headSteel = [];
      const headAmmo = [];
      const headBrass = [];

      // Main armored receiver housing (chamfered) + sloped front glacis + rear counterweight
      headArmor.push(tx(makeBeveledBox(21, 17, 30, 1.8, 24), 0, 0.5, -2));
      headArmor.push(tx(makeBeveledBox(17, 13, 10, 1.5, 24), 0, 0, -17.5));
      headArmor.push(tx(makeBeveledBox(18, 12, 11, 1.2, 24), 0, 1, 14.5));
      // Side cooling vent louvers & armor cheek plates
      for (let s = -1; s <= 1; s += 2) {
        headSteel.push(tx(makeBeveledBox(1.8, 11, 18, 0.4, 18), s * 11.2, 0.5, -1));
      }
      // Rear heatsink fins
      for (let i = -3; i <= 3; i++) {
        headGun.push(tx(new THREE.BoxGeometry(1.0, 9.5, 3.2), i * 2.3, 1, 20.8));
      }

      // Twin heavy barrels with perforated jackets, fluted barrels & slotted muzzle brakes
      for (let s = -1; s <= 1; s += 2) {
        const bx = s * 5.2;
        const by = 1.5;
        // Heavy breech collar
        headSteel.push(tx(new THREE.CylinderGeometry(3.2, 3.6, 6, 10), bx, by, -21, Math.PI * 0.5));
        // Ventilated cooling jacket
        headGun.push(tx(new THREE.CylinderGeometry(2.7, 2.8, 18, 10), bx, by, -31, Math.PI * 0.5));
        // Cooling rings along jacket
        for (let rz = -25; rz >= -38; rz -= 4.2) {
          headSteel.push(tx(new THREE.CylinderGeometry(3.05, 3.05, 1.1, 10), bx, by, rz, Math.PI * 0.5));
        }
        // Main rifled barrel
        headGun.push(tx(new THREE.CylinderGeometry(1.75, 2.0, 15, 10), bx, by, -46, Math.PI * 0.5));
        // Slotted heavy muzzle brake (ends at z = -59.0)
        headGun.push(tx(new THREE.CylinderGeometry(2.6, 2.3, 6.2, 8), bx, by, -55.9, Math.PI * 0.5));
        headSteel.push(tx(new THREE.CylinderGeometry(2.85, 2.85, 1.2, 8), bx, by, -53.2, Math.PI * 0.5));
        headSteel.push(tx(new THREE.CylinderGeometry(2.85, 2.85, 1.2, 8), bx, by, -58.4, Math.PI * 0.5));
      }
      // Twin-barrel stabilizer bridge & recoil spring rods
      headSteel.push(tx(makeBeveledBox(14.5, 4.4, 3.0, 0.5, 16), 0, 1.5, -39));
      headSteel.push(tx(new THREE.CylinderGeometry(1.1, 1.1, 19, 8), 0, -2.5, -30, Math.PI * 0.5));

      // Side-mounted olive ammo box on left flank (-x)
      headSteel.push(tx(makeBeveledBox(4.5, 2.2, 12, 0.3, 14), -13.2, -5.5, -1));
      headAmmo.push(tx(makeBeveledBox(11, 14, 17, 1.0, 20), -17.5, -1.5, -1));
      // Lid clasps
      headGun.push(tx(new THREE.BoxGeometry(1.2, 3.2, 2.4), -23.1, 2.5, -5.5));
      headGun.push(tx(new THREE.BoxGeometry(1.2, 3.2, 2.4), -23.1, 2.5, 3.5));

      // Curved linked brass cartridge ammo belt arching from ammo box top into receiver feed port
      const beltCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-17.5, 5.2, -3.5),
        new THREE.Vector3(-16.2, 9.2, -4.5),
        new THREE.Vector3(-13.2, 8.6, -5.0),
        new THREE.Vector3(-10.5, 4.2, -5.0)
      ]);
      const beltCount = 11;
      for (let i = 0; i < beltCount; i++) {
        const u = i / (beltCount - 1);
        const pt = beltCurve.getPoint(u);
        const tan = beltCurve.getTangent(u);
        const binorm = new THREE.Vector3(0, 0, 1);
        const norm = new THREE.Vector3().crossVectors(tan, binorm).normalize();
        const rotM = new THREE.Matrix4().makeBasis(tan, norm, binorm);
        rotM.setPosition(pt);
        // Brass shell aligned along Z (feeding sideways)
        const shell = new THREE.CylinderGeometry(0.45, 0.52, 4.2, 6);
        shell.rotateX(Math.PI * 0.5);
        shell.applyMatrix4(rotM);
        headBrass.push(shell);
        // Dark steel belt link
        const link = new THREE.BoxGeometry(1.0, 0.7, 2.0);
        link.applyMatrix4(rotM);
        headGun.push(link);
      }

      // Top armored optical sensor pod housing
      headArmor.push(tx(makeBeveledBox(11.5, 8.5, 13, 1.1, 18), 0, 12.2, -8.5));
      // Protective brow sun-hood over eye
      headGun.push(tx(makeBeveledBox(12.2, 1.6, 5.2, 0.3, 14), 0, 16.4, -14.8));
      // Recessed metallic lens bezel ring (facing -z)
      headSteel.push(tx(new THREE.TorusGeometry(3.4, 0.75, 6, 14), 0, 12.2, -15.0));
      // Secondary small laser rangefinder aperture
      headGun.push(tx(new THREE.CylinderGeometry(1.15, 1.15, 2.2, 8), 3.8, 12.2, -15.2, Math.PI * 0.5));

      const eyeGeo = new THREE.SphereGeometry(3.1, 12, 10);
      eyeGeo.scale(1, 1, 0.55);

      CACHE.turret = {
        baseDark: mergeGeos(baseDark),
        baseSteel: mergeGeos(baseSteel),
        baseHazard: mergeGeos(baseHazard),
        headArmor: mergeGeos(headArmor),
        headGun: mergeGeos(headGun),
        headSteel: mergeGeos(headSteel),
        headAmmo: mergeGeos(headAmmo),
        headBrass: mergeGeos(headBrass),
        eyeGeo: eyeGeo
      };
      return CACHE.turret;
    }

    function turret() {
      const c = getTurretCache();
      const root = new THREE.Group();
      root.name = 'turret';

      root.add(makeMesh(c.baseDark, MAT.steelDark));
      root.add(makeMesh(c.baseSteel, MAT.steelIndustrial));
      root.add(makeMesh(c.baseHazard, MAT.hazardYellow));

      const head = new THREE.Group();
      head.name = 'turretHead';
      head.position.set(0, 42, 0);

      head.add(makeMesh(c.headArmor, MAT.turretArmor));
      head.add(makeMesh(c.headGun, MAT.gunmetalDark));
      head.add(makeMesh(c.headSteel, MAT.steelIndustrial));
      head.add(makeMesh(c.headAmmo, MAT.ammoBox));
      head.add(makeMesh(c.headBrass, MAT.brassAmmo));

      // Cloned material per turret so east/west eye colors toggle independently!
      const eyeMat = MAT.turretEyeTemplate.clone();
      const eye = makeMesh(c.eyeGeo, eyeMat, false);
      eye.name = 'turretEye';
      eye.position.set(0, 12.2, -15.0);
      head.add(eye);

      root.add(head);

      const muzzle = new THREE.Vector3(0, 1.5, -59.2);
      root.userData.head = head;
      root.userData.eye = eye;
      root.userData.muzzle = muzzle;
      head.userData.eye = eye;
      head.userData.muzzle = muzzle;

      return root;
    }

    // =========================================================================
    // 2. ZOMBIE (Office Worker, 72" tall, Lathe/Capsule/Sphere anatomy, < 5k tris)
    // =========================================================================
    function getZombieCache() {
      if (CACHE.zombie) return CACHE.zombie;

      // Sculpted human head (lathe + jaw + brow + nose + ears + eyes + messy hair)
      // World height: chin ~62.5, crown ~71.6, hair top = 72.0!
      const headSkin = [];
      const headLathe = makeLimbLathe([
        [0.1, 62.5], [1.6, 63.0], [2.4, 64.2], [2.85, 65.8],
        [3.15, 67.6], [3.2, 69.4], [2.7, 70.9], [1.5, 71.55], [0.1, 71.7]
      ], 14, 0.96, 1.15);
      headSkin.push(headLathe);
      // Neck
      headSkin.push(makeLimbLathe([
        [2.35, 59.0], [2.05, 60.5], [1.95, 62.2], [2.05, 63.6]
      ], 10, 1.0, 1.0));
      // Nose
      headSkin.push(tx(makeCapsuleGeo(0.45, 0.28, 1.4, 6, 3), 0, 66.8, -3.55, 0.32));
      // Brow ridge
      headSkin.push(tx(makeCapsuleGeo(0.55, 0.55, 3.2, 6, 3), 0, 68.1, -3.2, 0, 0, Math.PI * 0.5));
      // Ears
      for (let s = -1; s <= 1; s += 2) {
        headSkin.push(tx(new THREE.SphereGeometry(0.85, 6, 5), s * 3.05, 67.0, -0.2, 0, 0, 0, 0.45, 1.1, 0.8));
      }

      // Messy office-worker hair cap (reaches exact y = 72.0)
      const hairGeos = [];
      const hairCap = makeLimbLathe([
        [3.12, 68.0], [3.32, 69.5], [2.95, 71.0], [1.85, 71.85], [0.1, 72.0]
      ], 12, 0.98, 1.16);
      hairCap.translate(0, 0, 0.22);
      hairGeos.push(hairCap);
      // Sideburns / messy strands
      for (let s = -1; s <= 1; s += 2) {
        hairGeos.push(tx(makeCapsuleGeo(0.45, 0.75, 2.2, 6, 2), s * 2.85, 67.8, -0.5, 0.1, 0, s * 0.15));
      }

      // Eyes & bloody slack mouth + facial wound
      const eyeGeos = [];
      for (let s = -1; s <= 1; s += 2) {
        eyeGeos.push(tx(new THREE.SphereGeometry(0.52, 7, 6), s * 1.18, 67.45, -3.18));
      }

      // Sculpted torso (dress shirt) + open collar
      const torsoShirt = [];
      const torsoLathe = makeLimbLathe([
        [4.2, 40.4], [5.4, 42.0], [5.8, 45.5], [6.4, 49.5],
        [7.2, 54.0], [7.6, 57.5], [6.2, 59.6], [3.3, 60.4], [2.3, 60.4]
      ], 14, 1.15, 0.76);
      torsoShirt.push(torsoLathe);
      // Open shirt collar points
      for (let s = -1; s <= 1; s += 2) {
        torsoShirt.push(tx(makeCapsuleGeo(0.55, 0.9, 3.0, 6, 2), s * 2.2, 59.8, -2.2, 0.45, s * 0.3, s * 0.55));
      }
      // Torn shirt hem flaps hanging slightly over belt
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        const fl = makeCapsuleGeo(0.5, 1.1, 2.8 + (i % 2) * 1.1, 5, 2);
        tx(fl, Math.cos(a) * 6.0, 39.8, Math.sin(a) * 4.4, 0, 0, 0, 1, 1, 0.45);
        torsoShirt.push(fl);
      }

      // Pelvis / hips (trousers) + belt
      const pelvisGeos = [];
      pelvisGeos.push(makeLimbLathe([
        [4.8, 35.2], [6.1, 37.0], [6.3, 39.5], [5.7, 41.4], [4.2, 41.6]
      ], 12, 1.12, 0.78));

      const beltGeos = [];
      beltGeos.push(tx(makeLimbLathe([
        [6.1, 40.6], [6.15, 42.2]
      ], 12, 1.13, 0.80), 0, 0, 0));

      // Crooked office necktie (knot + hanging blade built with smooth tapered capsules/lathe)
      const tieGeos = [];
      tieGeos.push(tx(new THREE.SphereGeometry(1.15, 7, 6), 0, 58.6, -5.3, 0, 0, 0, 1.0, 1.1, 0.7));
      const tieBlade = makeLimbLathe([
        [0.15, 0], [1.45, 2.2], [1.2, 8.0], [0.75, 13.5], [0.6, 15.0]
      ], 6, 1.05, 0.26);
      tx(tieBlade, 0.45, 43.6, -5.85, 0.035, 0, -0.07);
      tieGeos.push(tieBlade);

      // Corporate ID badge on left chest + lanyard strap
      const badgeGeos = [];
      badgeGeos.push(tx(makeBeveledBox(3.4, 4.4, 0.45, 0.12, 5), -3.8, 51.0, -4.75, 0.08, 0.22, -0.08));
      const lanyardGeos = [];
      lanyardGeos.push(makePipeGeo([
        [-2.2, 59.8, -3.5], [-3.4, 56.2, -5.0], [-3.8, 53.2, -4.8],
        [-2.9, 56.0, -5.1], [2.2, 59.8, -3.5]
      ], 0.22, 12, 5));

      // Visceral wounds on face, torso & neck
      const woundGeos = [];
      // Bloody slack mouth cavity
      woundGeos.push(tx(new THREE.SphereGeometry(0.95, 7, 5), 0, 64.5, -3.2, 0, 0, 0, 1.25, 0.72, 0.5));
      // Cheek laceration
      woundGeos.push(tx(makeCapsuleGeo(0.32, 0.28, 1.9, 5, 2), 1.85, 65.8, -2.75, 0.2, -0.4, 0.6));
      // Chest/abdomen bite wound
      woundGeos.push(tx(new THREE.SphereGeometry(1.9, 8, 6), 2.8, 49.2, -4.55, 0, 0, 0, 1.2, 0.85, 0.35));
      // Shoulder gash
      woundGeos.push(tx(makeCapsuleGeo(0.55, 0.45, 3.2, 6, 2), -5.6, 56.2, -4.3, 0.1, 0.3, -0.5));

      // Arms (origin at shoulder pivot y = 57.0, hanging along -y at rotation 0!)
      // Left arm: torn short sleeve exposing scarred pale arm + forearm wound
      // Right arm: tattered long sleeve rolled past elbow + scarred wrist/hand
      function buildZombieArm(isLeft) {
        const sleeve = [];
        const skin = [];
        const wounds = [];

        // Deltoid cap + upper sleeve
        sleeve.push(tx(new THREE.SphereGeometry(2.55, 10, 8), 0, 0, 0));
        const sleeveEnd = isLeft ? -8.5 : -13.5;
        sleeve.push(makeLimbLathe([
          [isLeft ? 2.15 : 1.95, sleeveEnd],
          [2.25, sleeveEnd * 0.5],
          [2.45, -1.0],
          [2.2, 0.8]
        ], 10, 1.0, 1.05));

        // Exposed arm continuing smoothly down to wrist at y = -23.0
        skin.push(makeLimbLathe([
          [1.25, -23.0],
          [1.55, -19.0],
          [1.85, -14.5],
          [1.82, -12.0],
          [2.05, sleeveEnd + 1.0]
        ], 10, 0.95, 1.05));

        // Sculpted hand (palm + thumb + curled zombie fingers, down to y = -27.5)
        skin.push(tx(new THREE.SphereGeometry(1.45, 8, 6), 0, -24.4, -0.2, 0, 0, 0, 0.72, 1.35, 0.95));
        // Curled finger cluster
        skin.push(tx(makeCapsuleGeo(0.72, 0.95, 2.2, 7, 3), 0, -26.3, -0.75, 0.45, 0, 0, 0.85, 1, 0.7));
        // Thumb
        skin.push(tx(makeCapsuleGeo(0.36, 0.45, 1.6, 6, 2), isLeft ? 0.65 : -0.65, -24.8, -1.15, 0.55, 0, isLeft ? -0.35 : 0.35));

        if (isLeft) {
          wounds.push(tx(makeCapsuleGeo(0.45, 0.38, 3.2, 6, 2), -1.1, -15.5, -1.1, 0.1, 0, 0.25));
        } else {
          wounds.push(tx(new THREE.SphereGeometry(0.95, 6, 5), 0.7, -20.5, -1.0, 0, 0, 0, 0.8, 1.3, 0.5));
        }

        return {
          sleeve: mergeGeos(sleeve),
          skin: mergeGeos(skin),
          wounds: mergeGeos(wounds)
        };
      }

      // Legs (origin at hip pivot y = 37.5, hanging down to sole at y = -37.5 -> world y = 0!)
      function buildZombieLeg(isLeft) {
        const pants = [];
        const skin = [];
        const shoes = [];
        const wounds = [];

        // Hip joint cap inside pelvis
        pants.push(tx(new THREE.SphereGeometry(3.25, 10, 8), 0, 0, 0));

        if (isLeft) {
          // Intact crumpled trouser leg down to ankle (-33.5)
          pants.push(makeLimbLathe([
            [1.95, -33.5], [2.35, -26.5], [2.45, -20.0],
            [2.55, -17.0], [2.95, -9.0], [3.3, -1.0]
          ], 10, 0.96, 1.08));
        } else {
          // Right trouser torn below knee (-21.0) exposing pale bruised shin!
          pants.push(makeLimbLathe([
            [2.45, -21.0], [2.55, -17.0], [2.95, -9.0], [3.3, -1.0]
          ], 10, 0.96, 1.08));
          skin.push(makeLimbLathe([
            [1.55, -33.5], [1.95, -28.0], [2.30, -23.5], [2.25, -19.5]
          ], 10, 0.94, 1.05));
          wounds.push(tx(new THREE.SphereGeometry(1.15, 7, 5), 0.4, -25.5, -1.85, 0, 0, 0, 0.9, 1.4, 0.45));
        }

        // Sculpted leather dress shoe (ankle -33.5 down to sole flush at -37.5, toe toward -z)
        shoes.push(tx(new THREE.CylinderGeometry(1.8, 2.0, 3.2, 8), 0, -35.2, 0.3));
        shoes.push(tx(makeCapsuleGeo(1.75, 1.5, 5.4, 8, 4), 0, -35.8, -2.6, Math.PI * 0.5, 0, 0, 1.05, 1.0, 0.95));
        // Flat sole rim flush at y = -37.5
        shoes.push(tx(makeBeveledBox(3.7, 1.1, 9.6, 0.25, 12), 0, -36.95, -2.0));

        return {
          pants: mergeGeos(pants),
          skin: skin.length ? mergeGeos(skin) : null,
          shoes: mergeGeos(shoes),
          wounds: wounds.length ? mergeGeos(wounds) : null
        };
      }

      CACHE.zombie = {
        headSkin: mergeGeos(headSkin),
        hair: mergeGeos(hairGeos),
        eyes: mergeGeos(eyeGeos),
        torsoShirt: mergeGeos(torsoShirt),
        pelvis: mergeGeos(pelvisGeos),
        belt: mergeGeos(beltGeos),
        tie: mergeGeos(tieGeos),
        badge: mergeGeos(badgeGeos),
        lanyard: mergeGeos(lanyardGeos),
        wounds: mergeGeos(woundGeos),
        leftArm: buildZombieArm(true),
        rightArm: buildZombieArm(false),
        leftLeg: buildZombieLeg(true),
        rightLeg: buildZombieLeg(false)
      };
      return CACHE.zombie;
    }

    function zombie(seed) {
      const c = getZombieCache();
      const sIdx = Math.abs(Math.floor(seed !== undefined ? seed : 0));
      const skinMat = MAT.zombieSkins[sIdx % MAT.zombieSkins.length];
      const shirtMat = MAT.zombieShirts[sIdx % MAT.zombieShirts.length];
      const tieMat = MAT.zombieTies[(sIdx + 1) % MAT.zombieTies.length];
      const pantsMat = MAT.zombiePants[sIdx % MAT.zombiePants.length];

      const root = new THREE.Group();
      root.name = 'zombie';

      // Static torso + head group (all shared geos & mats!)
      root.add(makeMesh(c.headSkin, skinMat));
      root.add(makeMesh(c.hair, MAT.hairDark));
      root.add(makeMesh(c.eyes, MAT.zombieEye));
      root.add(makeMesh(c.torsoShirt, shirtMat));
      root.add(makeMesh(c.pelvis, pantsMat));
      root.add(makeMesh(c.belt, MAT.leatherBoot));
      root.add(makeMesh(c.tie, tieMat));
      root.add(makeMesh(c.badge, MAT.zombieBadge));
      root.add(makeMesh(c.lanyard, MAT.steelDark));
      root.add(makeMesh(c.wounds, MAT.woundWet));

      // Arms [left (-x), right (+x)], hanging along -y at rotation 0
      const leftArm = new THREE.Group();
      leftArm.name = 'leftArm';
      leftArm.position.set(-9.2, 57.0, 0);
      leftArm.add(makeMesh(c.leftArm.sleeve, shirtMat));
      leftArm.add(makeMesh(c.leftArm.skin, skinMat));
      leftArm.add(makeMesh(c.leftArm.wounds, MAT.woundWet));

      const rightArm = new THREE.Group();
      rightArm.name = 'rightArm';
      rightArm.position.set(9.2, 57.0, 0);
      rightArm.add(makeMesh(c.rightArm.sleeve, shirtMat));
      rightArm.add(makeMesh(c.rightArm.skin, skinMat));
      rightArm.add(makeMesh(c.rightArm.wounds, MAT.woundWet));

      // Legs [left (-x), right (+x)], pivot at hip y = 37.5
      const leftLeg = new THREE.Group();
      leftLeg.name = 'leftLeg';
      leftLeg.position.set(-4.6, 37.5, 0);
      leftLeg.add(makeMesh(c.leftLeg.pants, pantsMat));
      leftLeg.add(makeMesh(c.leftLeg.shoes, MAT.leatherBoot));

      const rightLeg = new THREE.Group();
      rightLeg.name = 'rightLeg';
      rightLeg.position.set(4.6, 37.5, 0);
      rightLeg.add(makeMesh(c.rightLeg.pants, pantsMat));
      rightLeg.add(makeMesh(c.rightLeg.skin, skinMat));
      rightLeg.add(makeMesh(c.rightLeg.shoes, MAT.leatherBoot));
      rightLeg.add(makeMesh(c.rightLeg.wounds, MAT.woundWet));

      root.add(leftArm, rightArm, leftLeg, rightLeg);
      root.userData.legs = [leftLeg, rightLeg];
      root.userData.arms = [leftArm, rightArm];

      return root;
    }

    // =========================================================================
    // 3. SOLDIER (Same rig as zombie, helmet, ballistic vest, tactical rifle)
    // =========================================================================
    function getSoldierCache() {
      if (CACHE.soldier) return CACHE.soldier;

      // Head + neck (anatomical lathe/capsule)
      const headSkin = [];
      headSkin.push(makeLimbLathe([
        [0.1, 62.6], [1.7, 63.1], [2.5, 64.3], [2.9, 65.9],
        [3.15, 67.6], [3.15, 69.3], [2.6, 70.8], [1.4, 71.4], [0.1, 71.5]
      ], 14, 0.96, 1.14));
      headSkin.push(makeLimbLathe([
        [2.5, 59.0], [2.15, 60.6], [2.05, 62.2], [2.15, 63.6]
      ], 10, 1.0, 1.0));
      headSkin.push(tx(makeCapsuleGeo(0.45, 0.28, 1.35, 6, 2), 0, 66.8, -3.55, 0.28));

      // Combat helmet (PASGT/MICH dome with flared rear rim, NVG bracket, chinstrap)
      const helmetGeos = [];
      const helmetShell = makeLimbLathe([
        [3.95, 67.4], [4.05, 68.4], [3.95, 69.8], [3.55, 71.3],
        [2.6, 72.5], [1.3, 73.15], [0.1, 73.3]
      ], 16, 1.04, 1.18);
      helmetShell.translate(0, 0, 0.25);
      helmetGeos.push(helmetShell);

      // Tactical goggles + NVG mount + chinstrap
      const goggleFrame = [];
      const goggleGlass = [];
      goggleFrame.push(tx(makeBeveledBox(5.2, 2.3, 1.6, 0.4, 10), 0, 67.5, -3.75));
      goggleFrame.push(tx(makeBeveledBox(1.8, 1.9, 1.2, 0.2, 10), 0, 69.8, -4.35)); // NVG mount
      goggleGlass.push(tx(makeBeveledBox(4.5, 1.6, 0.8, 0.2, 10), 0, 67.5, -4.28));
      // Chinstrap
      goggleFrame.push(makePipeGeo([
        [-3.4, 67.5, -0.4], [-2.5, 64.2, -1.8], [0, 62.6, -2.5], [2.5, 64.2, -1.8], [3.4, 67.5, -0.4]
      ], 0.25, 12, 5));

      // Torso (camo combat shirt + contoured ballistic plate carrier vest + MOLLE pouches + radio)
      const torsoCamo = [];
      torsoCamo.push(makeLimbLathe([
        [4.5, 40.4], [5.8, 42.2], [6.2, 46.0], [6.8, 50.5],
        [7.6, 55.0], [7.9, 58.0], [6.4, 59.8], [3.4, 60.5], [2.4, 60.5]
      ], 14, 1.15, 0.78));
      // Pelvis camo
      torsoCamo.push(makeLimbLathe([
        [5.0, 35.2], [6.3, 37.0], [6.5, 39.6], [5.9, 41.4], [4.4, 41.6]
      ], 12, 1.12, 0.80));

      const vestGeos = [];
      // Contoured chest/back armor torso wrap
      vestGeos.push(makeLimbLathe([
        [6.5, 42.5], [7.0, 45.5], [7.45, 50.0], [7.95, 54.5], [7.7, 57.6], [6.2, 58.5]
      ], 14, 1.12, 0.86));
      // Padded shoulder straps
      for (let s = -1; s <= 1; s += 2) {
        vestGeos.push(tx(makeCapsuleGeo(1.4, 1.4, 5.2, 8, 3), s * 5.2, 59.0, 0, Math.PI * 0.5, 0, 0, 1.2, 1.0, 0.55));
      }
      // 3 front MOLLE rifle magazine pouches
      for (let i = -1; i <= 1; i++) {
        vestGeos.push(tx(makeBeveledBox(2.9, 5.4, 2.2, 0.35, 12), i * 3.3, 46.2, -6.9, -0.05));
      }
      // Upper chest admin pouch + side utility pouches + tactical belt
      vestGeos.push(tx(makeBeveledBox(6.8, 3.6, 1.4, 0.3, 12), 0, 53.5, -6.9));
      vestGeos.push(tx(makeBeveledBox(2.2, 5.0, 3.6, 0.35, 12), -8.8, 46.5, -0.5));
      vestGeos.push(tx(makeBeveledBox(2.2, 4.4, 3.2, 0.35, 12), 8.8, 46.5, -0.5));

      const gearDark = [];
      // Tactical belt + buckle
      gearDark.push(tx(makeLimbLathe([[6.5, 40.4], [6.55, 42.4]], 12, 1.13, 0.84), 0, 0, 0));
      gearDark.push(tx(makeBeveledBox(3.4, 2.5, 1.0, 0.2, 10), 0, 41.4, -5.6));
      // Radio + whip antenna behind left shoulder
      gearDark.push(tx(makeBeveledBox(2.6, 5.5, 2.0, 0.3, 10), -5.6, 53.0, 6.2));
      gearDark.push(tx(new THREE.CylinderGeometry(0.16, 0.24, 14.5, 5), -6.2, 62.5, 6.4, 0.12, 0, 0.08));

      // Soldier Arms (pivot at y = 57.0, hanging along -y at rotation 0)
      function buildSoldierArm(isRight) {
        const camo = [];
        const gloves = [];
        const rifleGun = [];
        const rifleSteel = [];

        camo.push(tx(new THREE.SphereGeometry(2.75, 10, 8), 0, 0, 0));
        camo.push(makeLimbLathe([
          [1.65, -22.5], [1.95, -18.5], [2.2, -13.5], [2.45, -7.0], [2.65, -1.0]
        ], 10, 1.0, 1.05));
        // Tactical gloved hand (y = -22.5 to -27.2)
        gloves.push(tx(new THREE.SphereGeometry(1.55, 8, 6), 0, -24.2, -0.1, 0, 0, 0, 0.8, 1.35, 0.95));
        gloves.push(tx(makeCapsuleGeo(0.75, 0.95, 2.0, 7, 3), 0, -26.0, -0.65, 0.4, 0, 0, 0.85, 1, 0.72));

        // Assault rifle mounted in right arm pivot!
        // Barrel points along arm-local -Y, top rail faces -Z, magazine faces +Z:
        // -> At rot 0: carried naturally at right side (muzzle at world y ~ 13", no floor clip).
        // -> At rot +1.45: leveled forward aiming straight along -Z, optics UP (+Y), mag DOWN (-Y)!
        if (isRight) {
          const rx = -0.25;
          const rz = -2.4;
          // Collapsible buttstock (near upper arm so it shoulders cleanly when raised)
          rifleGun.push(tx(makeBeveledBox(1.8, 7.5, 4.4, 0.35, 12), rx, -8.5, 1.0 + rz));
          // Buffer tube
          rifleGun.push(tx(new THREE.CylinderGeometry(0.72, 0.72, 5.5, 8), rx, -13.5, -0.3 + rz));
          // Upper & lower receiver
          rifleGun.push(tx(makeBeveledBox(2.0, 10.5, 3.6, 0.3, 12), rx, -20.5, 0.2 + rz));
          // Pistol grip right inside right gloved palm (y = -24.2, z ~ 0)
          rifleGun.push(tx(makeCapsuleGeo(0.65, 0.78, 3.8, 6, 2), rx, -23.5, 2.5 + rz, 0.32));
          // Trigger guard
          rifleSteel.push(tx(new THREE.BoxGeometry(0.6, 2.4, 1.6), rx, -24.6, 1.8 + rz));
          // Curved tactical 30-round magazine extending along +z (hangs down when aiming!)
          rifleGun.push(tx(makeBeveledBox(1.25, 3.4, 7.8, 0.2, 12), rx, -25.0, 5.2 + rz, -0.22));
          // Ribbed handguard / quad-rail
          rifleGun.push(tx(new THREE.CylinderGeometry(1.2, 1.25, 10.5, 8), rx, -30.5, -0.4 + rz));
          // Top optic / holographic red-dot sight (faces -z -> UP when aiming!)
          rifleSteel.push(tx(makeBeveledBox(1.5, 5.6, 1.6, 0.2, 10), rx, -20.5, -2.2 + rz));
          rifleGun.push(tx(makeBeveledBox(1.8, 3.8, 2.2, 0.25, 10), rx, -20.2, -3.4 + rz));
          // Front iron sight post
          rifleSteel.push(tx(new THREE.BoxGeometry(0.5, 1.6, 2.2), rx, -36.0, -1.6 + rz));
          // Steel barrel + birdcage flash hider (tip at y = -44.8 -> world y = 12.2 at rest!)
          rifleSteel.push(tx(new THREE.CylinderGeometry(0.46, 0.52, 8.2, 8), rx, -39.2, -0.4 + rz));
          rifleGun.push(tx(new THREE.CylinderGeometry(0.64, 0.60, 2.4, 8), rx, -43.6, -0.4 + rz));
        }

        return {
          camo: mergeGeos(camo),
          gloves: mergeGeos(gloves),
          rifleGun: rifleGun.length ? mergeGeos(rifleGun) : null,
          rifleSteel: rifleSteel.length ? mergeGeos(rifleSteel) : null
        };
      }

      // Soldier Legs (hip y = 37.5 down to heavy combat boot sole at -37.5 -> world y = 0!)
      function buildSoldierLeg() {
        const camo = [];
        const boots = [];
        const pads = [];

        camo.push(tx(new THREE.SphereGeometry(3.4, 10, 8), 0, 0, 0));
        camo.push(makeLimbLathe([
          [2.25, -29.0], [2.6, -24.5], [2.75, -19.5],
          [2.8, -16.5], [3.2, -8.5], [3.5, -1.0]
        ], 10, 0.98, 1.08));
        // Tactical knee pad shell facing -z
        pads.push(tx(new THREE.SphereGeometry(2.15, 8, 6), 0, -18.2, -1.85, 0, 0, 0, 1.05, 1.2, 0.65));

        // Heavy lace-up combat boot (-28.5 down to -37.5)
        boots.push(makeLimbLathe([
          [2.15, -35.0], [2.05, -31.5], [2.35, -28.5]
        ], 10, 1.0, 1.08));
        boots.push(tx(makeCapsuleGeo(2.0, 1.75, 5.4, 8, 4), 0, -35.5, -2.5, Math.PI * 0.5, 0, 0, 1.08, 1.0, 0.95));
        boots.push(tx(makeBeveledBox(4.3, 1.6, 10.4, 0.3, 12), 0, -36.7, -2.0));

        return {
          camo: mergeGeos(camo),
          boots: mergeGeos(boots),
          pads: mergeGeos(pads)
        };
      }

      const legCache = buildSoldierLeg();
      CACHE.soldier = {
        headSkin: mergeGeos(headSkin),
        helmet: mergeGeos(helmetGeos),
        goggleFrame: mergeGeos(goggleFrame),
        goggleGlass: mergeGeos(goggleGlass),
        torsoCamo: mergeGeos(torsoCamo),
        vest: mergeGeos(vestGeos),
        gearDark: mergeGeos(gearDark),
        leftArm: buildSoldierArm(false),
        rightArm: buildSoldierArm(true),
        leg: legCache
      };
      return CACHE.soldier;
    }

    function soldier() {
      const c = getSoldierCache();
      const root = new THREE.Group();
      root.name = 'soldier';

      root.add(makeMesh(c.headSkin, MAT.soldierSkin));
      root.add(makeMesh(c.helmet, MAT.soldierHelmet));
      root.add(makeMesh(c.goggleFrame, MAT.gunmetalDark));
      root.add(makeMesh(c.goggleGlass, MAT.goggleLens));
      root.add(makeMesh(c.torsoCamo, MAT.soldierCamo));
      root.add(makeMesh(c.vest, MAT.soldierVest));
      root.add(makeMesh(c.gearDark, MAT.gunmetalDark));

      const leftArm = new THREE.Group();
      leftArm.name = 'leftArm';
      leftArm.position.set(-9.4, 57.0, 0);
      leftArm.add(makeMesh(c.leftArm.camo, MAT.soldierCamo));
      leftArm.add(makeMesh(c.leftArm.gloves, MAT.leatherBoot));

      const rightArm = new THREE.Group();
      rightArm.name = 'rightArm';
      rightArm.position.set(9.4, 57.0, 0);
      rightArm.add(makeMesh(c.rightArm.camo, MAT.soldierCamo));
      rightArm.add(makeMesh(c.rightArm.gloves, MAT.leatherBoot));
      rightArm.add(makeMesh(c.rightArm.rifleGun, MAT.gunmetalDark));
      rightArm.add(makeMesh(c.rightArm.rifleSteel, MAT.steelIndustrial));

      const leftLeg = new THREE.Group();
      leftLeg.name = 'leftLeg';
      leftLeg.position.set(-4.7, 37.5, 0);
      leftLeg.add(makeMesh(c.leg.camo, MAT.soldierCamo));
      leftLeg.add(makeMesh(c.leg.boots, MAT.leatherBoot));
      leftLeg.add(makeMesh(c.leg.pads, MAT.gunmetalDark));

      const rightLeg = new THREE.Group();
      rightLeg.name = 'rightLeg';
      rightLeg.position.set(4.7, 37.5, 0);
      rightLeg.add(makeMesh(c.leg.camo, MAT.soldierCamo));
      rightLeg.add(makeMesh(c.leg.boots, MAT.leatherBoot));
      rightLeg.add(makeMesh(c.leg.pads, MAT.gunmetalDark));

      root.add(leftArm, rightArm, leftLeg, rightLeg);
      root.userData.legs = [leftLeg, rightLeg];
      root.userData.arms = [leftArm, rightArm];

      return root;
    }

    // =========================================================================
    // 4. DRUM ('rad' or 'toxic', 44" tall, radius 15", ribs, lid ring, dents, sticker)
    // =========================================================================
    function getDrumCache(kind) {
      const k = kind === 'toxic' ? 'toxic' : 'rad';
      const key = 'drum_' + k;
      if (CACHE[key]) return CACHE[key];

      // Sculpted steel drum shell (y = 0..44 exact, outer radius 15.0, rolled chimes & 2 raised rolling hoops)
      const pts = [
        [13.8, 0.0], [14.7, 0.6], [14.8, 1.5], [14.4, 2.2],
        [14.4, 13.4], [15.0, 14.3], [15.0, 15.2], [14.4, 16.0],
        [14.4, 28.0], [15.0, 28.8], [15.0, 29.7], [14.4, 30.6],
        [14.4, 41.8], [14.8, 42.6], [14.7, 43.8], [14.1, 44.0], [13.7, 43.2]
      ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });

      const bodyGeo = new THREE.LatheGeometry(pts, 26);

      // Bake realistic deterministic hammer dents into the sheet metal shell!
      const rng = createRng(k === 'rad' ? 771 : 883);
      const dents = [];
      for (let i = 0; i < 4; i++) {
        dents.push({
          ang: rng() * Math.PI * 2,
          y: 6 + rng() * 31,
          rad: 4.5 + rng() * 4.5,
          depth: 0.55 + rng() * 0.75
        });
      }
      const pos = bodyGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        if (vy < 2.5 || vy > 41.5) continue;
        const r = Math.hypot(vx, vz);
        if (r < 1) continue;
        const ang = Math.atan2(vx, vz);
        let indent = 0;
        for (let d = 0; d < dents.length; d++) {
          const dn = dents[d];
          let da = Math.abs(ang - dn.ang);
          if (da > Math.PI) da = Math.PI * 2 - da;
          const dist = Math.hypot(da * r, vy - dn.y);
          if (dist < dn.rad) {
            const f = Math.cos((dist / dn.rad) * Math.PI * 0.5);
            indent += f * f * dn.depth;
          }
        }
        if (indent > 0) {
          const sc = (r - indent) / r;
          pos.setXYZ(i, vx * sc, vy, vz * sc);
        }
      }
      pos.needsUpdate = true;
      bodyGeo.computeVertexNormals();

      // Recessed lid + bottom disc
      const lidGeo = mergeGeos([
        tx(new THREE.CylinderGeometry(14.0, 14.0, 1.0, 20), 0, 42.9, 0),
        tx(new THREE.CylinderGeometry(14.0, 14.0, 1.0, 20), 0, 0.5, 0)
      ]);

      // Steel locking lid clamping ring + bolt lug + 2" & 3/4" bung plugs
      const steelParts = [];
      steelParts.push(tx(new THREE.TorusGeometry(14.55, 0.45, 6, 24), 0, 43.35, 0, Math.PI * 0.5));
      // Locking ring bolt lug
      steelParts.push(tx(makeBeveledBox(1.8, 2.0, 2.4, 0.2, 10), 14.3, 43.35, 0));
      steelParts.push(tx(new THREE.CylinderGeometry(0.38, 0.38, 3.2, 6), 14.6, 43.35, 0, Math.PI * 0.5));
      // Large 2" filler bung + small 3/4" vent bung on recessed lid
      steelParts.push(tx(new THREE.CylinderGeometry(1.7, 1.85, 1.1, 10), -5.3, 43.45, -4.3));
      steelParts.push(tx(new THREE.CylinderGeometry(0.95, 1.05, 0.9, 8), 6.0, 43.35, 4.8));

      CACHE[key] = {
        body: bodyGeo,
        lid: lidGeo,
        ring: mergeGeos(steelParts)
      };
      return CACHE[key];
    }

    function drum(kind) {
      const isToxic = kind === 'toxic';
      const c = getDrumCache(isToxic ? 'toxic' : 'rad');
      const root = new THREE.Group();
      root.name = isToxic ? 'drumToxic' : 'drumRad';
      root.userData.kind = isToxic ? 'toxic' : 'rad';

      root.add(makeMesh(c.body, isToxic ? MAT.drumToxic : MAT.drumRad));
      root.add(makeMesh(c.lid, isToxic ? MAT.drumLidToxic : MAT.drumLidRad));
      root.add(makeMesh(c.ring, MAT.steelIndustrial));
      return root;
    }

    // =========================================================================
    // 5. SIREN (Industrial Nuclear Warning Beacon + Wire Cage + Klaxon Horns)
    // =========================================================================
    function getSirenCache() {
      if (CACHE.siren) return CACHE.siren;

      const dark = [];
      const steel = [];
      const hazard = [];
      const core = [];

      // Cast-iron bolted mounting flange (y = 0..2.2, radius 12)
      dark.push(tx(new THREE.CylinderGeometry(11.5, 12.2, 2.2, 16), 0, 1.1, 0));
      addBoltRing(steel, 10.2, 2.4, 6, 0.75, 1.2);
      // Side armored conduit junction box
      dark.push(tx(makeBeveledBox(4.8, 4.2, 4.8, 0.4, 12), 11.2, 3.2, 0));
      steel.push(tx(new THREE.CylinderGeometry(1.1, 1.1, 3.5, 8), 14.5, 3.0, 0, 0, 0, Math.PI * 0.5));

      // Pedestal collar with hazard stripe band
      dark.push(tx(new THREE.CylinderGeometry(9.2, 10.6, 4.2, 16), 0, 4.2, 0));
      hazard.push(tx(new THREE.CylinderGeometry(9.5, 9.5, 3.0, 16), 0, 7.6, 0));
      steel.push(tx(new THREE.CylinderGeometry(9.8, 9.8, 1.4, 16), 0, 9.8, 0));

      // Twin compact industrial acoustic siren horns mounted on collar flanks
      for (let s = -1; s <= 1; s += 2) {
        const horn = new THREE.LatheGeometry([
          new THREE.Vector2(1.4, 0), new THREE.Vector2(1.7, 2.5),
          new THREE.Vector2(2.6, 5.2), new THREE.Vector2(4.2, 7.2),
          new THREE.Vector2(3.8, 7.2), new THREE.Vector2(2.3, 5.0), new THREE.Vector2(1.2, 1.0)
        ], 12);
        tx(horn, s * 8.6, 6.2, -1.2, -Math.PI * 0.5, s * 0.25, 0);
        dark.push(horn);
      }

      // Protective steel wire cage around the crimson Fresnel dome (y = 10..26)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        const ca = Math.cos(a), sa = Math.sin(a);
        const rib = makePipeGeo([
          [ca * 9.5, 10.0, sa * 9.5],
          [ca * 9.6, 17.0, sa * 9.6],
          [ca * 7.8, 22.8, sa * 7.8],
          [ca * 3.5, 25.6, sa * 3.5],
          [0, 26.2, 0]
        ], 0.42, 10, 5);
        steel.push(rib);
      }
      steel.push(tx(new THREE.TorusGeometry(9.55, 0.38, 5, 20), 0, 14.8, 0, Math.PI * 0.5));
      steel.push(tx(new THREE.TorusGeometry(8.95, 0.38, 5, 20), 0, 20.0, 0, Math.PI * 0.5));
      // Top finial cap
      steel.push(tx(new THREE.CylinderGeometry(2.6, 3.2, 1.4, 12), 0, 26.1, 0));

      // Inner rotating halogen reflector core (placed in rotor group)
      core.push(tx(new THREE.CylinderGeometry(2.2, 2.2, 6.5, 10), 0, 15.5, 0));
      core.push(tx(new THREE.SphereGeometry(2.6, 10, 8), 0, 18.8, 0));
      const mirror = [];
      for (let s = -1; s <= 1; s += 2) {
        const cup = new THREE.SphereGeometry(3.8, 10, 8, 0, Math.PI, 0.3, Math.PI - 0.6);
        tx(cup, s * 1.4, 16.5, 0, 0, s > 0 ? 0 : Math.PI, 0);
        mirror.push(cup);
      }

      // Fresnel-ribbed translucent crimson beacon dome (y = 10.4..25.4)
      const domePts = [
        [8.5, 10.4], [8.5, 15.0], [8.3, 19.2], [7.2, 22.4],
        [4.8, 24.4], [2.2, 25.2], [0.1, 25.4]
      ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      const domeGeo = new THREE.LatheGeometry(domePts, 20);

      CACHE.siren = {
        dark: mergeGeos(dark),
        steel: mergeGeos(steel),
        hazard: mergeGeos(hazard),
        core: mergeGeos(core),
        mirror: mergeGeos(mirror),
        dome: domeGeo
      };
      return CACHE.siren;
    }

    function siren() {
      const c = getSirenCache();
      const root = new THREE.Group();
      root.name = 'siren';

      root.add(makeMesh(c.dark, MAT.steelDark));
      root.add(makeMesh(c.steel, MAT.steelIndustrial));
      root.add(makeMesh(c.hazard, MAT.hazardYellow));

      const rotor = new THREE.Group();
      rotor.name = 'sirenRotor';
      rotor.add(makeMesh(c.core, MAT.sirenCore, false));
      rotor.add(makeMesh(c.mirror, MAT.steelIndustrial, false));
      root.add(rotor);

      root.add(makeMesh(c.dome, MAT.sirenDome, false));
      root.userData.rotor = rotor;
      return root;
    }

    // =========================================================================
    // 6. SPEAKER (30 W x 38 H x 18 D, faces -z, floor origin y = 0)
    // =========================================================================
    function getSpeakerCache() {
      if (CACHE.speaker) return CACHE.speaker;

      const cab = [];
      const steel = [];
      const cone = [];
      const grille = [];
      const led = [];

      // Main rugged chamfered weatherproof enclosure (width 28.4, height 36.8, depth 15.2 -> centered so y=0..38)
      cab.push(tx(makeBeveledBox(28.4, 36.4, 14.4, 1.4, 24), 0, 19.0, 0.2));
      // 8 heavy rubber/steel protective corner bumpers (spans X: -15..15, Y: 0..38)
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
          steel.push(tx(makeBeveledBox(3.4, 3.8, 15.4, 0.5, 14), sx * 13.3, 19.0 + sy * 17.1, 0.2));
        }
      }

      // Recessed upper exponential PA horn tweeter mouth (double-walled lathe facing -z)
      cab.push(tx(makeBeveledBox(22.0, 9.6, 2.2, 0.6, 18), 0, 29.2, -7.2));
      const hornLathe = new THREE.LatheGeometry([
        new THREE.Vector2(2.4, 0), new THREE.Vector2(6.2, 3.6),
        new THREE.Vector2(5.7, 3.6), new THREE.Vector2(2.0, 0.3)
      ], 14);
      tx(hornLathe, 0, 29.2, -4.4, -Math.PI * 0.5, 0, 0, 1.5, 1, 0.65);
      steel.push(hornLathe);
      steel.push(tx(new THREE.SphereGeometry(1.5, 8, 6), 0, 29.2, -6.5)); // phase plug

      // Lower 18" industrial woofer driver surround + recessed cone + dust cap
      steel.push(tx(new THREE.TorusGeometry(9.6, 0.9, 6, 20), 0, 12.6, -7.3));
      cone.push(tx(new THREE.CylinderGeometry(8.8, 3.2, 3.0, 16, 1, true), 0, 12.6, -5.8, -Math.PI * 0.5));
      cone.push(tx(new THREE.SphereGeometry(3.2, 10, 6), 0, 12.6, -5.0, 0, 0, 0, 1, 1, 0.5));

      // Protective perforated steel mesh grille plate over the woofer (at z = -8.2)
      grille.push(tx(new THREE.CylinderGeometry(9.4, 9.4, 0.5, 20), 0, 12.6, -8.1, Math.PI * 0.5));

      // Acoustic bass-reflex vent ports & brushed rating plate
      cab.push(tx(new THREE.CylinderGeometry(1.6, 1.6, 2.0, 10), -9.6, 22.8, -7.2, Math.PI * 0.5));
      cab.push(tx(new THREE.CylinderGeometry(1.6, 1.6, 2.0, 10), 9.6, 22.8, -7.2, Math.PI * 0.5));
      steel.push(tx(new THREE.BoxGeometry(6.5, 2.0, 0.4), 0, 22.8, -7.4));
      led.push(tx(new THREE.SphereGeometry(0.65, 6, 5), 11.4, 34.0, -7.4));

      // Heavy steel swivel U-bracket & cable gland on rear (+z up to z = +9.0)
      steel.push(tx(makeBeveledBox(24, 3.0, 1.6, 0.3, 18), 0, 19.0, 8.2));
      for (let sx = -1; sx <= 1; sx += 2) {
        steel.push(tx(makeBeveledBox(2.2, 3.0, 8.0, 0.3, 14), sx * 12.2, 19.0, 4.8));
      }
      steel.push(tx(new THREE.CylinderGeometry(1.0, 1.2, 2.6, 8), 0, 9.0, 8.0, Math.PI * 0.5));

      CACHE.speaker = {
        cab: mergeGeos(cab),
        steel: mergeGeos(steel),
        cone: mergeGeos(cone),
        grille: mergeGeos(grille),
        led: mergeGeos(led)
      };
      return CACHE.speaker;
    }

    function speaker() {
      const c = getSpeakerCache();
      const root = new THREE.Group();
      root.name = 'speaker';

      root.add(makeMesh(c.cab, MAT.speakerCab));
      root.add(makeMesh(c.steel, MAT.steelIndustrial));
      root.add(makeMesh(c.cone, MAT.speakerCone));
      root.add(makeMesh(c.grille, MAT.speakerGrille));
      root.add(makeMesh(c.led, MAT.btnCyan, false));
      return root;
    }

    // =========================================================================
    // 7. LAB BENCH (80 W x 38 D x 38 bench height, beakers, flasks, microscope, monitor)
    // =========================================================================
    function getLabBenchCache() {
      if (CACHE.labBench) return CACHE.labBench;

      const epoxy = [];
      const cab = [];
      const steel = [];
      const dark = [];

      // Chemical-resistant dark epoxy countertop (80 x 38, top flush at y = 38.0) + rear backsplash (+z)
      epoxy.push(tx(makeBeveledBox(80, 2.2, 38, 0.35, 32), 0, 36.9, 0));
      epoxy.push(tx(makeBeveledBox(80, 4.8, 1.6, 0.2, 32), 0, 40.2, 18.2));

      // Left drawer pedestal cabinet (x: -38..-16, y: 2..35.8)
      cab.push(tx(makeBeveledBox(22, 33.6, 33, 0.4, 28), -27, 19.0, 0.5));
      for (let d = 0; d < 3; d++) {
        const dy = 8.0 + d * 10.2;
        cab.push(tx(makeBeveledBox(19.6, 8.8, 1.2, 0.25, 20), -27, dy, -16.4));
        // Stainless drawer pull bar
        steel.push(tx(new THREE.CylinderGeometry(0.35, 0.35, 7.2, 6), -27, dy + 0.5, -17.8, 0, 0, Math.PI * 0.5));
      }

      // Right chemical storage cabinet (x: +16..+38, y: 2..35.8)
      cab.push(tx(makeBeveledBox(22, 33.6, 33, 0.4, 28), 27, 19.0, 0.5));
      cab.push(tx(makeBeveledBox(19.6, 29.6, 1.2, 0.25, 24), 27, 18.8, -16.4));
      steel.push(tx(new THREE.CylinderGeometry(0.38, 0.38, 6.0, 6), 19.5, 22.0, -17.8));
      // Vent louvers on door
      for (let i = 0; i < 4; i++) {
        dark.push(tx(new THREE.BoxGeometry(11, 0.7, 0.6), 27.5, 8.5 + i * 2.0, -17.1));
      }

      // Central structural knee-space rail + rear modesty panel + steel leveling feet (y = 0..2)
      steel.push(tx(new THREE.BoxGeometry(34, 2.2, 2.2), 0, 34.4, -14));
      steel.push(tx(new THREE.BoxGeometry(34, 2.2, 2.2), 0, 6.0, 14));
      cab.push(tx(new THREE.BoxGeometry(34, 26, 1.2), 0, 21.5, 16.0));
      // Leveling feet touching y = 0
      const footXs = [-36.5, -17.5, 17.5, 36.5];
      const footZs = [-14.5, 15.5];
      for (let ix = 0; ix < footXs.length; ix++) {
        for (let iz = 0; iz < footZs.length; iz++) {
          dark.push(tx(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 8), footXs[ix], 1.1, footZs[iz]));
        }
      }

      // --- Props (built around local y = 0 so they rest on benchtop y = 38.0) ---
      // 1) Scientific Microscope (origin at base bottom y = 0, eyepiece angled toward -z)
      const scopeDark = [];
      const scopeSteel = [];
      const scopeLight = [];
      // Heavy horseshoe/stepped base
      scopeDark.push(tx(makeBeveledBox(6.8, 1.6, 9.2, 0.35, 12), 0, 0.8, 0.4));
      // Illuminator lamp well on base
      scopeLight.push(tx(new THREE.CylinderGeometry(1.3, 1.4, 0.8, 10), 0, 1.7, -1.6));
      // Curved C-arm rising along +z then curving over stage
      scopeDark.push(makePipeGeo([
        [0, 1.4, 3.6], [0, 5.5, 4.4], [0, 10.2, 3.6], [0, 12.6, 0.4], [0, 12.4, -1.6]
      ], 1.05, 12, 8));
      // Mechanical specimen stage + slide clips
      scopeDark.push(tx(makeBeveledBox(5.6, 0.7, 5.6, 0.12, 10), 0, 5.4, -1.2));
      scopeSteel.push(tx(new THREE.BoxGeometry(3.4, 0.2, 1.4), 0, 5.85, -1.2)); // glass slide
      // Coarse/fine focus knobs on both sides of arm
      scopeSteel.push(tx(new THREE.CylinderGeometry(1.25, 1.25, 4.2, 10), 0, 3.8, 3.4, 0, 0, Math.PI * 0.5));
      // Rotating objective turret + 3 objectives pointing down at stage
      scopeSteel.push(tx(new THREE.CylinderGeometry(1.8, 1.6, 1.0, 10), 0, 10.6, -1.5));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        scopeSteel.push(tx(new THREE.CylinderGeometry(0.32, 0.42, 2.8, 6), Math.cos(a) * 0.9, 8.9, -1.5 + Math.sin(a) * 0.9, Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15));
      }
      // Binocular head & angled eyepieces facing -z (operator!)
      scopeDark.push(tx(makeBeveledBox(3.4, 2.4, 4.0, 0.3, 10), 0, 12.8, -1.8));
      for (let s = -1; s <= 1; s += 2) {
        scopeSteel.push(tx(new THREE.CylinderGeometry(0.55, 0.65, 4.2, 8), s * 1.0, 14.9, -3.5, -0.65));
      }

      // 2) Scientific CRT / Industrial Monitor (origin y = 0, screen facing -z)
      const monBody = [];
      const monScreen = [];
      // Swivel stand
      monBody.push(tx(new THREE.CylinderGeometry(4.2, 5.2, 1.1, 12), 0, 0.55, 0.8));
      monBody.push(tx(new THREE.CylinderGeometry(1.6, 1.9, 2.6, 10), 0, 2.0, 1.0));
      // Beveled CRT monitor housing + deep rear tube
      monBody.push(tx(makeBeveledBox(17.5, 13.8, 6.2, 0.75, 22), 0, 9.6, -0.4));
      monBody.push(tx(makeBeveledBox(12.2, 9.8, 6.4, 0.6, 22), 0, 9.6, 4.8));
      // Glowing screen face at z = -3.62 facing -z
      const scrGeo = new THREE.PlaneGeometry(14.6, 10.2);
      scrGeo.rotateY(Math.PI); // face -z!
      scrGeo.translate(0, 9.9, -3.62);
      monScreen.push(scrGeo);
      // Small compact lab keyboard in front of monitor (tilted down toward operator at -z)
      monBody.push(tx(makeBeveledBox(14.5, 1.1, 5.4, 0.2, 18), 0, 0.55, -8.5, -0.12));

      // 3) Beaker (LatheGeometry glass + inner liquid cylinder)
      const beakerGlass = new THREE.LatheGeometry([
        [0.05, 0.05], [2.4, 0.05], [2.5, 0.3], [2.5, 6.8], [2.75, 7.2], [2.55, 7.2], [2.32, 6.8], [2.32, 0.35], [0.05, 0.35]
      ].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 14);
      const beakerLiq = tx(new THREE.CylinderGeometry(2.22, 2.22, 4.1, 12), 0, 2.45, 0);

      // 4) Erlenmeyer Conical Flask (LatheGeometry glass + inner conical liquid)
      const flaskGlass = new THREE.LatheGeometry([
        [0.05, 0.05], [3.1, 0.05], [3.3, 0.6], [1.2, 6.2], [1.2, 9.0], [1.45, 9.4], [1.25, 9.4], [1.02, 9.0], [1.02, 6.2], [3.0, 0.65], [0.05, 0.3]
      ].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 14);
      const flaskLiq = tx(new THREE.CylinderGeometry(1.9, 2.95, 3.2, 12), 0, 1.95, 0);

      // 5) Test Tube Rack (steel frame + 5 glass tubes + colored sample plugs)
      const rackSteel = [];
      const rackGlass = [];
      const rackLiq = [];
      rackSteel.push(tx(new THREE.BoxGeometry(10.8, 0.5, 2.8), 0, 0.25, 0));
      rackSteel.push(tx(new THREE.BoxGeometry(10.8, 0.4, 2.8), 0, 3.8, 0));
      for (let s = -1; s <= 1; s += 2) {
        rackSteel.push(tx(new THREE.CylinderGeometry(0.28, 0.28, 4.0, 6), s * 5.0, 2.0, 0));
      }
      for (let i = 0; i < 5; i++) {
        const x = -4.0 + i * 2.0;
        rackGlass.push(tx(makeCapsuleGeo(0.52, 0.52, 5.6, 8, 3), x, 3.8, 0));
        rackLiq.push(tx(new THREE.CylinderGeometry(0.42, 0.42, 2.2 + (i % 3) * 0.7, 7), x, 2.2 + (i % 3) * 0.35, 0));
      }

      CACHE.labBench = {
        epoxy: mergeGeos(epoxy),
        cab: mergeGeos(cab),
        steel: mergeGeos(steel),
        dark: mergeGeos(dark),
        scopeDark: mergeGeos(scopeDark),
        scopeSteel: mergeGeos(scopeSteel),
        scopeLight: mergeGeos(scopeLight),
        monBody: mergeGeos(monBody),
        monScreen: mergeGeos(monScreen),
        beakerGlass: beakerGlass,
        beakerLiq: beakerLiq,
        flaskGlass: flaskGlass,
        flaskLiq: flaskLiq,
        rackSteel: mergeGeos(rackSteel),
        rackGlass: mergeGeos(rackGlass),
        rackLiq: mergeGeos(rackLiq)
      };
      return CACHE.labBench;
    }

    function labBench(seed) {
      const c = getLabBenchCache();
      const sVal = Math.abs(Math.floor(seed !== undefined ? seed : 1));
      const rng = createRng(sVal * 4999 + 31);

      const root = new THREE.Group();
      root.name = 'labBench';

      root.add(makeMesh(c.epoxy, MAT.labEpoxy));
      root.add(makeMesh(c.cab, MAT.labCabinet));
      root.add(makeMesh(c.steel, MAT.steelIndustrial));
      root.add(makeMesh(c.dark, MAT.gunmetalDark));

      const yTop = 38.0;
      const flip = (sVal & 1) === 1 ? -1 : 1;

      // Monitor on one side of the bench, angled subtly toward the front operator (-z)
      const mon = new THREE.Group();
      mon.position.set(flip * 22.0, yTop, 5.5);
      mon.rotation.y = -flip * (0.18 + rng() * 0.14);
      mon.add(makeMesh(c.monBody, MAT.consoleBody));
      mon.add(makeMesh(c.monScreen, (sVal & 1) ? MAT.screenLab1 : MAT.screenLab0, false));
      root.add(mon);

      // Microscope on opposite side of the bench
      const scope = new THREE.Group();
      scope.position.set(-flip * (16.5 + rng() * 5.0), yTop, -2.5 + rng() * 4.0);
      scope.rotation.y = flip * (0.15 + rng() * 0.25);
      scope.add(makeMesh(c.scopeDark, MAT.gunmetalDark));
      scope.add(makeMesh(c.scopeSteel, MAT.steelIndustrial));
      scope.add(makeMesh(c.scopeLight, MAT.btnCyan, false));
      root.add(scope);

      // Test tube rack
      const rack = new THREE.Group();
      rack.position.set(-flip * (2.0 + rng() * 4.0), yTop, 7.5 + rng() * 2.5);
      rack.rotation.y = (rng() - 0.5) * 0.25;
      rack.add(makeMesh(c.rackSteel, MAT.steelIndustrial));
      rack.add(makeMesh(c.rackLiq, MAT.liquids[sVal % 4], false));
      rack.add(makeMesh(c.rackGlass, MAT.glassLab, false));
      root.add(rack);

      // 2 Beakers + 2 Erlenmeyer conical flasks with glowing reagents
      const glassPositions = [
        [-flip * 29.0, -5.0, 'flask', (sVal + 0) % 4, 1.0],
        [-flip * 25.0, 5.5, 'beaker', (sVal + 1) % 4, 0.92],
        [flip * 3.5, -6.5, 'beaker', (sVal + 2) % 4, 1.05],
        [flip * 8.5, -1.0, 'flask', (sVal + 3) % 4, 0.86]
      ];
      for (let i = 0; i < glassPositions.length; i++) {
        const gp = glassPositions[i];
        const g = new THREE.Group();
        g.position.set(gp[0] + (rng() - 0.5) * 2.4, yTop, gp[1] + (rng() - 0.5) * 2.2);
        g.scale.setScalar(gp[4]);
        if (gp[2] === 'flask') {
          g.add(makeMesh(c.flaskLiq, MAT.liquids[gp[3]], false));
          g.add(makeMesh(c.flaskGlass, MAT.glassLab, false));
        } else {
          g.add(makeMesh(c.beakerLiq, MAT.liquids[gp[3]], false));
          g.add(makeMesh(c.beakerGlass, MAT.glassLab, false));
        }
        root.add(g);
      }

      return root;
    }

    // =========================================================================
    // 8 & 9. REACTOR & SPECIMEN TANK (144 W x 168 D x 150 H, shared containment frame)
    // =========================================================================
    function getVesselBaseCache() {
      if (CACHE.vesselBase) return CACHE.vesselBase;

      const concrete = [];
      const hazard = [];
      const dark = [];
      const steel = [];
      const valveRed = [];
      const gauge = [];

      // Stepped heavy containment plinth (exact footprint: 144 wide X [-72..72], 168 deep Z [-84..84], y = 0..18)
      concrete.push(tx(makeBeveledBox(144, 10, 168, 1.6, 48), 0, 5, 0));
      hazard.push(tx(makeBeveledBox(138, 4.5, 162, 0.6, 36), 0, 12.0, 0));
      dark.push(tx(makeBeveledBox(132, 4.5, 154, 0.8, 36), 0, 16.0, 0));

      // Lower & upper bolted heavy steel containment rings (r = 62..66)
      dark.push(tx(new THREE.CylinderGeometry(64, 67, 10, 28), 0, 22, 0));
      steel.push(tx(new THREE.CylinderGeometry(66, 66, 4, 28), 0, 27.5, 0));
      addBoltRing(steel, 61.5, 30.2, 20, 1.6, 2.6);

      dark.push(tx(new THREE.CylinderGeometry(66, 64, 10, 28), 0, 134, 0));
      steel.push(tx(new THREE.CylinderGeometry(67, 67, 4, 28), 0, 129, 0));
      addBoltRing(steel, 61.5, 126.4, 20, 1.6, 2.6);

      // Top containment pressure dome & overhead manifold cap (reaches exact y = 150.0)
      dark.push(tx(new THREE.CylinderGeometry(48, 60, 8, 24), 0, 143, 0));
      steel.push(tx(new THREE.CylinderGeometry(36, 44, 3.5, 20), 0, 148.25, 0));
      addBoltRing(steel, 52, 140.2, 12, 1.3, 2.2);

      // 4 massive steel corner structural columns tying plinth to upper collar + diagonal braces
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          const cx = sx * 56;
          const cz = sz * 58;
          dark.push(tx(new THREE.CylinderGeometry(4.2, 5.2, 118, 10), cx, 78, cz));
          steel.push(tx(new THREE.CylinderGeometry(6.2, 6.8, 4.0, 10), cx, 20, cz));
          steel.push(tx(new THREE.CylinderGeometry(6.2, 6.2, 4.0, 10), cx, 136, cz));
          // Horizontal tie-arm into upper & lower flange
          steel.push(tx(new THREE.BoxGeometry(14, 5, 5), sx * 50, 135, sz * 52, 0, sx * sz * -0.78));
          steel.push(tx(new THREE.BoxGeometry(14, 5, 5), sx * 50, 22, sz * 52, 0, sx * sz * -0.78));
        }
      }

      // 6 slim tie-rods hugging the glass exterior
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        steel.push(tx(new THREE.CylinderGeometry(1.1, 1.1, 102, 6), Math.cos(a) * 58.5, 78, Math.sin(a) * 58.5));
      }

      // Heavy industrial cooling / feed pipes extending cleanly into the 168-deep Z footprint!
      for (let sz = -1; sz <= 1; sz += 2) {
        for (let sx = -1; sx <= 1; sx += 2) {
          const px = sx * 24;
          const pipe = makePipeGeo([
            [px, 16, sz * 74],
            [px, 34, sz * 74],
            [px, 126, sz * 74],
            [px, 140, sz * 66],
            [px * 0.7, 144, sz * 44]
          ], 4.2, 16, 8);
          steel.push(pipe);

          // Pipe flange couplings
          dark.push(tx(new THREE.CylinderGeometry(6.0, 6.0, 2.4, 10), px, 42, sz * 74));
          dark.push(tx(new THREE.CylinderGeometry(6.0, 6.0, 2.4, 10), px, 110, sz * 74));

          // Gate valves mounted on lower manifold pipes (handwheels facing outward along ±z)
          addValveParts(dark, valveRed, px, 56, sz * 74, sz * Math.PI * 0.5, 0, 0, 6.8);
        }

        // Cross-header pipe across front/back plinth at y = 30
        steel.push(tx(new THREE.CylinderGeometry(3.6, 3.6, 56, 8), 0, 30, sz * 74, 0, 0, Math.PI * 0.5));
        // Central pressure gauge facing outward (±z)
        dark.push(tx(new THREE.CylinderGeometry(4.4, 4.4, 2.6, 14), 0, 38, sz * 74, Math.PI * 0.5));
        const gf = new THREE.CircleGeometry(3.8, 14);
        if (sz < 0) gf.rotateY(Math.PI);
        gf.translate(0, 38, sz * 75.4);
        gauge.push(gf);
        // Pipe connecting gauge to header
        steel.push(tx(new THREE.CylinderGeometry(0.9, 0.9, 6, 6), 0, 33, sz * 74));
      }

      // Outer thick cylindrical glass containment vessel (radius 54, y = 29..127)
      const glassVessel = tx(new THREE.CylinderGeometry(54, 54, 98, 28, 1, true), 0, 78, 0);

      CACHE.vesselBase = {
        concrete: mergeGeos(concrete),
        hazard: mergeGeos(hazard),
        dark: mergeGeos(dark),
        steel: mergeGeos(steel),
        valveRed: mergeGeos(valveRed),
        gauge: mergeGeos(gauge),
        glassVessel: glassVessel
      };
      return CACHE.vesselBase;
    }

    function getReactorInteriorCache() {
      if (CACHE.reactorInt) return CACHE.reactorInt;

      const steel = [];
      const rodsPrimary = [];
      const rodsHot = [];

      // Top & bottom perforated stainless core spacer plates + central core column
      steel.push(tx(new THREE.CylinderGeometry(44, 44, 3.5, 22), 0, 34, 0));
      steel.push(tx(new THREE.CylinderGeometry(44, 44, 3.5, 22), 0, 122, 0));
      steel.push(tx(new THREE.CylinderGeometry(41, 41, 2.0, 22), 0, 78, 0));

      // Center core rod + 6 inner hexagonal fuel rod assemblies + 6 outer control rods
      rodsHot.push(tx(new THREE.CylinderGeometry(5.5, 5.5, 86, 12), 0, 78, 0));
      steel.push(tx(new THREE.CylinderGeometry(7.2, 7.2, 4.5, 12), 0, 38, 0));
      steel.push(tx(new THREE.CylinderGeometry(7.2, 7.2, 4.5, 12), 0, 118, 0));
      steel.push(tx(new THREE.CylinderGeometry(3.4, 3.4, 14, 10), 0, 142, 0)); // control drive shaft

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rx = Math.cos(a) * 26;
        const rz = Math.sin(a) * 26;
        const list = (i & 1) ? rodsHot : rodsPrimary;
        list.push(tx(new THREE.CylinderGeometry(4.4, 4.4, 84, 10), rx, 78, rz));
        // Fuel rod spacer collars & top drive housings
        steel.push(tx(new THREE.CylinderGeometry(5.6, 5.6, 3.2, 10), rx, 52, rz));
        steel.push(tx(new THREE.CylinderGeometry(5.6, 5.6, 3.2, 10), rx, 104, rz));
        steel.push(tx(new THREE.CylinderGeometry(5.4, 5.4, 5.0, 10), rx, 124, rz));
        steel.push(tx(new THREE.CylinderGeometry(2.6, 2.6, 10, 8), rx, 145, rz));
      }

      // Inner translucent coolant glow cylinder
      const innerGlow = tx(new THREE.CylinderGeometry(39, 39, 86, 22, 1, true), 0, 78, 0);

      CACHE.reactorInt = {
        steel: mergeGeos(steel),
        rodsPrimary: mergeGeos(rodsPrimary),
        rodsHot: mergeGeos(rodsHot),
        innerGlow: innerGlow
      };
      return CACHE.reactorInt;
    }

    function reactor() {
      const base = getVesselBaseCache();
      const ri = getReactorInteriorCache();
      const root = new THREE.Group();
      root.name = 'reactor';

      root.add(makeMesh(base.concrete, MAT.concreteBase));
      root.add(makeMesh(base.hazard, MAT.hazardYellow));
      root.add(makeMesh(base.dark, MAT.steelDark));
      root.add(makeMesh(base.steel, MAT.steelIndustrial));
      root.add(makeMesh(base.valveRed, MAT.valveRed));
      root.add(makeMesh(base.gauge, MAT.gaugeFace));

      const rods = new THREE.Group();
      rods.name = 'reactorRods';
      rods.add(makeMesh(ri.steel, MAT.steelIndustrial));
      rods.add(makeMesh(ri.rodsPrimary, MAT.fuelRodCore, false));
      rods.add(makeMesh(ri.rodsHot, MAT.fuelRodHot, false));
      rods.add(makeMesh(ri.innerGlow, MAT.glassReactor, false));
      root.add(rods);

      // Outer glass containment cylinder added last for clean alpha sorting
      root.add(makeMesh(base.glassVessel, MAT.glassReactor, false));
      root.userData.rods = rods;
      return root;
    }

    function getSpecimenInteriorCache() {
      if (CACHE.specimenInt) return CACHE.specimenInt;

      // Tank interior aerator grate, nutrient bubbles, and dangling sensor hoses
      const steel = [];
      const hoses = [];
      const bubbles = [];

      steel.push(tx(new THREE.CylinderGeometry(44, 46, 4, 20), 0, 32, 0));
      steel.push(tx(new THREE.TorusGeometry(32, 1.8, 6, 20), 0, 34.5, 0, Math.PI * 0.5));

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        hoses.push(makePipeGeo([
          [Math.cos(a) * 28, 126, Math.sin(a) * 28],
          [Math.cos(a) * 22, 108, Math.sin(a) * 22],
          [Math.cos(a) * 14, 92, Math.sin(a) * 14]
        ], 1.1, 10, 6));
      }

      const rng = createRng(909);
      for (let i = 0; i < 24; i++) {
        const a = rng() * Math.PI * 2;
        const r = 18 + rng() * 28;
        const by = 38 + rng() * 82;
        const br = 0.8 + rng() * 1.9;
        bubbles.push(tx(new THREE.SphereGeometry(br, 6, 5), Math.cos(a) * r, by, Math.sin(a) * r));
      }

      // Sculpted floating mutated humanoid specimen (centered around local origin (0, 0, 0) -> placed at y = 78!)
      // Faces -z, slightly hunched weightless suspended pose!
      const flesh = [];
      const eyes = [];
      const pads = [];

      // Oversized eerie cranium & hunched neck (built at origin then tilted forward toward -z!)
      const head = makeLimbLathe([
        [0.1, 0.0], [2.4, 1.0], [4.0, 3.5], [5.4, 7.0],
        [6.2, 11.0], [6.0, 14.5], [4.4, 17.2], [1.8, 18.6], [0.1, 18.9]
      ], 14, 0.92, 1.15);
      tx(head, 0, 18.5, -1.6, -0.20);
      flesh.push(head);

      // Glowing sunken specimen eyes facing -z
      for (let s = -1; s <= 1; s += 2) {
        eyes.push(tx(new THREE.SphereGeometry(1.05, 8, 6), s * 2.2, 25.0, -8.2));
      }

      // Neck & hunched ribcage / gaunt torso
      flesh.push(tx(makeCapsuleGeo(2.8, 2.4, 5.0, 10, 3), 0, 17.5, -1.2, -0.25));
      const torso = makeLimbLathe([
        [4.8, -10.5], [6.4, -6.5], [5.5, -1.5], [7.8, 4.5],
        [9.4, 10.5], [8.6, 14.8], [5.2, 17.0], [2.8, 17.5]
      ], 14, 1.15, 0.82);
      flesh.push(torso);

      // Prominent spinal vertebrae ridges along +z
      for (let i = 0; i < 6; i++) {
        flesh.push(tx(new THREE.SphereGeometry(1.55 - i * 0.08, 6, 5), 0, -4.5 + i * 3.6, 6.2 - Math.abs(i - 2.5) * 0.3));
      }

      // Weightless splayed arms (upper arm + bent forearm + clawed hands)
      for (let s = -1; s <= 1; s += 2) {
        flesh.push(tx(new THREE.SphereGeometry(3.2, 8, 6), s * 10.5, 12.8, 0));
        flesh.push(tx(makeCapsuleGeo(2.2, 2.8, 11.5, 9, 3), s * 15.0, 6.8, -1.8, 0.25, 0, s * 0.55));
        flesh.push(tx(makeCapsuleGeo(1.6, 2.1, 10.5, 9, 3), s * 17.2, -3.2, -5.8, 0.65, 0, s * -0.25));
        flesh.push(tx(new THREE.SphereGeometry(2.1, 7, 5), s * 15.8, -9.2, -9.4, 0, 0, 0, 0.8, 1.3, 1.0));
      }

      // Weightless bent floating legs (stays above y = -35 -> clears bottom aerator even during ±5" bob!)
      for (let s = -1; s <= 1; s += 2) {
        flesh.push(tx(new THREE.SphereGeometry(3.7, 8, 6), s * 5.2, -10.0, 0));
        flesh.push(tx(makeCapsuleGeo(2.5, 3.5, 12.5, 9, 3), s * 6.4, -18.2, -3.6, -0.45, 0, s * 0.12));
        flesh.push(tx(makeCapsuleGeo(1.7, 2.4, 12.0, 9, 3), s * 7.0, -29.0, -4.2, 0.35, 0, s * -0.06));
        flesh.push(tx(makeCapsuleGeo(1.4, 1.7, 4.0, 7, 3), s * 6.8, -34.5, -4.2, 1.15));
      }

      // Sensor monitoring pads attached to specimen's chest & temples
      pads.push(tx(new THREE.CylinderGeometry(1.8, 1.8, 0.8, 8), 0, 7.5, -7.2, Math.PI * 0.5));
      pads.push(tx(new THREE.CylinderGeometry(1.3, 1.3, 0.8, 8), -4.9, 27.5, -4.2, 0, 0, Math.PI * 0.5));
      pads.push(tx(new THREE.CylinderGeometry(1.3, 1.3, 0.8, 8), 4.9, 27.5, -4.2, 0, 0, Math.PI * 0.5));

      CACHE.specimenInt = {
        steel: mergeGeos(steel),
        hoses: mergeGeos(hoses),
        bubbles: mergeGeos(bubbles),
        flesh: mergeGeos(flesh),
        eyes: mergeGeos(eyes),
        pads: mergeGeos(pads)
      };
      return CACHE.specimenInt;
    }

    function specimenTank() {
      const base = getVesselBaseCache();
      const si = getSpecimenInteriorCache();
      const root = new THREE.Group();
      root.name = 'specimenTank';

      root.add(makeMesh(base.concrete, MAT.concreteBase));
      root.add(makeMesh(base.hazard, MAT.hazardYellow));
      root.add(makeMesh(base.dark, MAT.steelDark));
      root.add(makeMesh(base.steel, MAT.steelIndustrial));
      root.add(makeMesh(base.valveRed, MAT.valveRed));
      root.add(makeMesh(base.gauge, MAT.gaugeFace));

      root.add(makeMesh(si.steel, MAT.steelIndustrial));
      root.add(makeMesh(si.hoses, MAT.gunmetalDark));
      root.add(makeMesh(si.bubbles, MAT.liquids[0], false));

      const floating = new THREE.Group();
      floating.name = 'floatingSpecimen';
      floating.position.set(0, 78, 0);
      floating.add(makeMesh(si.flesh, MAT.specimenFlesh));
      floating.add(makeMesh(si.eyes, MAT.btnAmber, false));
      floating.add(makeMesh(si.pads, MAT.steelIndustrial));
      root.add(floating);

      // Outer green-tinted bio containment vessel added last for clean transparency
      root.add(makeMesh(base.glassVessel, MAT.glassBio, false));
      root.userData.floating = floating;
      return root;
    }

    // =========================================================================
    // 10. CONSOLE DESK (88 W x 42 D x 56 H, faces -z, buttons, monitors, master lever)
    // =========================================================================
    function getConsoleDeskCache() {
      if (CACHE.consoleDesk) return CACHE.consoleDesk;

      const body = [];
      const dark = [];
      const steel = [];
      const hazard = [];
      const deckPlane = [];
      const screenCenter = [];
      const screenSides = [];
      const gauge = [];
      const btnG = [];
      const btnA = [];
      const btnR = [];
      const btnC = [];

      // Recessed dark steel toe-kick plinth (y = 0..4, footprint within 88 x 42)
      dark.push(tx(makeBeveledBox(84, 4.0, 36, 0.4, 32), 0, 2.0, 1.5));

      // Main heavy steel lower console cabinet (width 88, depth 40, y = 4..34)
      body.push(tx(makeBeveledBox(88, 30.0, 39.5, 1.0, 32), 0, 19.0, 1.0));
      // Recessed side cooling louver bays + front hazard kick-strips
      for (let s = -1; s <= 1; s += 2) {
        hazard.push(tx(new THREE.BoxGeometry(10, 4.5, 0.8), s * 36, 7.5, -18.9));
        for (let i = 0; i < 4; i++) {
          dark.push(tx(new THREE.BoxGeometry(0.8, 1.4, 20), s * 44.1, 13.0 + i * 3.2, 2.0));
        }
      }
      // Rear heavy power cable conduit trunks exiting back (+z = +20.8)
      for (let x = -22; x <= 22; x += 22) {
        dark.push(tx(new THREE.CylinderGeometry(2.0, 2.2, 24, 8), x, 14, 19.5));
      }

      // Sloped ergonomic operator control desk deck (front at z = -21.0 lower, back higher -> rx = -0.24!)
      body.push(tx(makeBeveledBox(88, 4.5, 25, 0.8, 32), 0, 36.2, -8.5, -0.24));
      // Textured control deck silkscreened faceplate (left-to-right readable from -z!)
      const dp = new THREE.PlaneGeometry(82, 19);
      dp.rotateX(-Math.PI * 0.5);
      dp.rotateY(Math.PI);
      dp.rotateX(-0.24);
      dp.translate(0, 38.65, -8.9);
      deckPlane.push(dp);

      // Tactile illuminated push-button banks across left & center of the sloped deck!
      const btnMats = [btnG, btnA, btnC, btnR];
      const rng = createRng(555);
      for (let row = 0; row < 3; row++) {
        const bz = -14.8 + row * 3.4;
        const by = 37.3 + row * 0.82;
        for (let col = 0; col < 10; col++) {
          const bx = -34.0 + col * 3.4 + (col >= 5 ? 3.5 : 0);
          const b = tx(makeBeveledBox(1.8, 1.1, 1.8, 0.15, 8), bx, by, bz, -0.24);
          const bucket = btnMats[Math.floor(rng() * 4)];
          bucket.push(b);
        }
      }
      // Row of metallic toggle switches + rotary selector knobs
      for (let i = 0; i < 6; i++) {
        const sx = -32.0 + i * 5.2;
        steel.push(tx(new THREE.CylinderGeometry(0.28, 0.35, 2.2, 6), sx, 40.2, -3.5, -0.3));
      }
      for (let i = 0; i < 4; i++) {
        const kx = 4.0 + i * 4.4;
        dark.push(tx(new THREE.CylinderGeometry(1.15, 1.3, 1.4, 10), kx, 39.8, -5.0, -0.24));
      }

      // Slotted heavy guard housing for the BIG MASTER LEVER on the right side (x = +26, z = -9)
      hazard.push(tx(makeBeveledBox(11.5, 4.2, 15.0, 0.5, 16), 26.0, 39.5, -8.5, -0.24));
      dark.push(tx(new THREE.BoxGeometry(2.6, 2.2, 12.2), 26.0, 41.2, -8.5, -0.24));

      // Upper monitor riser & glare hood (y = 38..56.0 exact!, depth z = -2..+20.5)
      body.push(tx(makeBeveledBox(86, 17.5, 20.5, 1.0, 32), 0, 46.8, 10.2));
      // Angled sun visor hood projecting over monitors (top at exact y = 56.0)
      dark.push(tx(makeBeveledBox(86, 1.8, 9.0, 0.35, 28), 0, 55.1, -2.5));

      // Center wide tactical CRT display + 2 flanking status screens (facing -z, tilted upward +0.10 toward 60" eye!)
      const cBezel = tx(makeBeveledBox(34, 14.2, 2.0, 0.45, 24), 0, 47.0, -0.4, 0.10);
      dark.push(cBezel);
      const cScr = new THREE.PlaneGeometry(30.6, 11.4);
      cScr.rotateY(Math.PI);
      cScr.rotateX(0.10);
      cScr.translate(0, 47.0, -1.52);
      screenCenter.push(cScr);

      for (let s = -1; s <= 1; s += 2) {
        const sx = s * 28.5;
        const yaw = s * 0.16; // angle inward toward central operator at -z!
        dark.push(tx(makeBeveledBox(20.5, 13.4, 2.0, 0.45, 22), sx, 46.8, 0.6, 0.10, yaw));
        const sScr = new THREE.PlaneGeometry(17.6, 10.4);
        sScr.rotateY(Math.PI);
        sScr.rotateX(0.10);
        sScr.rotateY(yaw);
        sScr.translate(sx - Math.sin(yaw) * 1.1, 46.8, 0.6 - Math.cos(yaw) * 1.1);
        screenSides.push(sScr);
      }

      // Analog voltmeter/reactor gauges nestled between screens
      for (let s = -1; s <= 1; s += 2) {
        dark.push(tx(new THREE.CylinderGeometry(2.2, 2.2, 1.2, 12), s * 17.8, 51.0, -0.4, Math.PI * 0.5));
        const gf = new THREE.CircleGeometry(1.9, 12);
        gf.rotateY(Math.PI);
        gf.translate(s * 17.8, 51.0, -1.08);
        gauge.push(gf);
        btnR.push(tx(new THREE.SphereGeometry(0.75, 6, 5), s * 17.8, 45.5, -0.5));
        btnG.push(tx(new THREE.SphereGeometry(0.75, 6, 5), s * 17.8, 43.2, -0.5));
      }

      // Master Lever pivot geometry (origin at lever hinge (26, 40.5, -8.5))
      const leverSteel = [];
      const leverRed = [];
      // Heavy hinged steel arm rising up and forward toward operator
      leverSteel.push(tx(new THREE.CylinderGeometry(0.85, 1.0, 12.5, 8), 0, 6.2, 0));
      leverSteel.push(tx(new THREE.CylinderGeometry(1.5, 1.5, 3.8, 10), 0, 0, 0, 0, 0, Math.PI * 0.5));
      // Thick red industrial T-handle grip at top of lever!
      leverRed.push(tx(new THREE.CylinderGeometry(1.55, 1.55, 10.2, 10), 0, 12.6, 0, 0, 0, Math.PI * 0.5));
      leverSteel.push(tx(new THREE.CylinderGeometry(1.75, 1.75, 1.2, 10), -5.0, 12.6, 0, 0, 0, Math.PI * 0.5));
      leverSteel.push(tx(new THREE.CylinderGeometry(1.75, 1.75, 1.2, 10), 5.0, 12.6, 0, 0, 0, Math.PI * 0.5));

      CACHE.consoleDesk = {
        body: mergeGeos(body),
        dark: mergeGeos(dark),
        steel: mergeGeos(steel),
        hazard: mergeGeos(hazard),
        deckPlane: mergeGeos(deckPlane),
        screenCenter: mergeGeos(screenCenter),
        screenSides: mergeGeos(screenSides),
        gauge: mergeGeos(gauge),
        btnG: mergeGeos(btnG),
        btnA: mergeGeos(btnA),
        btnR: mergeGeos(btnR),
        btnC: mergeGeos(btnC),
        leverSteel: mergeGeos(leverSteel),
        leverRed: mergeGeos(leverRed)
      };
      return CACHE.consoleDesk;
    }

    function consoleDesk() {
      const c = getConsoleDeskCache();
      const root = new THREE.Group();
      root.name = 'consoleDesk';

      root.add(makeMesh(c.body, MAT.consoleBody));
      root.add(makeMesh(c.dark, MAT.gunmetalDark));
      root.add(makeMesh(c.steel, MAT.steelIndustrial));
      root.add(makeMesh(c.hazard, MAT.hazardYellow));
      root.add(makeMesh(c.deckPlane, MAT.consoleDeck));
      root.add(makeMesh(c.screenCenter, MAT.screenMain, false));
      root.add(makeMesh(c.screenSides, MAT.screenSide, false));
      root.add(makeMesh(c.gauge, MAT.gaugeFace));
      root.add(makeMesh(c.btnG, MAT.btnGreen, false));
      root.add(makeMesh(c.btnA, MAT.btnAmber, false));
      root.add(makeMesh(c.btnR, MAT.btnRed, false));
      root.add(makeMesh(c.btnC, MAT.btnCyan, false));

      const lever = new THREE.Group();
      lever.name = 'masterLever';
      lever.position.set(26.0, 40.5, -8.5);
      lever.rotation.x = -0.42; // angled forward toward operator (-z) ready to throw!
      lever.add(makeMesh(c.leverSteel, MAT.steelIndustrial));
      lever.add(makeMesh(c.leverRed, MAT.valveRed));
      root.add(lever);
      root.userData.lever = lever;

      return root;
    }

    // =========================================================================
    // 11. COOLING TOWER (Hyperboloid 900" tall, ribs, stained concrete, support columns)
    // =========================================================================
    function getCoolingTowerCache() {
      if (CACHE.coolingTower) return CACHE.coolingTower;

      // Exact hyperboloid equation: r(y) = rThroat * sqrt(1 + ((y - yThroat) / b)^2)
      // At y=0: r=306, y=68 (lintel): r=285, y=680 (throat): r=160, y=896 (rim): r=181
      const yThroat = 680;
      const rThroat = 160;
      const bParam = 417;
      function towerRadius(y) {
        const d = (y - yThroat) / bParam;
        return rThroat * Math.sqrt(1 + d * d);
      }

      // Main hyperboloid shell from lower lintel (y = 66) to upper cornice rim (y = 896)
      const shellPts = [];
      const steps = 18;
      // Thickened lower lintel lip
      shellPts.push(new THREE.Vector2(towerRadius(66) - 8, 66));
      shellPts.push(new THREE.Vector2(towerRadius(66) + 5, 66));
      for (let i = 0; i <= steps; i++) {
        const y = 70 + (i / steps) * (890 - 70);
        shellPts.push(new THREE.Vector2(towerRadius(y), y));
      }
      // Upper stiffening walkway cornice rim at y = 890..896
      const rTop = towerRadius(896);
      shellPts.push(new THREE.Vector2(rTop + 8, 892));
      shellPts.push(new THREE.Vector2(rTop + 8, 896));
      shellPts.push(new THREE.Vector2(rTop - 6, 896));
      const shellGeo = new THREE.LatheGeometry(shellPts, 36);

      // External vertical concrete wind ribs hugging the hyperboloid profile (24 ribs)
      const ribGeos = [];
      const ribCount = 24;
      const ribSegs = 12;
      const ribVerts = [];
      const ribNorms = [];
      const ribUvs = [];
      const halfW = 3.2;
      const outD = 5.5;

      for (let ri = 0; ri < ribCount; ri++) {
        const ang = (ri / ribCount) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const txA = -sa, tzA = ca; // tangent around ring

        for (let s = 0; s < ribSegs; s++) {
          const y0 = 72 + (s / ribSegs) * (888 - 72);
          const y1 = 72 + ((s + 1) / ribSegs) * (888 - 72);
          const r0 = towerRadius(y0);
          const r1 = towerRadius(y1);

          // 3-point triangular prism rib (left base, outer ridge, right base) = 2 quads = 4 tris/segment
          const p0L = [ca * r0 - txA * halfW, y0, sa * r0 - tzA * halfW];
          const p0M = [ca * (r0 + outD), y0, sa * (r0 + outD)];
          const p0R = [ca * r0 + txA * halfW, y0, sa * r0 + tzA * halfW];
          const p1L = [ca * r1 - txA * halfW, y1, sa * r1 - tzA * halfW];
          const p1M = [ca * (r1 + outD), y1, sa * (r1 + outD)];
          const p1R = [ca * r1 + txA * halfW, y1, sa * r1 + tzA * halfW];

          const nL = [ca * 0.55 - txA * 0.83, 0, sa * 0.55 - tzA * 0.83];
          const nR = [ca * 0.55 + txA * 0.83, 0, sa * 0.55 + tzA * 0.83];
          const v0 = s / ribSegs;
          const v1 = (s + 1) / ribSegs;

          // Left face (outward winding!)
          ribVerts.push(
            p0L[0], p0L[1], p0L[2], p1M[0], p1M[1], p1M[2], p0M[0], p0M[1], p0M[2],
            p0L[0], p0L[1], p0L[2], p1L[0], p1L[1], p1L[2], p1M[0], p1M[1], p1M[2]
          );
          for (let k = 0; k < 6; k++) ribNorms.push(nL[0], nL[1], nL[2]);
          ribUvs.push(0, v0, 0.2, v1, 0.2, v0, 0, v0, 0, v1, 0.2, v1);

          // Right face (outward winding!)
          ribVerts.push(
            p0M[0], p0M[1], p0M[2], p1R[0], p1R[1], p1R[2], p0R[0], p0R[1], p0R[2],
            p0M[0], p0M[1], p0M[2], p1M[0], p1M[1], p1M[2], p1R[0], p1R[1], p1R[2]
          );
          for (let k = 0; k < 6; k++) ribNorms.push(nR[0], nR[1], nR[2]);
          ribUvs.push(0.2, v0, 0.4, v1, 0.4, v0, 0.2, v0, 0.2, v1, 0.4, v1);
        }
      }
      const ribsGeo = new THREE.BufferGeometry();
      ribsGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribVerts, 3));
      ribsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(ribNorms, 3));
      ribsGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribUvs, 2));
      ribGeos.push(ribsGeo);

      // Foundation cold-water basin ring (y = 0..16, r = 308) + interior dark mist baffle + 48 diagonal V-support columns (y = 10..70)
      const baseParts = [];
      const rFoot = towerRadius(10);
      const rLint = towerRadius(68);

      // Outer basin wall (Lathe so it is hollow and recessed inside)
      baseParts.push(new THREE.LatheGeometry([
        [rFoot - 12, 0], [rFoot + 8, 0], [rFoot + 8, 16], [rFoot - 4, 16], [rFoot - 4, 4], [0.5, 4]
      ].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 32));

      // Interior dark baffle disc at y = 84 so looking through the V-columns shows realistic dark internals
      baseParts.push(tx(new THREE.CylinderGeometry(rLint - 12, rLint - 12, 4, 24), 0, 84, 0));

      // 24 iconic diagonal V-strut column pairs (48 columns total) connecting basin wall to shell lintel!
      const colPairs = 24;
      const stepA = (Math.PI * 2) / colPairs;
      const upVec = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < colPairs; i++) {
        const aMid = i * stepA;
        const aLeft = aMid - stepA * 0.46;
        const aRight = aMid + stepA * 0.46;
        const botPt = new THREE.Vector3(Math.cos(aMid) * rFoot, 10, Math.sin(aMid) * rFoot);
        const tops = [
          new THREE.Vector3(Math.cos(aLeft) * rLint, 70, Math.sin(aLeft) * rLint),
          new THREE.Vector3(Math.cos(aRight) * rLint, 70, Math.sin(aRight) * rLint)
        ];
        for (let t = 0; t < 2; t++) {
          const diff = new THREE.Vector3().subVectors(tops[t], botPt);
          const len = diff.length();
          const col = new THREE.CylinderGeometry(4.2, 5.2, len, 6);
          const q = new THREE.Quaternion().setFromUnitVectors(upVec, diff.clone().normalize());
          const mid = new THREE.Vector3().addVectors(botPt, tops[t]).multiplyScalar(0.5);
          col.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
          baseParts.push(col);
        }
      }

      // 4 red aviation obstruction lights on short masts around top cornice rim (exact maxY = 900.0)
      const lightBeacons = [];
      const masts = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const lx = Math.cos(a) * (rTop + 4);
        const lz = Math.sin(a) * (rTop + 4);
        masts.push(tx(new THREE.CylinderGeometry(1.0, 1.3, 4.0, 6), lx, 895.5, lz));
        lightBeacons.push(tx(new THREE.SphereGeometry(3.2, 8, 6), lx, 896.8, lz));
      }

      CACHE.coolingTower = {
        shell: mergeGeos([shellGeo, ribsGeo]),
        base: mergeGeos(baseParts),
        masts: mergeGeos(masts),
        beacons: mergeGeos(lightBeacons)
      };
      return CACHE.coolingTower;
    }

    function coolingTower() {
      const c = getCoolingTowerCache();
      const root = new THREE.Group();
      root.name = 'coolingTower';

      root.add(makeMesh(c.shell, MAT.concreteStained));
      root.add(makeMesh(c.base, MAT.concreteBase));
      root.add(makeMesh(c.masts, MAT.steelDark));
      root.add(makeMesh(c.beacons, MAT.beaconRed, false));
      return root;
    }

    // -------------------------------------------------------------------------
    // Public Factory API
    // -------------------------------------------------------------------------
    return {
      turret: turret,
      zombie: zombie,
      soldier: soldier,
      drum: drum,
      siren: siren,
      speaker: speaker,
      labBench: labBench,
      reactor: reactor,
      specimenTank: specimenTank,
      consoleDesk: consoleDesk,
      coolingTower: coolingTower
    };
  }

  global.BaseModels = BaseAssets;
})(typeof window !== 'undefined' ? window : globalThis);
