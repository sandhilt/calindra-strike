/* global window, document */
// Room fittings for the zombie-mode base preview (three.js r128, global THREE).
// Units are inches, Y up, models look along local -z, floor-standing origin at floor centre.
(function (global) {
  'use strict';

  function BaseAssets(THREE) {
    // -------------------------------------------------------------------------
    // Seeded PRNG and tileable value noise (same scheme as models/assets.js)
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

    function buildTileFbm(w, h, basePeriodX, basePeriodY, octaves, seed, persistence) {
      const pers = persistence !== undefined ? persistence : 0.5;
      const out = new Float32Array(w * h);
      const grids = [];
      let amp = 1;
      let totalAmp = 0;
      const rng = createRng(seed);

      for (let o = 0; o < octaves; o++) {
        const px = Math.max(2, basePeriodX << o);
        const py = Math.max(2, basePeriodY << o);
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
    // Canvas PBR textures (tileable, seeded, sRGB albedo, <= 512 px)
    // -------------------------------------------------------------------------
    function makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }

    function toCanvasTex(canvas, isColor) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
      tex.anisotropy = 4;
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

    // Surface archetypes: metal (brushed, worn), fabric, hazard stripes, grille, glass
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
      const style = opts.style || 'metal';
      const freq = opts.freq || 4;
      const n1 = buildTileFbm(w, h, freq, freq, 4, seed, 0.52);
      const n2 = buildTileFbm(w, h, freq * 3, freq * 3, 3, seed + 313, 0.5);

      const height = new Float32Array(w * h);
      const rough = new Float32Array(w * h);
      const albedoC = makeCanvas(w, h);
      const ctx = albedoC.getContext('2d');
      const img = ctx.createImageData(w, h);
      const d = img.data;

      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const f1 = n1[idx];
          const f2 = n2[idx];
          const mix = f1 * 0.68 + f2 * 0.32;
          const grime = clamp01((f1 - 0.52) * 2.2);
          let ht = f1 * 0.55 + f2 * 0.45;
          let rVal = lerp(rMin, rMax, mix);
          let cr = lerp(baseRgb[0], altRgb[0], mix);
          let cg = lerp(baseRgb[1], altRgb[1], mix);
          let cb = lerp(baseRgb[2], altRgb[2], mix);

          if (style === 'metal') {
            // Brushed sheen, worn highlights where the paint has rubbed through
            ht = (n2[y * w + ((x * 2) % w)] * 0.4 + f2 * 0.6) * 0.6 + f1 * 0.4;
            const wear = clamp01((f2 - 0.65) * 3.5);
            cr += 26 * wear;
            cg += 26 * wear;
            cb += 26 * wear;
            rVal = lerp(rVal, Math.max(0.18, rMin - 0.14), wear);
            if (opts.panels) {
              const px = x % (w >> 1);
              const py = y % (h >> 1);
              if (Math.min(px, (w >> 1) - px) < 2 || Math.min(py, (h >> 1) - py) < 2) {
                ht *= 0.25;
                cr *= 0.55;
                cg *= 0.55;
                cb *= 0.55;
                rVal = Math.min(0.95, rVal + 0.2);
              }
            }
          } else if (style === 'fabric') {
            const weave = ((x & 1) ^ (y & 1)) ? 0.14 : -0.14;
            const warp = Math.sin((x / w) * Math.PI * 64) * 0.08 + Math.sin(v * Math.PI * 64) * 0.08;
            ht = clamp01(0.5 + weave + warp + (f1 - 0.5) * 0.45);
            rVal = lerp(rMin, rMax, clamp01(0.6 + grime * 0.35 + weave * 0.3));
          } else if (style === 'hazard') {
            const stripe = (Math.floor((x / w + v) * 8) & 1) === 0;
            if (!stripe) {
              cr = 22 + f2 * 16;
              cg = 22 + f2 * 16;
              cb = 18 + f2 * 14;
            }
            const chip = clamp01((f2 - 0.72) * 4.2);
            cr = lerp(cr, 78, chip * 0.65);
            cg = lerp(cg, 74, chip * 0.65);
            cb = lerp(cb, 68, chip * 0.65);
            ht = clamp01(0.55 - chip * 0.3 + (f1 - 0.5) * 0.25);
            rVal = lerp(rMin, rMax, clamp01(0.5 + grime * 0.35 - chip * 0.3));
          } else if (style === 'grille') {
            const cell = 12;
            const rowIdx = Math.floor(y / cell);
            const lx = ((x + (rowIdx & 1) * (cell * 0.5)) % cell) - cell * 0.5;
            const ly = (y % cell) - cell * 0.5;
            if (Math.hypot(lx, ly) < cell * 0.33) {
              cr = 8;
              cg = 10;
              cb = 11;
              ht = 0.05;
              rVal = 0.92;
            } else {
              ht = 0.85 + f2 * 0.15;
              rVal = lerp(0.35, 0.58, f1);
            }
          } else if (style === 'glass') {
            ht = 0.5 + (f2 - 0.5) * 0.15;
            rVal = lerp(rMin, rMax, clamp01(f1 * 0.55 + f2 * 0.45));
          }

          if (style !== 'grille') {
            const gAmt = grime * (style === 'fabric' ? 0.42 : 0.3);
            cr = lerp(cr, grimeRgb[0], gAmt);
            cg = lerp(cg, grimeRgb[1], gAmt);
            cb = lerp(cb, grimeRgb[2], gAmt);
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

      if (opts.drawExtra) opts.drawExtra(ctx, w, h, rng);
      if (opts.scratches) {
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

      const normalStr = opts.normalStrength !== undefined ? opts.normalStrength : 2.8;
      const params = {
        map: toCanvasTex(albedoC, true),
        normalMap: toCanvasTex(heightToNormalCanvas(height, w, h, normalStr), false),
        roughnessMap: toCanvasTex(roughnessToCanvas(rough, w, h), false),
        roughness: 1.0,
        metalness: opts.metalness !== undefined ? opts.metalness : 0.25,
        normalScale: new THREE.Vector2(opts.ns || 0.85, opts.ns || 0.85)
      };
      if (opts.side !== undefined) params.side = opts.side;
      if (opts.transparent) {
        params.transparent = true;
        params.opacity = opts.opacity !== undefined ? opts.opacity : 0.4;
        params.depthWrite = false;
      }
      if (opts.emissive) {
        params.emissive = new THREE.Color(opts.emissive);
        params.emissiveIntensity = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0.6;
      }
      return new THREE.MeshStandardMaterial(params);
    }

    // -------------------------------------------------------------------------
    // Geometry helpers (merged per material, so each model stays at a few meshes)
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
        const count = g.attributes.position.count;
        positions.set(g.attributes.position.array, offset3);
        normals.set(g.attributes.normal.array, offset3);
        const uvAttr = g.attributes.uv;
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
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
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

    function cyl(rTop, rBot, h, seg) {
      return new THREE.CylinderGeometry(rTop, rBot, h, seg);
    }

    // Box whose UVs run in inches: one texture repeat every uvScale inches on each face
    function boxGeo(w, h, d, uvScale) {
      const g = new THREE.BoxGeometry(w, h, d);
      const s = 1 / (uvScale || 24);
      // BoxGeometry face order is +x, -x, +y, -y, +z, -z with 4 vertices each
      const faceSize = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      const uv = g.attributes.uv;
      for (let f = 0; f < 6; f++) {
        for (let k = 0; k < 4; k++) {
          const i = f * 4 + k;
          uv.setXY(i, uv.getX(i) * faceSize[f][0] * s, uv.getY(i) * faceSize[f][1] * s);
        }
      }
      uv.needsUpdate = true;
      return g;
    }

    // Chamfered box via ExtrudeGeometry; the bevel sits inside the requested size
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
      const s = 1 / (uvScale || 24);
      scaleUVs(g, s, s);
      return g;
    }

    function makePipeGeo(ptsArr, radius, tubSegs, radSegs) {
      const vecs = ptsArr.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); });
      const curve = new THREE.CatmullRomCurve3(vecs);
      const g = new THREE.TubeGeometry(curve, tubSegs || 14, radius, radSegs || 8, false);
      scaleUVs(g, 2, 1);
      return g;
    }

    // Flat label plate (UVs 0..1 over the whole face, so the text is not tiled)
    function labelPlane(w, h, x, y, z) {
      return tx(new THREE.PlaneGeometry(w, h), x, y, z);
    }

    // Parts are [materialKey, geometry] pairs; each key becomes one merged mesh
    function layersFrom(parts, matFns) {
      const byKey = {};
      const order = [];
      for (let i = 0; i < parts.length; i++) {
        const key = parts[i][0];
        if (!byKey[key]) {
          byKey[key] = [];
          order.push(key);
        }
        byKey[key].push(parts[i][1]);
      }
      return order.map(function (key) {
        return { geo: mergeGeos(byKey[key]), mat: matFns[key](), name: key };
      });
    }

    function addLayers(group, layers) {
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        const m = new THREE.Mesh(L.geo, L.mat);
        m.name = L.name;
        m.castShadow = !L.mat.transparent;
        m.receiveShadow = true;
        group.add(m);
      }
    }

    // -------------------------------------------------------------------------
    // Shared caches: geometry is built once per kind, materials once per key
    // -------------------------------------------------------------------------
    const CACHE = {};
    const MAT = {};

    function material(key, opts) {
      if (!MAT[key]) MAT[key] = createPbrMaterial(opts);
      return MAT[key];
    }

    function cached(key, make) {
      if (!CACHE[key]) CACHE[key] = make();
      return CACHE[key];
    }

    const HAZARD = { seed: 506, color: '#e2b220', altColor: '#c49518', grimeColor: '#2d2618', style: 'hazard', metalness: 0.24, roughMin: 0.44, roughMax: 0.78 };

    // =========================================================================
    // 1. SLIDING BLAST DOOR (112 tall, two leaves, closed at x 0, no frame)
    // =========================================================================
    const DOOR_H = 112;
    const DOOR_T = 6;
    const DOOR_MATS = {
      plate: function () {
        return material('doorSteel', { seed: 501, color: '#4a524d', altColor: '#3a423e', grimeColor: '#1c1f1a', style: 'metal', metalness: 0.6, roughMin: 0.42, roughMax: 0.72, scratches: 20 });
      },
      rim: function () {
        return material('doorRim', { seed: 502, color: '#6b736e', altColor: '#596260', grimeColor: '#2a2c26', style: 'metal', metalness: 0.75, roughMin: 0.36, roughMax: 0.6, scratches: 30 });
      },
      hazard: function () {
        return material('hazard', HAZARD);
      },
      glass: function () {
        return material('doorGlass', { seed: 510, color: '#1d2a2e', altColor: '#15201f', grimeColor: '#0a0f10', style: 'glass', metalness: 0.2, roughMin: 0.06, roughMax: 0.2 });
      }
    };

    function doorLeafParts(side, leafW, hasWindow) {
      const parts = [];
      const cx = side * leafW * 0.5;
      const rimZ = DOOR_T * 0.5 + 0.35;
      const inset = 3;
      const bar = 1.6;

      parts.push(['plate', tx(makeBeveledBox(leafW, DOOR_H, DOOR_T, 1.2, 24), cx, DOOR_H * 0.5, 0)]);

      // Raised perimeter rim
      parts.push(['rim', tx(boxGeo(leafW - inset * 2, bar, 0.7, 12), cx, inset + bar * 0.5, rimZ)]);
      parts.push(['rim', tx(boxGeo(leafW - inset * 2, bar, 0.7, 12), cx, DOOR_H - inset - bar * 0.5, rimZ)]);
      const sideX = leafW * 0.5 - inset - bar * 0.5;
      parts.push(['rim', tx(boxGeo(bar, DOOR_H - inset * 2, 0.7, 12), cx - sideX, DOOR_H * 0.5, rimZ)]);
      parts.push(['rim', tx(boxGeo(bar, DOOR_H - inset * 2, 0.7, 12), cx + sideX, DOOR_H * 0.5, rimZ)]);

      // Bolt heads along the rims and two edge columns
      const bolt = function (x, y) {
        parts.push(['rim', tx(cyl(1.1, 1.1, 0.7, 6), cx + x, y, rimZ + 0.2, Math.PI * 0.5)]);
      };
      [-0.35, 0, 0.35].forEach(function (f) {
        bolt(f * leafW, inset + bar * 0.5);
        bolt(f * leafW, DOOR_H - inset - bar * 0.5);
      });
      [22, 40, 72, 92].forEach(function (y) {
        bolt(-(leafW * 0.5 - 8.5), y);
        bolt(leafW * 0.5 - 8.5, y);
      });

      // Hazard stripe bands near the bottom and top
      const bandW = leafW - 20;
      parts.push(['hazard', tx(boxGeo(bandW, 14, 0.5, 24), cx, 23, rimZ + 0.1)]);
      parts.push(['hazard', tx(boxGeo(bandW, 14, 0.5, 24), cx, DOOR_H - 23, rimZ + 0.1)]);

      if (hasWindow) {
        const wy = 70;
        const fz = rimZ + 0.2;
        parts.push(['glass', tx(boxGeo(12, 8, 0.4, 12), cx, wy, rimZ + 0.15)]);
        parts.push(['rim', tx(boxGeo(16, 1.2, 0.8, 12), cx, wy + 5, fz)]);
        parts.push(['rim', tx(boxGeo(16, 1.2, 0.8, 12), cx, wy - 5, fz)]);
        parts.push(['rim', tx(boxGeo(1.2, 11.2, 0.8, 12), cx - 7.5, wy, fz)]);
        parts.push(['rim', tx(boxGeo(1.2, 11.2, 0.8, 12), cx + 7.5, wy, fz)]);
      }
      return parts;
    }

    function blastDoorLayers(width) {
      return cached('door:' + width, function () {
        const leafW = width * 0.5;
        return {
          left: layersFrom(doorLeafParts(-1, leafW, true), DOOR_MATS),
          right: layersFrom(doorLeafParts(1, leafW, false), DOOR_MATS)
        };
      });
    }

    // Leaves are built around the seam at x 0 (closed); userData.leaves slide on x
    function slidingDoor(width) {
      const c = blastDoorLayers(width);
      const root = new THREE.Group();
      root.name = 'slidingDoor';
      const left = new THREE.Group();
      left.name = 'doorLeafLeft';
      addLayers(left, c.left);
      const right = new THREE.Group();
      right.name = 'doorLeafRight';
      addLayers(right, c.right);
      root.add(left, right);
      root.userData.leaves = [left, right];
      return root;
    }

    // =========================================================================
    // 2. WALL PANELS (keypad, card 12x18x4; power 40x60x10; back at z 0, centred on y 0)
    // =========================================================================
    const PANEL_MATS = {
      body: function () {
        return material('panelSteel', { seed: 520, w: 256, h: 256, color: '#55605a', altColor: '#434d48', grimeColor: '#22251f', style: 'metal', panels: true, metalness: 0.62, roughMin: 0.38, roughMax: 0.66 });
      },
      dark: function () {
        return material('panelKey', { seed: 521, color: '#1f2326', altColor: '#2a2f33', grimeColor: '#0c0d0e', style: 'metal', metalness: 0.2, roughMin: 0.5, roughMax: 0.8 });
      },
      accent: function () {
        return material('panelGreen', { seed: 522, color: '#2fae5a', altColor: '#23884a', grimeColor: '#0d3a1e', style: 'metal', metalness: 0.15, roughMin: 0.35, roughMax: 0.6 });
      },
      screen: function () {
        return material('panelScreen', { seed: 523, w: 256, h: 128, color: '#0b2a24', altColor: '#082019', grimeColor: '#031210', style: 'glass', metalness: 0.1, roughMin: 0.1, roughMax: 0.25, emissive: '#1f7a62', emissiveIntensity: 0.3 });
      },
      red: function () {
        return material('panelRed', { seed: 524, color: '#c3281c', altColor: '#9a1d14', grimeColor: '#3a0c08', style: 'metal', metalness: 0.3, roughMin: 0.3, roughMax: 0.55 });
      },
      hazard: function () {
        return material('hazard', HAZARD);
      },
      dial: function () {
        return material('dialFace', {
          seed: 525, w: 256, h: 256, color: '#e6e8df', altColor: '#cfd3c8', grimeColor: '#7c8074', style: 'glass', metalness: 0.08, roughMin: 0.16, roughMax: 0.34,
          drawExtra: function (ctx, w, h) {
            const cx = w * 0.5;
            const cy = h * 0.5;
            const r = w * 0.46;
            ctx.fillStyle = '#e8eae0';
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#181a18';
            ctx.lineWidth = 6;
            ctx.stroke();
            ctx.strokeStyle = '#cc2218';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.arc(cx, cy, r * 0.8, -0.35, 0.65);
            ctx.stroke();
            ctx.strokeStyle = '#181a18';
            ctx.lineWidth = 3;
            for (let i = 0; i <= 10; i++) {
              const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
              ctx.lineTo(cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
              ctx.stroke();
            }
            ctx.strokeStyle = '#c81c14';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(-0.2) * r * 0.72, cy + Math.sin(-0.2) * r * 0.72);
            ctx.stroke();
            ctx.fillStyle = '#1a1c1a';
            ctx.beginPath();
            ctx.arc(cx, cy, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      },
      label: function () {
        return material('labelPower', {
          seed: 526, w: 256, h: 48, color: '#d9d6c8', altColor: '#c4c0b0', grimeColor: '#6a6456', style: 'metal', metalness: 0.05, roughMin: 0.5, roughMax: 0.8,
          drawExtra: function (ctx, w, h) {
            ctx.fillStyle = '#16170f';
            ctx.font = 'bold ' + Math.round(h * 0.5) + 'px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('MAIN POWER 480V', w * 0.5, h * 0.5);
          }
        });
      }
    };

    function keypadParts() {
      const parts = [];
      parts.push(['body', tx(makeBeveledBox(12, 18, 4, 0.6, 12), 0, 0, 2)]);
      parts.push(['screen', tx(boxGeo(7, 3, 0.4, 12), -1.2, 5, 4.2)]);
      const rows = [0.6, -1.6, -3.8, -6];
      const cols = [-3, 0, 3];
      rows.forEach(function (ry, r) {
        cols.forEach(function (kx, c) {
          const isEnter = r === rows.length - 1 && c === cols.length - 1;
          parts.push([isEnter ? 'accent' : 'dark', tx(cyl(0.9, 0.9, 0.5, 8), kx, ry, 4.25, Math.PI * 0.5)]);
        });
      });
      return parts;
    }

    function cardParts() {
      const parts = [];
      parts.push(['body', tx(makeBeveledBox(12, 18, 4, 0.6, 12), 0, 0, 2)]);
      parts.push(['body', tx(boxGeo(7, 9, 1.2, 12), 0, -1.5, 4.6)]);
      parts.push(['dark', tx(boxGeo(5.5, 0.6, 0.5, 12), 0, 1.5, 5.45)]);
      parts.push(['dark', tx(new THREE.TorusGeometry(1.2, 0.18, 6, 14), 0, -3.2, 5.3)]);
      [[-5, -7.5], [5, -7.5], [-5, 7.5], [5, 7.5]].forEach(function (p) {
        parts.push(['dark', tx(cyl(0.45, 0.45, 0.3, 6), p[0], p[1], 4.15, Math.PI * 0.5)]);
      });
      return parts;
    }

    function powerParts() {
      const parts = [];
      parts.push(['body', tx(makeBeveledBox(40, 60, 10, 1.2, 12), 0, 0, 5)]);
      parts.push(['hazard', tx(boxGeo(36, 6, 0.5, 24), 0, 19, 10.25)]);
      parts.push(['dial', tx(new THREE.CircleGeometry(4, 24), -9, 6, 10.3)]);
      parts.push(['body', tx(new THREE.TorusGeometry(4.3, 0.4, 6, 24), -9, 6, 10.35)]);
      parts.push(['body', tx(boxGeo(11, 11, 0.6, 12), 9, 6, 10.3)]);
      parts.push(['red', tx(cyl(3.3, 3.8, 2.5, 16), 9, 6, 11.5, Math.PI * 0.5)]);
      parts.push(['body', tx(boxGeo(14, 8, 1.2, 12), 0, -8, 10.6)]);
      parts.push(['dark', tx(boxGeo(1.6, 6, 1.6, 12), -3, -8, 11.8)]);
      parts.push(['label', labelPlane(26, 5, 0, -20, 10.25)]);
      parts.push(['dark', tx(boxGeo(30, 3, 0.4, 12), 0, -27, 10.25)]);
      return parts;
    }

    // Each kind: parts, LED box (size, position) and its colour
    const PANEL_SPECS = {
      keypad: { parts: keypadParts, ledSize: [1.1, 1.1, 0.4], ledPos: [0, 7.2, 4.1], ledColor: 0x3cff6a },
      card: { parts: cardParts, ledSize: [1.1, 1.1, 0.4], ledPos: [0, 7.2, 4.1], ledColor: 0xffb030 },
      power: { parts: powerParts, ledSize: [4, 1.2, 0.4], ledPos: [0, 26.5, 10.2], ledColor: 0xff3b2e }
    };

    function panelCache(kind) {
      const spec = PANEL_SPECS[kind];
      if (!spec) throw new Error('wallPanel: unknown kind "' + kind + '"');
      return cached('panel:' + kind, function () {
        return {
          spec: spec,
          layers: layersFrom(spec.parts(), PANEL_MATS),
          led: new THREE.BoxGeometry(spec.ledSize[0], spec.ledSize[1], spec.ledSize[2])
        };
      });
    }

    function wallPanel(kind) {
      const c = panelCache(kind);
      const g = new THREE.Group();
      g.name = 'wallPanel-' + kind;
      addLayers(g, c.layers);
      const led = new THREE.Mesh(c.led, new THREE.MeshBasicMaterial({ color: c.spec.ledColor }));
      led.name = 'led';
      led.position.set(c.spec.ledPos[0], c.spec.ledPos[1], c.spec.ledPos[2]);
      g.add(led);
      g.userData.led = led;
      return g;
    }

    // =========================================================================
    // 3. SPRINKLER HEAD (ceiling origin, head hangs 8 below y 0 on a short red pipe)
    // =========================================================================
    const SPRINKLER_MATS = {
      plate: function () {
        return material('plateSteel', { seed: 542, color: '#8e9590', altColor: '#777e79', grimeColor: '#3a3e3a', style: 'metal', metalness: 0.7, roughMin: 0.34, roughMax: 0.6 });
      },
      pipe: function () {
        return material('sprinklerRed', { seed: 541, color: '#c42a20', altColor: '#9e1f17', grimeColor: '#3a0c08', style: 'metal', metalness: 0.36, roughMin: 0.3, roughMax: 0.55 });
      },
      brass: function () {
        return material('brass', { seed: 540, color: '#c9a24a', altColor: '#a88535', grimeColor: '#4d3a14', style: 'metal', metalness: 0.6, roughMin: 0.22, roughMax: 0.42 });
      },
      bulb: function () {
        return material('bulbRed', { seed: 543, w: 128, h: 128, color: '#ff3a2a', altColor: '#c81e14', grimeColor: '#6a0c06', style: 'glass', metalness: 0.1, roughMin: 0.1, roughMax: 0.25, emissive: '#ff2a1a', emissiveIntensity: 0.5 });
      }
    };

    function sprinklerLayers() {
      return cached('sprinkler', function () {
        const parts = [];
        parts.push(['plate', tx(cyl(1.6, 1.6, 0.4, 14), 0, -0.2, 0)]);
        parts.push(['pipe', tx(cyl(0.55, 0.55, 3.8, 10), 0, -2.7, 0)]);
        parts.push(['brass', tx(cyl(0.9, 0.9, 0.9, 8), 0, -5.05, 0)]);
        parts.push(['brass', tx(boxGeo(0.35, 2.1, 0.35, 6), 1.2, -6.55, 0)]);
        parts.push(['brass', tx(boxGeo(0.35, 2.1, 0.35, 6), -1.2, -6.55, 0)]);
        parts.push(['brass', tx(cyl(1.6, 1.6, 0.4, 16), 0, -7.8, 0)]);
        parts.push(['bulb', tx(cyl(0.5, 0.5, 0.9, 8), 0, -5.65, 0)]);
        return layersFrom(parts, SPRINKLER_MATS);
      });
    }

    function sprinkler() {
      const g = new THREE.Group();
      g.name = 'sprinkler';
      addLayers(g, sprinklerLayers());
      return g;
    }

    // =========================================================================
    // 4. FUSE BOX (40 x 60 x 12, back at z 0, door open and burnt inside)
    // =========================================================================
    const FUSE_MATS = {
      shell: function () {
        return material('fuseShell', { seed: 530, color: '#4c5550', altColor: '#3d4541', grimeColor: '#1b1d18', style: 'metal', panels: true, metalness: 0.55, roughMin: 0.42, roughMax: 0.7 });
      },
      din: function () {
        return material('din', { seed: 531, color: '#9aa19e', altColor: '#7d8582', grimeColor: '#3a3228', style: 'metal', metalness: 0.8, roughMin: 0.3, roughMax: 0.5 });
      },
      breaker: function () {
        return material('breaker', { seed: 532, color: '#2b2f33', altColor: '#23272a', grimeColor: '#15171a', style: 'fabric', metalness: 0.02, roughMin: 0.5, roughMax: 0.75 });
      },
      soot: function () {
        return material('soot', { seed: 533, color: '#1a1714', altColor: '#0e0c0b', grimeColor: '#080706', style: 'fabric', metalness: 0.0, roughMin: 0.8, roughMax: 0.98 });
      },
      door: function () {
        return material('fuseShell', { seed: 530, color: '#4c5550', altColor: '#3d4541', grimeColor: '#1b1d18', style: 'metal', panels: true, metalness: 0.55, roughMin: 0.42, roughMax: 0.7 });
      },
      label: function () {
        return material('fuseLabel', {
          seed: 534, w: 256, h: 104, color: '#e2b220', altColor: '#c49518', grimeColor: '#4a3e18', style: 'metal', metalness: 0.05, roughMin: 0.5, roughMax: 0.8,
          drawExtra: function (ctx, w, h) {
            ctx.fillStyle = '#e2b220';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#14120a';
            ctx.fillRect(0, 0, w, h * 0.16);
            ctx.fillRect(0, h * 0.84, w, h * 0.16);
            ctx.fillStyle = '#14120a';
            ctx.font = 'bold ' + Math.round(h * 0.25) + 'px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('HIGH VOLTAGE', w * 0.5, h * 0.5);
          }
        });
      }
    };

    function fuseBodyParts() {
      const W = 40;
      const H = 60;
      const D = 12;
      const parts = [];
      parts.push(['shell', tx(boxGeo(W, H, 0.8, 24), 0, 0, 0.4)]);
      parts.push(['shell', tx(boxGeo(W, 0.8, D, 24), 0, H * 0.5 - 0.4, D * 0.5)]);
      parts.push(['shell', tx(boxGeo(W, 0.8, D, 24), 0, -(H * 0.5 - 0.4), D * 0.5)]);
      parts.push(['shell', tx(boxGeo(0.8, H, D, 24), -(W * 0.5 - 0.4), 0, D * 0.5)]);
      parts.push(['shell', tx(boxGeo(0.8, H, D, 24), W * 0.5 - 0.4, 0, D * 0.5)]);

      // Three DIN rails, each carrying a row of breakers, two of them burnt black
      const rails = [16, -2, -20];
      const burnt = function (r, i) {
        return (r === 0 && i === 3) || (r === 1 && i === 6) || (r === 2 && i === 1);
      };
      rails.forEach(function (ry, r) {
        parts.push(['din', tx(boxGeo(34, 1.2, 0.5, 12), 0, ry, 1.05)]);
        for (let i = 0; i < 9; i++) {
          const bx = -14 + i * 3.5;
          const by = ry + 3.6;
          parts.push(['breaker', tx(boxGeo(3.1, 6, 3.2, 12), bx, by, 2.9)]);
          parts.push(['breaker', tx(boxGeo(1.0, 2.4, 1.0, 12), bx, by + 1.0, 5.0)]);
          if (burnt(r, i)) parts.push(['soot', tx(boxGeo(3.4, 6.4, 3.4, 12), bx, by, 2.9)]);
        }
      });

      // Scorch mark on the back plate
      parts.push(['soot', tx(boxGeo(9, 7, 0.1, 12), 6, 6, 0.85)]);

      // Burnt cables dropping from the breakers to the lower terminals, charred tips
      const wires = [
        [[-12, 14, 4.6], [-11, 6, 6.2], [-14, -6, 5.4], [-12, -18, 3.4]],
        [[-2, 14, 4.6], [0, 5, 6.6], [-3, -4, 5.6], [-1, -17, 3.8]],
        [[8, 2, 4.6], [10, -8, 6.0], [7, -18, 4.6]],
        [[12, 16, 4.6], [14, 9, 6.0], [13, -2, 5.8], [10, -18, 4.0]]
      ];
      wires.forEach(function (pts) {
        parts.push(['soot', makePipeGeo(pts, 0.4, 10, 5)]);
        const end = pts[pts.length - 1];
        parts.push(['soot', tx(new THREE.SphereGeometry(0.65, 6, 4), end[0], end[1], end[2])]);
      });
      return parts;
    }

    function fuseDoorParts() {
      const parts = [];
      // Door panel, local origin at its hinge edge
      parts.push(['door', tx(boxGeo(38, 57, 1.2, 24), 19, 0, 0)]);
      [-20, 0, 20].forEach(function (y) {
        parts.push(['door', tx(cyl(0.6, 0.6, 6, 8), 0, y, 0.7)]);
      });
      parts.push(['door', tx(boxGeo(1.2, 8, 1.4, 12), 34, 0, 1.3)]);
      parts.push(['label', labelPlane(24, 10, 19, 12, 0.61)]);
      return parts;
    }

    function fuseBoxLayers() {
      return cached('fuse', function () {
        return {
          body: layersFrom(fuseBodyParts(), FUSE_MATS),
          door: layersFrom(fuseDoorParts(), FUSE_MATS)
        };
      });
    }

    function fuseBox() {
      const c = fuseBoxLayers();
      const g = new THREE.Group();
      g.name = 'fuseBox';
      addLayers(g, c.body);
      // Door hinged on the left edge, swung open about 40 degrees towards +z
      const door = new THREE.Group();
      door.name = 'fuseDoor';
      door.position.set(-19, 0, 12);
      door.rotation.y = -0.7;
      addLayers(door, c.door);
      g.add(door);
      g.userData.door = door;
      return g;
    }

    // =========================================================================
    // 5. HOSPITAL BED (40 x 78 along z, 36 tall, raised head at -z)
    // =========================================================================
    function rubberMat() {
      return material('bedRubber', { seed: 603, color: '#1d1f20', altColor: '#141617', grimeColor: '#0a0a0a', style: 'fabric', metalness: 0.02, roughMin: 0.7, roughMax: 0.9 });
    }

    const BED_MATS = {
      frame: function () {
        return material('bedFrame', { seed: 601, color: '#a9b1b3', altColor: '#959ea1', grimeColor: '#4a4f50', style: 'metal', metalness: 0.6, roughMin: 0.36, roughMax: 0.6 });
      },
      rail: function () {
        return material('bedRail', { seed: 602, color: '#c7ced0', altColor: '#b4bcbe', grimeColor: '#6c7273', style: 'metal', panels: true, metalness: 0.7, roughMin: 0.3, roughMax: 0.5 });
      },
      rubber: rubberMat,
      mattress: function () {
        return material('mattress', { seed: 604, color: '#8fa7b0', altColor: '#7d959e', grimeColor: '#4f5c60', style: 'fabric', metalness: 0.02, roughMin: 0.45, roughMax: 0.7 });
      },
      pillow: function () {
        return material('pillow', { seed: 605, color: '#e7ecec', altColor: '#d6dcdc', grimeColor: '#9aa3a3', style: 'fabric', metalness: 0.02, roughMin: 0.6, roughMax: 0.85 });
      }
    };

    function hospitalBedParts() {
      const p = [];
      // Casters with forks under the frame corners
      [[-16, -33], [16, -33], [-16, 33], [16, 33]].forEach(function (c) {
        p.push(['rubber', tx(cyl(2.4, 2.4, 1.6, 12), c[0], 2.4, c[1], 0, 0, Math.PI * 0.5)]);
        p.push(['frame', tx(boxGeo(2.4, 1.6, 2.4, 12), c[0], 5.2, c[1])]);
      });
      // Base rails, cross members, central spine and motor housing
      [-17, 17].forEach(function (x) { p.push(['frame', tx(boxGeo(1.6, 1.6, 72, 24), x, 7, 0)]); });
      [-33, 33].forEach(function (z) { p.push(['frame', tx(boxGeo(34, 1.6, 1.6, 24), 0, 7, z)]); });
      p.push(['frame', tx(boxGeo(6, 4.4, 60, 24), 0, 9.2, 0)]);
      p.push(['frame', tx(boxGeo(14, 4, 8, 12), 0, 9.5, 28)]);
      // Deck, mattress with raised head section, pillow
      p.push(['frame', tx(boxGeo(34, 1.2, 72, 24), 0, 12.6, 0)]);
      p.push(['mattress', tx(makeBeveledBox(33, 6.4, 71, 1.2, 24), 0, 16.4, 0)]);
      p.push(['mattress', tx(makeBeveledBox(32.6, 4.4, 13, 1.0, 24), 0, 21.6, -32.5)]);
      p.push(['pillow', tx(makeBeveledBox(22, 4.2, 12, 1.6, 12), 0, 26.0, -33)]);
      // Head and foot boards
      p.push(['frame', tx(boxGeo(38, 11, 1.2, 24), 0, 30.5, -38.4)]);
      p.push(['frame', tx(boxGeo(38, 6, 1.2, 24), 0, 15, 38.4)]);
      // Side rails with posts
      [-19.5, 19.5].forEach(function (x) {
        p.push(['rail', tx(boxGeo(0.8, 9, 56, 24), x, 25, 0)]);
        [-28, 28].forEach(function (z) { p.push(['frame', tx(cyl(0.5, 0.5, 9, 8), x, 25, z)]); });
      });
      return p;
    }

    function hospitalBed() {
      const c = cached('hospitalBed', function () { return layersFrom(hospitalBedParts(), BED_MATS); });
      const g = new THREE.Group();
      g.name = 'hospitalBed';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 6. PRIVACY CURTAIN (72 along z, 96 tall, folds run down the height)
    // =========================================================================
    const CURTAIN_HALF = 36;
    const CURTAIN_FABRIC_H = 94.8;

    // Fold profile across the curtain (z is the position along the rail)
    function curtainFold(z) {
      const t = (z + CURTAIN_HALF) / (CURTAIN_HALF * 2);
      return 4.2 * Math.sin(t * Math.PI * 2 * 9 + 0.6) + 1.2 * Math.sin(t * Math.PI * 2 * 23);
    }

    function curtainLayers() {
      return cached('curtain', function () {
        const cloth = new THREE.PlaneGeometry(CURTAIN_HALF * 2, CURTAIN_FABRIC_H, 54, 24);
        const pos = cloth.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const z = pos.getX(i);
          pos.setXYZ(i, curtainFold(z), pos.getY(i) + CURTAIN_FABRIC_H * 0.5, z);
        }
        cloth.computeVertexNormals();

        const hooks = [];
        for (let z = -34; z <= 34; z += 4) {
          hooks.push(tx(cyl(0.6, 0.6, 1.4, 6), curtainFold(z), 94.4, z));
        }
        const parts = [
          ['cloth', cloth],
          ['rail', tx(boxGeo(1.2, 1.2, CURTAIN_HALF * 2, 12), 0, 95.4, 0)],
          ['rail', tx(boxGeo(1.2, 0.6, CURTAIN_HALF * 2, 12), 0, 94.5, 0)]
        ];
        hooks.forEach(function (h) { parts.push(['rail', h]); });
        return layersFrom(parts, {
          cloth: function () {
            return material('curtainCloth', { seed: 611, color: '#9fb8a4', altColor: '#8aa592', grimeColor: '#4d5d50', style: 'fabric', metalness: 0, roughMin: 0.8, roughMax: 0.95, side: THREE.DoubleSide });
          },
          rail: function () { return BED_MATS.frame(); }
        });
      });
    }

    function curtain() {
      const g = new THREE.Group();
      g.name = 'curtain';
      addLayers(g, curtainLayers());
      return g;
    }

    // =========================================================================
    // 7. IV STAND (5-star base on casters, 62 tall, saline bag and drip line)
    // =========================================================================
    const IV_MATS = {
      frame: BED_MATS.frame,
      rubber: rubberMat,
      fluid: function () {
        return material('ivFluid', { seed: 621, w: 128, h: 128, color: '#e3f1f5', altColor: '#cfe4ec', grimeColor: '#8aa6b0', style: 'glass', metalness: 0.05, roughMin: 0.1, roughMax: 0.3, emissive: '#6d8f9a', emissiveIntensity: 0.12 });
      },
      tube: function () {
        return material('ivTube', { seed: 622, w: 128, h: 128, color: '#f1f4f4', altColor: '#dfe5e6', grimeColor: '#9aa5a8', style: 'glass', metalness: 0.02, roughMin: 0.2, roughMax: 0.4 });
      }
    };

    function ivStandParts() {
      const p = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        p.push(['frame', tx(boxGeo(10.5, 1.0, 1.2, 12), ca * 5.2, 1.6, sa * 5.2, 0, -a)]);
        p.push(['rubber', tx(cyl(0.9, 0.9, 0.7, 8), ca * 10.6, 0.9, sa * 10.6, 0, 0, Math.PI * 0.5)]);
      }
      p.push(['frame', tx(cyl(1.6, 1.6, 2.2, 12), 0, 2.4, 0)]);
      p.push(['frame', tx(cyl(0.55, 0.55, 58, 10), 0, 33, 0)]);
      p.push(['frame', tx(cyl(0.9, 0.9, 2, 12), 0, 60, 0)]);
      p.push(['frame', tx(boxGeo(8.4, 0.8, 0.8, 12), 4.2, 62.2, 0)]);
      p.push(['frame', tx(cyl(0.3, 0.3, 3, 6), 7.6, 60.5, 0)]);
      p.push(['fluid', tx(cyl(2.8, 2.8, 10, 14), 7.6, 52.5, 0)]);
      p.push(['tube', tx(cyl(0.35, 0.35, 3, 6), 7.6, 45.5, 0)]);
      p.push(['tube', makePipeGeo([[7.6, 44, 0], [6.4, 36, 1.0], [4.0, 26, 1.5], [1.4, 19, 0.6]], 0.2, 14, 5)]);
      p.push(['fluid', tx(cyl(0.8, 0.8, 3.2, 8), 1.4, 17.0, 0.6)]);
      return p;
    }

    function ivStand() {
      const c = cached('ivStand', function () { return layersFrom(ivStandParts(), IV_MATS); });
      const g = new THREE.Group();
      g.name = 'ivStand';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 8. MEDICINE CABINET (66 wide, 100 tall, 32 deep, glass doors facing +z)
    // =========================================================================
    const CAB_MATS = {
      paint: function () {
        return material('cabPaint', { seed: 631, color: '#e4e8e6', altColor: '#d3d9d6', grimeColor: '#8d958f', style: 'metal', panels: true, metalness: 0.2, roughMin: 0.3, roughMax: 0.55 });
      },
      glass: function () {
        return material('cabGlass', { seed: 632, w: 128, h: 128, color: '#8fb4bf', altColor: '#7aa3ae', grimeColor: '#2f4a52', style: 'glass', metalness: 0.1, roughMin: 0.05, roughMax: 0.2, transparent: true, opacity: 0.32 });
      },
      amber: function () {
        return material('bottleAmber', { seed: 633, w: 128, h: 128, color: '#c2701d', altColor: '#a35b14', grimeColor: '#4a2a08', style: 'glass', metalness: 0.1, roughMin: 0.08, roughMax: 0.22 });
      },
      white: function () {
        return material('bottleWhite', { seed: 634, w: 128, h: 128, color: '#f4f4f0', altColor: '#e1e1dc', grimeColor: '#9a9a94', style: 'metal', metalness: 0.05, roughMin: 0.3, roughMax: 0.5 });
      },
      steel: BED_MATS.frame
    };

    function medicineCabinetParts() {
      const W = 66;
      const H = 98;
      const D = 32;
      const y0 = 2;
      const yc = y0 + H * 0.5;
      const p = [];
      p.push(['paint', tx(boxGeo(W, H, 0.8, 24), 0, yc, -D * 0.5 + 0.4)]);
      p.push(['paint', tx(boxGeo(W, 1.2, D, 24), 0, y0 + 0.6, 0)]);
      p.push(['paint', tx(boxGeo(W, 1.2, D, 24), 0, y0 + H - 0.6, 0)]);
      p.push(['paint', tx(boxGeo(1.2, H, D, 24), -(W * 0.5 - 0.6), yc, 0)]);
      p.push(['paint', tx(boxGeo(1.2, H, D, 24), W * 0.5 - 0.6, yc, 0)]);
      [-1, 1].forEach(function (x) { p.push(['paint', tx(cyl(1.6, 1.6, 2, 8), x * 29, 1, x * 12)]); });
      [22, 42, 62, 82].forEach(function (y) {
        p.push(['paint', tx(boxGeo(W - 2.4, 0.8, D - 1.6, 24), 0, y, -0.4)]);
      });

      // Two doors: painted frame bars around a glass pane, handles at the centre seam
      const dW = (W - 0.8) * 0.5;
      [-1, 1].forEach(function (s) {
        const cx = s * (dW * 0.5 + 0.2);
        p.push(['paint', tx(boxGeo(dW, 1.6, 1.0, 12), cx, y0 + H - 0.8, 15.5)]);
        p.push(['paint', tx(boxGeo(dW, 1.6, 1.0, 12), cx, y0 + 0.8, 15.5)]);
        p.push(['paint', tx(boxGeo(1.6, H, 1.0, 12), cx + s * (dW * 0.5 - 0.8), yc, 15.5)]);
        p.push(['paint', tx(boxGeo(1.6, H, 1.0, 12), cx - s * (dW * 0.5 - 0.8), yc, 15.5)]);
        p.push(['glass', tx(boxGeo(dW - 3.2, H - 4.0, 0.3, 12), cx, yc, 15.85)]);
        p.push(['steel', tx(boxGeo(0.9, 16, 1.2, 12), s * 1.8, yc, 16.4)]);
      });

      // Stock on each shelf: amber bottles with white plastic ones mixed in
      [22, 42, 62, 82].forEach(function (y, r) {
        for (let i = 0; i < 7; i++) {
          const bx = -26 + i * 8.6 + (r % 2) * 2;
          const bz = (i % 2 ? -4 : 4) + (r - 1.5) * 0.8;
          const kind = (i + r) % 3 === 0 ? 'white' : 'amber';
          p.push([kind, tx(cyl(1.1, 1.2, 5, 8), bx, y + 2.9, bz)]);
        }
      });
      return p;
    }

    function medicineCabinet() {
      const c = cached('medicineCabinet', function () { return layersFrom(medicineCabinetParts(), CAB_MATS); });
      const g = new THREE.Group();
      g.name = 'medicineCabinet';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 9. MORGUE TABLE (40 x 78 along z, steel slab 35 tall, covered body)
    // =========================================================================
    const MORGUE_MATS = {
      steel: function () {
        return material('morgueSteel', { seed: 641, color: '#c3c9cc', altColor: '#aeb5b9', grimeColor: '#5a6064', style: 'metal', metalness: 0.85, roughMin: 0.22, roughMax: 0.42, scratches: 24 });
      },
      rubber: rubberMat,
      sheet: function () {
        return material('sheetCloth', {
          seed: 642, color: '#e4e2d8', altColor: '#d2cfc2', grimeColor: '#8f8a7c', style: 'fabric', metalness: 0, roughMin: 0.7, roughMax: 0.9, side: THREE.DoubleSide,
          drawExtra: function (ctx, w, h, rng) {
            for (let i = 0; i < 9; i++) {
              ctx.fillStyle = i < 4 ? 'rgba(92,30,18,0.42)' : 'rgba(120,70,40,0.25)';
              ctx.beginPath();
              ctx.arc(w * (0.3 + rng() * 0.4), h * (0.2 + rng() * 0.6), 6 + rng() * 14, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        });
      }
    };

    // Height of the covered body above the slab: torso, head and legs as soft bumps
    function morgueBodyBump(x, z) {
      const torso = 6.5 * Math.exp(-(x * x) / (2 * 9 * 9) - ((z + 4) * (z + 4)) / (2 * 17 * 17));
      const head = 4.2 * Math.exp(-(x * x) / (2 * 3.8 * 3.8) - ((z + 31) * (z + 31)) / (2 * 4.5 * 4.5));
      const legs = 3.6 * Math.exp(-(((Math.abs(x) - 4.6) * (Math.abs(x) - 4.6)) / (2 * 9) + ((z - 26) * (z - 26)) / (2 * 121)));
      return torso + head + legs;
    }

    function morgueSheetGeo() {
      const g = new THREE.PlaneGeometry(31, 72, 20, 48);
      g.rotateX(-Math.PI * 0.5);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        pos.setY(i, 34.4 + morgueBodyBump(x, z));
      }
      g.computeVertexNormals();
      return g;
    }

    function morgueTableLayers() {
      return cached('morgueTable', function () {
        const parts = [];
        parts.push(['steel', tx(boxGeo(38, 2, 76, 24), 0, 33, 0)]);
        parts.push(['steel', tx(boxGeo(0.8, 1.6, 78, 24), -19.6, 34.2, 0)]);
        parts.push(['steel', tx(boxGeo(0.8, 1.6, 78, 24), 19.6, 34.2, 0)]);
        parts.push(['steel', tx(boxGeo(40, 1.6, 0.8, 24), 0, 34.2, -38.6)]);
        parts.push(['steel', tx(boxGeo(40, 1.6, 0.8, 24), 0, 34.2, 38.6)]);
        parts.push(['steel', tx(cyl(3.2, 3.2, 27, 14), 0, 18.5, 0)]);
        parts.push(['steel', tx(boxGeo(30, 2, 56, 24), 0, 4, 0)]);
        [-1, 1].forEach(function (sx) {
          [-1, 1].forEach(function (sz) {
            parts.push(['steel', tx(boxGeo(2.4, 1.6, 2.4, 12), sx * 13, 4.4, sz * 23)]);
            parts.push(['rubber', tx(cyl(2.4, 2.4, 1.6, 12), sx * 13, 2.4, sz * 23, 0, 0, Math.PI * 0.5)]);
          });
        });
        parts.push(['sheet', morgueSheetGeo()]);
        return layersFrom(parts, MORGUE_MATS);
      });
    }

    function morgueTable() {
      const g = new THREE.Group();
      g.name = 'morgueTable';
      addLayers(g, morgueTableLayers());
      return g;
    }

    // =========================================================================
    // 10. MORGUE DRAWERS (66 wide, 100 tall, 32 deep, 3 x 6 steel drawers, front +z)
    // =========================================================================
    const DRAWER_MATS = {
      body: function () {
        return material('morgueBody', { seed: 651, color: '#aeb6ba', altColor: '#9aa3a8', grimeColor: '#4d5457', style: 'metal', panels: true, metalness: 0.8, roughMin: 0.26, roughMax: 0.46 });
      },
      front: function () {
        return material('drawerFront', { seed: 652, color: '#c9cfd2', altColor: '#b5bcc0', grimeColor: '#6a7174', style: 'metal', metalness: 0.85, roughMin: 0.2, roughMax: 0.38, scratches: 18 });
      },
      handle: function () {
        return material('drawerHandle', { seed: 653, color: '#8b9296', altColor: '#777e82', grimeColor: '#3d4347', style: 'metal', metalness: 0.9, roughMin: 0.2, roughMax: 0.4 });
      },
      tag: function () {
        return material('morgueTag', {
          seed: 654, w: 256, h: 64, color: '#eeeee8', altColor: '#dcdcd4', grimeColor: '#8a8a80', style: 'metal', metalness: 0.02, roughMin: 0.5, roughMax: 0.8,
          drawExtra: function (ctx, w, h) {
            ctx.fillStyle = '#16181a';
            ctx.font = 'bold ' + Math.round(h * 0.34) + 'px monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText('CASE 0143', w * 0.06, h * 0.5);
          }
        });
      }
    };

    function morgueDrawersLayers() {
      return cached('morgueDrawers', function () {
        const parts = [];
        parts.push(['body', tx(boxGeo(66, 100, 0.8, 24), 0, 50, -15.6)]);
        parts.push(['body', tx(boxGeo(66, 1.2, 32, 24), 0, 99.4, 0)]);
        parts.push(['body', tx(boxGeo(66, 1.2, 32, 24), 0, 0.6, 0)]);
        parts.push(['body', tx(boxGeo(1.2, 100, 32, 24), -32.4, 50, 0)]);
        parts.push(['body', tx(boxGeo(1.2, 100, 32, 24), 32.4, 50, 0)]);
        parts.push(['body', tx(boxGeo(1.2, 100, 31, 24), -11, 50, 0)]);
        parts.push(['body', tx(boxGeo(1.2, 100, 31, 24), 11, 50, 0)]);

        const rowH = 97.6 / 6;
        for (let r = 0; r < 6; r++) {
          const yc = 1.2 + (r + 0.5) * rowH;
          [-22, 0, 22].forEach(function (x) {
            parts.push(['front', tx(boxGeo(21.2, 15.2, 0.6, 24), x, yc, 15.7)]);
            parts.push(['handle', tx(boxGeo(9, 0.9, 0.8, 12), x, yc + 4.8, 16.35)]);
            parts.push(['tag', labelPlane(6, 1.6, x + 6.2, yc - 5, 16.02)]);
          });
        }
        return layersFrom(parts, DRAWER_MATS);
      });
    }

    function morgueDrawers() {
      const g = new THREE.Group();
      g.name = 'morgueDrawers';
      addLayers(g, morgueDrawersLayers());
      return g;
    }

    // =========================================================================
    // 11. ELEVATOR CAB (92 x 92 open platform, floor top at y 0, cage sides on +-z, 100 tall)
    // =========================================================================
    function diamondPlate(ctx, w, h) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 3;
      for (let i = -h; i < w + h; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, h);
        ctx.lineTo(i + h, 0);
        ctx.stroke();
      }
    }

    const ELEV_MATS = {
      deck: function () {
        return material('elevDeck', { seed: 701, w: 256, h: 256, color: '#50565a', altColor: '#3f4549', grimeColor: '#1f2224', style: 'metal', metalness: 0.6, roughMin: 0.36, roughMax: 0.6, drawExtra: diamondPlate });
      },
      frame: function () {
        return material('elevFrame', { seed: 702, color: '#3b4347', altColor: '#2e3437', grimeColor: '#17191b', style: 'metal', panels: true, metalness: 0.6, roughMin: 0.38, roughMax: 0.62 });
      },
      grille: function () {
        return material('elevGrille', { seed: 703, color: '#7d878c', altColor: '#687378', grimeColor: '#363d41', style: 'grille', metalness: 0.7, roughMin: 0.4, roughMax: 0.7, side: THREE.DoubleSide });
      },
      lens: function () {
        return material('elevLens', { seed: 704, w: 128, h: 128, color: '#fff0c8', altColor: '#ffe0a0', grimeColor: '#c0a060', style: 'glass', metalness: 0.05, roughMin: 0.1, roughMax: 0.2, emissive: '#ffcf7a', emissiveIntensity: 1.6 });
      }
    };

    function elevatorParts() {
      const p = [];
      p.push(['deck', tx(boxGeo(92, 4, 92, 24), 0, -2, 0)]);
      [-42, 0, 42].forEach(function (x) { p.push(['frame', tx(boxGeo(4, 6, 92, 24), x, -7, 0)]); });
      [-42, 42].forEach(function (z) { p.push(['frame', tx(boxGeo(92, 6, 4, 24), 0, -7, z)]); });
      // Posts and rails on the two cage sides only (open on +-x)
      [-45, -22.5, 0, 22.5, 45].forEach(function (x) {
        [-44, 44].forEach(function (z) { p.push(['frame', tx(boxGeo(2, 98, 2, 12), x, 49, z)]); });
      });
      [-44, 44].forEach(function (z) {
        [4, 50, 96].forEach(function (y) { p.push(['frame', tx(boxGeo(92, 2, 2, 12), 0, y, z)]); });
        const mesh = new THREE.PlaneGeometry(90, 90);
        scaleUVs(mesh, 0.55, 0.55);
        p.push(['grille', tx(mesh, 0, 50, z, 0, z < 0 ? Math.PI : 0)]);
      });
      // Roof beams and a lamp hung under the roof
      [-44, 44].forEach(function (z) { p.push(['frame', tx(boxGeo(92, 2, 2, 12), 0, 99, z)]); });
      [-44, 44].forEach(function (x) { p.push(['frame', tx(boxGeo(2, 2, 90, 12), x, 99, 0)]); });
      p.push(['frame', tx(boxGeo(14, 3, 8, 12), 0, 96.5, 0)]);
      p.push(['lens', tx(boxGeo(12, 0.4, 6, 12), 0, 94.8, 0)]);
      return p;
    }

    function elevatorCab() {
      const c = cached('elevatorCab', function () { return layersFrom(elevatorParts(), ELEV_MATS); });
      const g = new THREE.Group();
      g.name = 'elevatorCab';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 12. PUMP (56 wide, 80 tall, motor, volute, flanges, gauge; suction faces -z)
    // =========================================================================
    const PUMP_MATS = {
      paint: function () {
        return material('pumpPaint', { seed: 751, color: '#2c5a72', altColor: '#234a5e', grimeColor: '#18242b', style: 'metal', metalness: 0.5, roughMin: 0.42, roughMax: 0.7, scratches: 12 });
      },
      steel: function () {
        return material('pumpSteel', { seed: 752, color: '#8a9296', altColor: '#7a8387', grimeColor: '#3a3e40', style: 'metal', metalness: 0.85, roughMin: 0.3, roughMax: 0.5 });
      },
      dial: PANEL_MATS.dial
    };

    function pumpParts() {
      const p = [];
      p.push(['paint', tx(boxGeo(56, 4, 56, 24), 0, 2, 0)]);
      p.push(['steel', tx(boxGeo(12, 6, 40, 24), 0, 7, 0)]);
      p.push(['paint', tx(boxGeo(16, 12, 40, 24), 0, 10, 0)]);
      // Volute casing (axis along z) with its suction flange and bolts
      p.push(['paint', tx(cyl(22, 22, 14, 28), 0, 36, -19, Math.PI * 0.5)]);
      p.push(['steel', tx(cyl(12.5, 12.5, 2.4, 24), 0, 36, -25.2, Math.PI * 0.5)]);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.push(['steel', tx(cyl(0.8, 0.8, 2.4, 6), Math.cos(a) * 10, 36 + Math.sin(a) * 10, -25.2, Math.PI * 0.5)]);
      }
      // Discharge nozzle on top with flange and bolts
      p.push(['paint', tx(cyl(6.5, 6.5, 20, 16), 0, 68, -19)]);
      p.push(['steel', tx(cyl(9, 9, 2, 16), 0, 79, -19)]);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.push(['steel', tx(cyl(0.8, 0.8, 2, 6), Math.cos(a) * 7.8, 79, -19 + Math.sin(a) * 7.8)]);
      }
      // Motor on the same axis, flange to the volute, fan cover and cooling ribs
      p.push(['paint', tx(cyl(14, 14, 36, 28), 0, 36, 6, Math.PI * 0.5)]);
      p.push(['steel', tx(cyl(15, 15, 2, 24), 0, 36, -11, Math.PI * 0.5)]);
      p.push(['paint', tx(cyl(12.5, 12.5, 4, 20), 0, 36, 26, Math.PI * 0.5)]);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.push(['paint', tx(boxGeo(1.4, 1.4, 30, 12), Math.cos(a) * 14.6, 36 + Math.sin(a) * 14.6, 6)]);
      }
      p.push(['paint', tx(boxGeo(10, 8, 20, 24), 0, 18, 6)]);
      p.push(['paint', tx(boxGeo(9, 8, 9, 12), 0, 54, 4)]);
      // Pressure gauge on a short stub from the nozzle, dial facing the suction side
      p.push(['paint', tx(boxGeo(4, 1.6, 1.6, 12), 8.5, 70, -19)]);
      p.push(['paint', tx(cyl(4.5, 4.5, 2.4, 20), 11.5, 70, -19, Math.PI * 0.5)]);
      p.push(['steel', tx(new THREE.TorusGeometry(4.2, 0.35, 6, 20), 11.5, 70, -20.4)]);
      p.push(['dial', tx(new THREE.CircleGeometry(3.9, 20), 11.5, 70, -20.3, 0, Math.PI)]);
      return p;
    }

    function pump() {
      const c = cached('pump', function () { return layersFrom(pumpParts(), PUMP_MATS); });
      const g = new THREE.Group();
      g.name = 'pump';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 13. SERVER RACK (38 x 92 x 40, front perforated door toward -z)
    // =========================================================================
    const RACK_MATS = {
      frame: function () {
        return material('rackSteel', { seed: 731, color: '#2a3034', altColor: '#20262a', grimeColor: '#101315', style: 'metal', panels: true, metalness: 0.55, roughMin: 0.4, roughMax: 0.66 });
      },
      grille: function () {
        return material('rackGrille', { seed: 732, color: '#343c42', altColor: '#2a3237', grimeColor: '#121517', style: 'grille', metalness: 0.6, roughMin: 0.4, roughMax: 0.7, side: THREE.DoubleSide });
      },
      green: function () {
        return material('rackLedGreen', { seed: 733, w: 64, h: 64, color: '#1fff6a', altColor: '#18c850', grimeColor: '#0a4020', style: 'glass', metalness: 0.1, roughMin: 0.2, roughMax: 0.4, emissive: '#22ff66', emissiveIntensity: 1.4 });
      },
      amber: function () {
        return material('rackLedAmber', { seed: 734, w: 64, h: 64, color: '#ffb42a', altColor: '#e0901a', grimeColor: '#5a3a08', style: 'glass', metalness: 0.1, roughMin: 0.2, roughMax: 0.4, emissive: '#ffa610', emissiveIntensity: 1.4 });
      }
    };

    function serverRackParts() {
      const p = [];
      [-18.2, 18.2].forEach(function (x) {
        [-19.2, 19.2].forEach(function (z) { p.push(['frame', tx(boxGeo(1.6, 92, 1.6, 12), x, 46, z)]); });
      });
      p.push(['frame', tx(boxGeo(38, 1.4, 40, 24), 0, 91.3, 0)]);
      p.push(['frame', tx(boxGeo(38, 1.4, 40, 24), 0, 0.7, 0)]);
      [-18.6, 18.6].forEach(function (x) { p.push(['frame', tx(boxGeo(0.8, 90, 40, 24), x, 46, 0)]); });
      p.push(['frame', tx(boxGeo(38, 90, 0.8, 24), 0, 46, 19.6)]);
      // Perforated front door (plane facing -z) inside a steel bezel
      const door = new THREE.PlaneGeometry(35, 88);
      scaleUVs(door, 0.5, 0.5);
      p.push(['grille', tx(door, 0, 46, -20.2, 0, Math.PI)]);
      // Status LEDs down the right-hand bezel
      for (let i = 0; i < 22; i++) {
        const key = i % 5 === 3 ? 'amber' : 'green';
        p.push([key, tx(boxGeo(0.7, 0.7, 0.4, 12), 15.6, 3 + i * 4, -20.5)]);
      }
      return p;
    }

    function serverRack() {
      const c = cached('serverRack', function () { return layersFrom(serverRackParts(), RACK_MATS); });
      const g = new THREE.Group();
      g.name = 'serverRack';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 14. BUNK BED (64 along x, 80 along z, 80 tall, two tiers, ladder at +z)
    // =========================================================================
    const BUNK_MATS = {
      steel: function () {
        return material('bunkSteel', { seed: 771, color: '#8f989c', altColor: '#7c868a', grimeColor: '#3a3f42', style: 'metal', metalness: 0.7, roughMin: 0.34, roughMax: 0.6 });
      },
      deck: function () {
        return material('bunkDeck', { seed: 772, color: '#6b7277', altColor: '#596065', grimeColor: '#262a2d', style: 'metal', panels: true, metalness: 0.55, roughMin: 0.42, roughMax: 0.66 });
      },
      mattress: function () {
        return material('bunkMattress', { seed: 773, color: '#3f5068', altColor: '#33415a', grimeColor: '#1b2230', style: 'fabric', metalness: 0.02, roughMin: 0.5, roughMax: 0.75 });
      },
      pillow: function () {
        return material('bunkPillow', { seed: 774, color: '#dfe4e6', altColor: '#c9d0d3', grimeColor: '#8a9296', style: 'fabric', metalness: 0.02, roughMin: 0.6, roughMax: 0.85 });
      }
    };

    function bunkBedParts() {
      const p = [];
      // Posts (shared middle posts between the two bunks), top frame and cross bars per tier
      [-31.2, 0, 31.2].forEach(function (x) {
        [-39, 39].forEach(function (z) { p.push(['steel', tx(boxGeo(1.6, 80, 1.6, 12), x, 40, z)]); });
      });
      [-39, 39].forEach(function (z) { p.push(['steel', tx(boxGeo(64, 1.6, 1.6, 12), 0, 79.2, z)]); });
      [-31.2, 31.2].forEach(function (x) { p.push(['steel', tx(boxGeo(1.6, 1.6, 78, 12), x, 79.2, 0)]); });
      [16, 50].forEach(function (h) {
        [-39, 39].forEach(function (z) { p.push(['steel', tx(boxGeo(64, 1.2, 1.2, 12), 0, h, z)]); });
        [-31.2, 0, 31.2].forEach(function (x) { p.push(['steel', tx(boxGeo(1.2, 1.2, 78, 12), x, h, 0)]); });
        // Decks and mattresses on each side of the centre post
        [-15.6, 15.6].forEach(function (x) {
          p.push(['deck', tx(boxGeo(29.6, 1.2, 77, 24), x, h + 1.2, 0)]);
          p.push(['mattress', tx(makeBeveledBox(29, 5, 76, 1.0, 24), x, h + 4.3, 0)]);
          p.push(['pillow', tx(makeBeveledBox(24, 3, 10, 1.2, 12), x, h + 8.3, -32)]);
        });
      });
      // Guard rails on the outer edge and head end of the upper bunk
      [-30.3, 30.3].forEach(function (x) { p.push(['steel', tx(boxGeo(1.0, 12, 76, 24), x, 62, 0)]); });
      p.push(['steel', tx(boxGeo(64, 12, 1.0, 24), 0, 62, -38.5)]);
      // Ladder at the foot end, standing just outside the frame
      [12, 20].forEach(function (x) { p.push(['steel', tx(boxGeo(0.9, 54, 0.9, 12), x, 27, 40.6)]); });
      for (let i = 0; i < 13; i++) {
        p.push(['steel', tx(boxGeo(8.2, 0.8, 0.8, 12), 16, 4 + i * 4, 40.6)]);
      }
      return p;
    }

    function bunkBed() {
      const c = cached('bunkBed', function () { return layersFrom(bunkBedParts(), BUNK_MATS); });
      const g = new THREE.Group();
      g.name = 'bunkBed';
      addLayers(g, c);
      return g;
    }

    // =========================================================================
    // 15. LOCKER (30 x 84 x 28, door and vents toward +z)
    // =========================================================================
    const LOCKER_MATS = {
      paint: function () {
        return material('lockerPaint', { seed: 761, color: '#4c6170', altColor: '#3d4f5c', grimeColor: '#1d262c', style: 'metal', panels: true, metalness: 0.45, roughMin: 0.4, roughMax: 0.66, scratches: 14 });
      },
      slot: function () {
        return material('lockerSlot', { seed: 762, color: '#16191b', altColor: '#101314', grimeColor: '#070808', style: 'fabric', metalness: 0.02, roughMin: 0.7, roughMax: 0.9 });
      },
      steel: PUMP_MATS.steel,
      tag: function () {
        return material('lockerTag', {
          seed: 763, w: 128, h: 48, color: '#e9ebe6', altColor: '#d4d8d1', grimeColor: '#7d8178', style: 'metal', metalness: 0.02, roughMin: 0.5, roughMax: 0.8,
          drawExtra: function (ctx, w, h) {
            ctx.fillStyle = '#1a1c1e';
            ctx.font = 'bold ' + Math.round(h * 0.6) + 'px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('A-14', w * 0.5, h * 0.5);
          }
        });
      }
    };

    function lockerParts() {
      const p = [];
      p.push(['paint', tx(boxGeo(1.2, 84, 28, 24), -14.4, 42, 0)]);
      p.push(['paint', tx(boxGeo(1.2, 84, 28, 24), 14.4, 42, 0)]);
      p.push(['paint', tx(boxGeo(30, 1.2, 28, 24), 0, 83.4, 0)]);
      p.push(['paint', tx(boxGeo(30, 1.2, 28, 24), 0, 0.6, 0)]);
      p.push(['paint', tx(boxGeo(27.6, 84, 0.8, 24), 0, 42, -13.6)]);
      p.push(['paint', tx(boxGeo(29, 83, 1.2, 24), 0, 41.5, 13.4)]);
      [14, 42, 70].forEach(function (y) { p.push(['steel', tx(boxGeo(0.8, 6, 1.2, 12), -14.6, y, 13.4)]); });
      [66, 68.5, 71, 73.5, 76].forEach(function (y) { p.push(['slot', tx(boxGeo(18, 0.8, 0.2, 12), 0, y, 14.05)]); });
      p.push(['steel', tx(boxGeo(1.4, 7, 0.6, 12), 11, 40, 14.3)]);
      p.push(['tag', labelPlane(4, 1.4, -8, 70, 14.06)]);
      return p;
    }

    function locker() {
      const c = cached('locker', function () { return layersFrom(lockerParts(), LOCKER_MATS); });
      const g = new THREE.Group();
      g.name = 'locker';
      addLayers(g, c);
      return g;
    }

    return {
      elevatorCab: elevatorCab,
      pump: pump,
      serverRack: serverRack,
      bunkBed: bunkBed,
      locker: locker,
      slidingDoor: slidingDoor,
      wallPanel: wallPanel,
      sprinkler: sprinkler,
      fuseBox: fuseBox,
      hospitalBed: hospitalBed,
      curtain: curtain,
      ivStand: ivStand,
      medicineCabinet: medicineCabinet,
      morgueTable: morgueTable,
      morgueDrawers: morgueDrawers
    };
  }

  global.BaseAssets = BaseAssets;
})(typeof window !== 'undefined' ? window : globalThis);
