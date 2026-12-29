(function (root) {
  'use strict';

  var CACHE = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var FALLBACK_THREE = null;
  var FALLBACK_RESULT = null;

  // Deterministic Mulberry32 PRNG (no nondeterministic randomness)
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(ix, iy, seed) {
    var h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }

  function clampByte(v) {
    return v <= 0 ? 0 : (v >= 255 ? 255 : (v + 0.5) | 0);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(e0, e1, x) {
    var t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }

  function quintic(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function wrapInt(i, n) {
    var r = i % n;
    return r < 0 ? r + n : r;
  }

  function makeCanvas(size) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  // Fast seamless periodic value-noise FBM with optional anisotropic period (px, py)
  // octaves: array of [px, py, weight]
  function makePeriodicFbm(size, octaves, seed) {
    var out = new Float32Array(size * size);
    var totalW = 0;
    var o, i, x, y;
    var ix0 = new Int32Array(size);
    var ix1 = new Int32Array(size);
    var tx = new Float32Array(size);
    var iy0 = new Int32Array(size);
    var iy1 = new Int32Array(size);
    var ty = new Float32Array(size);

    for (o = 0; o < octaves.length; o++) {
      var px = Math.max(1, octaves[o][0] | 0);
      var py = Math.max(1, octaves[o][1] | 0);
      var w = octaves[o][2];
      var oSeed = (seed + Math.imul(o + 1, 0x9e3779b1)) | 0;
      totalW += w;

      var grid = new Float32Array(px * py);
      for (y = 0; y < py; y++) {
        var rOff = y * px;
        for (x = 0; x < px; x++) {
          grid[rOff + x] = hash2(x, y, oSeed);
        }
      }

      var scaleX = px / size;
      var scaleY = py / size;
      for (i = 0; i < size; i++) {
        var fx = i * scaleX;
        var gx = fx | 0;
        ix0[i] = gx % px;
        ix1[i] = (gx + 1) % px;
        tx[i] = quintic(fx - gx);

        var fy = i * scaleY;
        var gy = fy | 0;
        iy0[i] = (gy % py) * px;
        iy1[i] = ((gy + 1) % py) * px;
        ty[i] = quintic(fy - gy);
      }

      for (y = 0; y < size; y++) {
        var rowOut = y * size;
        var gRow0 = iy0[y];
        var gRow1 = iy1[y];
        var wy = ty[y];
        for (x = 0; x < size; x++) {
          var gx0 = ix0[x];
          var gx1 = ix1[x];
          var wx = tx[x];
          var v00 = grid[gRow0 + gx0];
          var v10 = grid[gRow0 + gx1];
          var v01 = grid[gRow1 + gx0];
          var v11 = grid[gRow1 + gx1];
          var a = v00 + (v10 - v00) * wx;
          var b = v01 + (v11 - v01) * wx;
          out[rowOut + x] += (a + (b - a) * wy) * w;
        }
      }
    }

    if (totalW > 0) {
      var invW = 1 / totalW;
      for (i = 0; i < out.length; i++) {
        out[i] *= invW;
      }
    }
    return out;
  }

  // Fast tileable Voronoi cellular field with padded 1-cell border (branchless 3x3 inner loop)
  function makePeriodicVoronoi(size, cellsX, cellsY, jitter, seed, needEdge) {
    var padX = cellsX + 2;
    var padY = cellsY + 2;
    var padN = padX * padY;
    var ptX = new Float32Array(padN);
    var ptY = new Float32Array(padN);
    var cellVal = new Float32Array(padN);
    var cellTiltX = new Float32Array(padN);
    var cellTiltY = new Float32Array(padN);
    var halfMargin = (1 - jitter) * 0.5;
    var cx, cy, px, py, idx;

    for (py = 0; py < padY; py++) {
      cy = py - 1;
      var wy = cy < 0 ? cellsY - 1 : (cy >= cellsY ? 0 : cy);
      var syShift = cy < 0 ? -cellsY : (cy >= cellsY ? cellsY : 0);
      for (px = 0; px < padX; px++) {
        cx = px - 1;
        var wx = cx < 0 ? cellsX - 1 : (cx >= cellsX ? 0 : cx);
        var sxShift = cx < 0 ? -cellsX : (cx >= cellsX ? cellsX : 0);
        idx = py * padX + px;
        ptX[idx] = wx + halfMargin + hash2(wx, wy, seed) * jitter + sxShift;
        ptY[idx] = wy + halfMargin + hash2(wx, wy, seed + 17) * jitter + syShift;
        cellVal[idx] = hash2(wx, wy, seed + 53);
        cellTiltX[idx] = (hash2(wx, wy, seed + 97) - 0.5) * 2;
        cellTiltY[idx] = (hash2(wx, wy, seed + 131) - 0.5) * 2;
      }
    }

    var total = size * size;
    var val = new Float32Array(total);
    var edge = needEdge ? new Float32Array(total) : null;
    var tiltX = new Float32Array(total);
    var tiltY = new Float32Array(total);
    var sx = cellsX / size;
    var sy = cellsY / size;
    var x, y, dx, dy, d2;

    var rows3 = new Int32Array(3);
    for (y = 0; y < size; y++) {
      var fy = y * sy;
      var gy = (fy | 0) + 1;
      var row = y * size;
      rows3[0] = (gy - 1) * padX;
      rows3[1] = gy * padX;
      rows3[2] = (gy + 1) * padX;
      for (x = 0; x < size; x++) {
        var fx = x * sx;
        var gx = (fx | 0) + 1;
        var best1 = 1e9;
        var best2 = 1e9;
        var bestId = rows3[1] + gx;
        for (var k = 0; k < 3; k++) {
          var base = rows3[k] + gx - 1;
          for (var m = 0; m < 3; m++) {
            var cid = base + m;
            dx = ptX[cid] - fx;
            dy = ptY[cid] - fy;
            d2 = dx * dx + dy * dy;
            if (d2 < best1) {
              best2 = best1;
              best1 = d2;
              bestId = cid;
            } else if (needEdge && d2 < best2) {
              best2 = d2;
            }
          }
        }
        var p = row + x;
        val[p] = cellVal[bestId];
        if (needEdge) edge[p] = Math.sqrt(best2) - Math.sqrt(best1);
        tiltX[p] = cellTiltX[bestId];
        tiltY[p] = cellTiltY[bestId];
      }
    }

    return { val: val, edge: edge, tiltX: tiltX, tiltY: tiltY };
  }

  // Toroidal canvas wrapper: draws across 3x3 offsets only where bounding box overlaps [0, size]
  function wrapDraw(ctx, size, minX, minY, maxX, maxY, fn) {
    var ox, oy;
    for (oy = -1; oy <= 1; oy++) {
      var ty = oy * size;
      if (maxY + ty < 0 || minY + ty > size) continue;
      for (ox = -1; ox <= 1; ox++) {
        var tx = ox * size;
        if (maxX + tx < 0 || minX + tx > size) continue;
        ctx.save();
        ctx.translate(tx, ty);
        fn(ctx);
        ctx.restore();
      }
    }
  }

  // Stamp a smooth radial bump or depression into a float buffer with toroidal wrapping
  function stampRadial(buf, size, cx, cy, radius, amount, profile) {
    var r = Math.ceil(radius);
    var r2 = radius * radius;
    var invR = 1 / radius;
    var dy, dx, dist2, t, v;
    var mask = size - 1;
    var pow2 = (size & mask) === 0;
    for (dy = -r; dy <= r; dy++) {
      var py = pow2 ? ((Math.round(cy) + dy) & mask) : wrapInt(Math.round(cy) + dy, size);
      var row = py * size;
      for (dx = -r; dx <= r; dx++) {
        dist2 = dx * dx + dy * dy;
        if (dist2 >= r2) continue;
        t = Math.sqrt(dist2) * invR;
        if (profile === 'dome') {
          v = Math.sqrt(Math.max(0, 1 - t * t));
        } else if (profile === 'cone') {
          v = 1 - t;
        } else {
          var s = 1 - t;
          v = s * s * (3 - 2 * s);
        }
        var px = pow2 ? ((Math.round(cx) + dx) & mask) : wrapInt(Math.round(cx) + dx, size);
        buf[row + px] += amount * v;
      }
    }
  }

  // Stamp a toroidally wrapped line segment into float buffer (and optionally roughness buffer)
  function stampSegment(heightBuf, roughBuf, size, x0, y0, x1, y1, halfW, hDelta, rTarget, rBlend) {
    var minX = Math.floor(Math.min(x0, x1) - halfW - 1);
    var maxX = Math.ceil(Math.max(x0, x1) + halfW + 1);
    var minY = Math.floor(Math.min(y0, y1) - halfW - 1);
    var maxY = Math.ceil(Math.max(y0, y1) + halfW + 1);
    var vx = x1 - x0;
    var vy = y1 - y0;
    var len2 = vx * vx + vy * vy || 1e-6;
    var invW = 1 / Math.max(0.5, halfW);
    var mask = size - 1;
    var pow2 = (size & mask) === 0;
    var y, x;
    for (y = minY; y <= maxY; y++) {
      var py = pow2 ? (y & mask) : wrapInt(y, size);
      var row = py * size;
      for (x = minX; x <= maxX; x++) {
        var proj = clamp01(((x - x0) * vx + (y - y0) * vy) / len2);
        var cx = x0 + vx * proj;
        var cy = y0 + vy * proj;
        var d = Math.hypot(x - cx, y - cy);
        if (d >= halfW) continue;
        var fall = 1 - d * invW;
        fall = fall * fall * (3 - 2 * fall);
        var px = pow2 ? (x & mask) : wrapInt(x, size);
        var idx = row + px;
        if (heightBuf) heightBuf[idx] += hDelta * fall;
        if (roughBuf && rBlend > 0) {
          roughBuf[idx] = lerp(roughBuf[idx], rTarget, clamp01(fall * rBlend));
        }
      }
    }
  }

  // Convert float heightfield to seamless OpenGL tangent-space normal map canvas
  // (CanvasTexture has flipY=true, so +u = +x => nx = -gx, +v = -y => ny = +gy)
  function heightToNormalCanvas(height, size, strength, extraNx, extraNy) {
    var canvas = makeCanvas(size);
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    var d = img.data;
    var mask = size - 1;
    var pow2 = (size & mask) === 0;
    var x, y;

    for (y = 0; y < size; y++) {
      var ym = pow2 ? ((y - 1) & mask) : wrapInt(y - 1, size);
      var yp = pow2 ? ((y + 1) & mask) : wrapInt(y + 1, size);
      var rowM = ym * size;
      var row0 = y * size;
      var rowP = yp * size;
      for (x = 0; x < size; x++) {
        var xm = pow2 ? ((x - 1) & mask) : wrapInt(x - 1, size);
        var xp = pow2 ? ((x + 1) & mask) : wrapInt(x + 1, size);
        var tl = height[rowM + xm], t = height[rowM + x], tr = height[rowM + xp];
        var l = height[row0 + xm], r = height[row0 + xp];
        var bl = height[rowP + xm], b = height[rowP + x], br = height[rowP + xp];
        var gx = (tr + 2 * r + br) - (tl + 2 * l + bl);
        var gy = (bl + 2 * b + br) - (tl + 2 * t + tr);
        var nx = -gx * strength;
        var ny = gy * strength;
        var p = row0 + x;
        if (extraNx) nx += extraNx[p];
        if (extraNy) ny += extraNy[p];
        var invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        var idx = p << 2;
        d[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
        d[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
        d[idx + 2] = clampByte((invLen * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // Convert float [0..1] scalar buffer to grayscale canvas (for roughnessMap / metalnessMap)
  function floatToGrayCanvas(buf, size) {
    var canvas = makeCanvas(size);
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    var d = img.data;
    var n = size * size;
    for (var i = 0; i < n; i++) {
      var v = clampByte(buf[i] * 255);
      var idx = i << 2;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function makeTexture(THREE, canvas, isColor) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = 8;
    tex.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  function buildMaterial(THREE, opts) {
    var matOpts = {
      color: 0xffffff,
      map: makeTexture(THREE, opts.albedo, true),
      normalMap: makeTexture(THREE, opts.normal, false),
      normalScale: new THREE.Vector2(opts.normalScale || 1, opts.normalScale || 1),
      roughnessMap: makeTexture(THREE, opts.roughness, false),
      roughness: 1.0,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.04
    };
    if (opts.metalnessCanvas) {
      matOpts.metalnessMap = makeTexture(THREE, opts.metalnessCanvas, false);
      matOpts.metalness = 1.0;
    }
    var mat = new THREE.MeshStandardMaterial(matOpts);
    mat.userData.tile = opts.tile;
    return mat;
  }

  // Draw a toroidally wrapped jagged hairline crack on albedo + stamp into height & roughness
  function addHairlineCrack(ctx, heightBuf, roughBuf, size, rng, startX, startY, steps, stepLen, initAngle, width, depth, colorStyle, allowBranch) {
    var x = startX;
    var y = startY;
    var ang = initAngle;
    var s;
    for (s = 0; s < steps; s++) {
      ang += (rng() - 0.5) * 0.72;
      var len = stepLen * (0.65 + rng() * 0.7);
      var nx = x + Math.cos(ang) * len;
      var ny = y + Math.sin(ang) * len;
      var wx0 = ((x % size) + size) % size;
      var wy0 = ((y % size) + size) % size;
      var wx1 = wx0 + (nx - x);
      var wy1 = wy0 + (ny - y);
      var taper = Math.sin(((s + 0.5) / steps) * Math.PI);
      var lw = Math.max(0.6, width * (0.45 + 0.55 * taper));
      var d = depth * (0.4 + 0.6 * taper);

      wrapDraw(ctx, size, Math.min(wx0, wx1) - lw - 2, Math.min(wy0, wy1) - lw - 2, Math.max(wx0, wx1) + lw + 2, Math.max(wy0, wy1) + lw + 2, function (g) {
        g.strokeStyle = 'rgba(195,200,190,0.14)';
        g.lineWidth = lw + 1.6;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(wx0 + 0.8, wy0 + 0.8);
        g.lineTo(wx1 + 0.8, wy1 + 0.8);
        g.stroke();

        g.strokeStyle = colorStyle;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(wx0, wy0);
        g.lineTo(wx1, wy1);
        g.stroke();
      });

      stampSegment(heightBuf, roughBuf, size, wx0, wy0, wx1, wy1, Math.max(1.1, lw * 0.9), -d, 0.96, 0.7);

      if (allowBranch && s > 3 && s < steps - 4 && rng() < 0.14) {
        var bAng = ang + (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.55);
        addHairlineCrack(ctx, heightBuf, roughBuf, size, rng, nx, ny, Math.max(5, (steps * 0.4) | 0), stepLen * 0.82, bAng, width * 0.7, depth * 0.68, colorStyle, false);
      }
      x = nx;
      y = ny;
    }
  }

  // =========================================================================
  // 1. CONCRETE (tile = 192, 1024x1024)
  // Formwork panel seams with tie holes, water streaks, stains, hairline cracks
  // =========================================================================
  function createConcrete(THREE) {
    var size = 1024;
    var tile = 192;
    var rng = makeRng(0x1a2b3c4d);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);

    var fbmMain = makePeriodicFbm(size, [[4, 4, 0.45], [8, 8, 0.25], [16, 16, 0.15], [32, 32, 0.1], [64, 64, 0.05]], 101);
    var fbmFine = makePeriodicFbm(size, [[64, 64, 0.4], [128, 128, 0.35], [256, 256, 0.25]], 107);
    var streakFbm = makePeriodicFbm(size, [[24, 2, 0.45], [48, 4, 0.35], [96, 8, 0.2]], 113);
    var grainFbm = makePeriodicFbm(size, [[8, 96, 0.6], [16, 192, 0.4]], 127);
    var stainFbm = makePeriodicFbm(size, [[3, 3, 0.5], [7, 7, 0.3], [14, 14, 0.2]], 131);

    // 4 panels wide (48" each) x 2 lifts high (96" each)
    var panelCols = 4;
    var panelRows = 2;
    var pw = size / panelCols; // 256
    var ph = size / panelRows; // 512
    var panelShade = [];
    for (var py = 0; py < panelRows; py++) {
      for (var px = 0; px < panelCols; px++) {
        panelShade.push((rng() - 0.5) * 14);
      }
    }

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var pr = (y / ph) | 0;
      var ly = y - pr * ph;
      var distH = Math.min(ly, ph - ly);
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var pc = (x / pw) | 0;
        var lx = x - pc * pw;
        var distV = Math.min(lx, pw - lx);

        var pTone = panelShade[pr * panelCols + pc];
        var m = fbmMain[idx];
        var f = fbmFine[idx];
        var g = grainFbm[idx];
        var st = stainFbm[idx];
        var ws = streakFbm[idx];

        // Subtle moisture & grime stains
        var stainMask = smoothstep(0.57, 0.80, st);
        // Vertical water streaks strongest below horizontal lift seams
        var liftFall = Math.exp(-ly / 160);
        var streakMask = smoothstep(0.54, 0.84, ws) * (0.25 + 0.75 * liftFall);

        // Formwork panel seam groove + tiny mortar flash lip
        var seamV = smoothstep(3.4, 0.0, distV);
        var seamH = smoothstep(4.2, 0.0, distH);
        var seam = Math.max(seamV, seamH);
        var flashV = smoothstep(6.0, 3.8, distV) * smoothstep(2.0, 3.8, distV);
        var flashH = smoothstep(7.2, 4.6, distH) * smoothstep(2.4, 4.6, distH);
        var flash = Math.max(flashV, flashH);

        // Base cool weathered military concrete around #83897e
        var lum = 132 + pTone + (m - 0.5) * 32 + (f - 0.5) * 18 + (g - 0.5) * 7;
        lum -= stainMask * 26;
        lum -= streakMask * 24;
        lum -= seam * 46;
        lum += flash * 5;

        var cr = lum * 0.99 - stainMask * 4 - streakMask * 2;
        var cg = lum * 1.02 - stainMask * 1 - streakMask * 3;
        var cb = lum * 0.95 - stainMask * 6 - streakMask * 4;

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = 0.5 + (m - 0.5) * 0.12 + (f - 0.5) * 0.042 + (g - 0.5) * 0.02 - seam * 0.36 + flash * 0.05;
        var rVal = 0.84 + (f - 0.5) * 0.12 + seam * 0.11 - streakMask * 0.20 - stainMask * 0.12;
        rough[idx] = clamp01(rVal);
      }
    }
    actx.putImageData(img, 0, 0);

    // Scattered tiny concrete bug holes (entrapped air voids)
    for (var b = 0; b < 240; b++) {
      var bx = rng() * size;
      var by = rng() * size;
      var br = 1.1 + rng() * 2.1;
      stampRadial(height, size, bx, by, br + 0.6, -0.18, 'cone');
      wrapDraw(actx, size, bx - br - 1, by - br - 1, bx + br + 1, by + br + 1, function (g) {
        g.fillStyle = 'rgba(42,46,40,0.65)';
        g.beginPath();
        g.arc(bx, by, br, 0, Math.PI * 2);
        g.fill();
      });
    }

    // Formwork snap-tie holes (2 cols x 2 rows per 48"x96" panel = 32 holes) + water/rust drips
    for (var tr = 0; tr < panelRows; tr++) {
      for (var tc = 0; tc < panelCols; tc++) {
        for (var hy = 0; hy < 2; hy++) {
          for (var hx = 0; hx < 2; hx++) {
            var tx = tc * pw + (hx === 0 ? pw * 0.25 : pw * 0.75) + (rng() - 0.5) * 2;
            var ty = tr * ph + (hy === 0 ? ph * 0.25 : ph * 0.75) + (rng() - 0.5) * 2;
            var rad = 6.2 + rng() * 1.1;

            // Conical recessed tie-hole in heightfield + rough core
            stampRadial(height, size, tx, ty, rad + 1.5, -0.58, 'cone');
            stampRadial(rough, size, tx, ty, rad, 0.14, 'smooth');

            // Drip trail running downward from tie hole
            if (rng() < 0.72) {
              var dripLen = 45 + rng() * 135;
              var dripW = 3.2 + rng() * 4.5;
              var rusty = rng() < 0.45;
              wrapDraw(actx, size, tx - dripW * 2, ty, tx + dripW * 2, ty + dripLen, function (g) {
                var grad = g.createLinearGradient(tx, ty + rad * 0.6, tx, ty + dripLen);
                if (rusty) {
                  grad.addColorStop(0, 'rgba(92,58,34,0.46)');
                  grad.addColorStop(0.35, 'rgba(72,62,48,0.26)');
                  grad.addColorStop(1, 'rgba(65,68,58,0)');
                } else {
                  grad.addColorStop(0, 'rgba(54,60,50,0.42)');
                  grad.addColorStop(0.5, 'rgba(58,64,54,0.18)');
                  grad.addColorStop(1, 'rgba(58,64,54,0)');
                }
                g.fillStyle = grad;
                g.beginPath();
                g.moveTo(tx - dripW * 0.7, ty + rad * 0.5);
                g.quadraticCurveTo(tx - dripW * 1.2, ty + dripLen * 0.5, tx - dripW * 0.2, ty + dripLen);
                g.lineTo(tx + dripW * 0.3, ty + dripLen);
                g.quadraticCurveTo(tx + dripW * 1.1, ty + dripLen * 0.5, tx + dripW * 0.7, ty + rad * 0.5);
                g.closePath();
                g.fill();
              });
              // Slightly smoother dampness along upper drip
              stampSegment(null, rough, size, tx, ty + rad, tx, ty + dripLen * 0.65, dripW * 0.9, 0, 0.62, 0.55);
            }

            // Tie hole rim & dark cone center
            wrapDraw(actx, size, tx - rad - 3, ty - rad - 3, tx + rad + 3, ty + rad + 3, function (g) {
              g.strokeStyle = 'rgba(170,175,164,0.28)';
              g.lineWidth = 1.6;
              g.beginPath();
              g.arc(tx, ty, rad + 1.0, 0, Math.PI * 2);
              g.stroke();

              var cg = g.createRadialGradient(tx - 1, ty - 1, 1, tx, ty, rad);
              cg.addColorStop(0, 'rgba(28,31,26,0.95)');
              cg.addColorStop(0.65, 'rgba(56,60,52,0.88)');
              cg.addColorStop(1, 'rgba(115,120,108,0.15)');
              g.fillStyle = cg;
              g.beginPath();
              g.arc(tx, ty, rad, 0, Math.PI * 2);
              g.fill();
            });
          }
        }
      }
    }

    // Extra rain runoff streaks from horizontal lift joints
    for (var s = 0; s < 28; s++) {
      var sx = rng() * size;
      var sy = (s % 2) * ph;
      var slen = 70 + rng() * 210;
      var sw = 4 + rng() * 14;
      wrapDraw(actx, size, sx - sw, sy, sx + sw, sy + slen, function (g) {
        var gr = g.createLinearGradient(sx, sy, sx, sy + slen);
        gr.addColorStop(0, 'rgba(44,50,42,0.34)');
        gr.addColorStop(0.45, 'rgba(52,58,48,0.14)');
        gr.addColorStop(1, 'rgba(52,58,48,0)');
        g.fillStyle = gr;
        g.fillRect(sx - sw * 0.5, sy, sw, slen);
      });
    }

    // Hairline cracks (seeded, branching, wrapped)
    for (var c = 0; c < 8; c++) {
      addHairlineCrack(
        actx, height, rough, size, rng,
        rng() * size, rng() * size,
        16 + ((rng() * 18) | 0), 9 + rng() * 7,
        rng() * Math.PI * 2,
        1.4 + rng() * 0.9, 0.34,
        'rgba(40,44,38,0.72)', true
      );
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.3),
      roughness: floatToGrayCanvas(rough, size),
      normalScale: 1.0,
      metalness: 0.04
    });
  }

  // =========================================================================
  // 2. FLOOR (tile = 192, 1024x1024)
  // Cast slabs with expansion joints, oil stains, tyre marks, worn yellow
  // =========================================================================
  function createFloor(THREE) {
    var size = 1024;
    var tile = 192;
    var rng = makeRng(0x2b3c4d5e);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);

    var fbmBase = makePeriodicFbm(size, [[4, 4, 0.4], [8, 8, 0.25], [16, 16, 0.18], [32, 32, 0.11], [64, 64, 0.06]], 211);
    var fbmGrit = makePeriodicFbm(size, [[64, 64, 0.4], [128, 128, 0.35], [256, 256, 0.25]], 223);
    var fbmWear = makePeriodicFbm(size, [[8, 8, 0.35], [24, 24, 0.35], [64, 64, 0.3]], 229);
    var broomFbm = makePeriodicFbm(size, [[96, 12, 0.6], [192, 24, 0.4]], 233);

    // 2x2 cast slabs (96"x96" each)
    var slabSize = size / 2; // 512
    var slabTone = [(rng() - 0.5) * 10, (rng() - 0.5) * 10, (rng() - 0.5) * 10, (rng() - 0.5) * 10];

    // Precompute multi-lobed oil & hydraulic puddle mask into a float buffer (zero GPU readback)
    var oilMask = new Float32Array(n);
    var oilSpots = [
      [190, 210, 48],
      [760, 190, 62],
      [340, 740, 56],
      [810, 680, 44],
      [512, 490, 38],
      [120, 880, 36]
    ];
    for (var oi = 0; oi < oilSpots.length; oi++) {
      var ox0 = oilSpots[oi][0] + (rng() - 0.5) * 40;
      var oy0 = oilSpots[oi][1] + (rng() - 0.5) * 40;
      var baseR = oilSpots[oi][2];
      var lobes = 5 + ((rng() * 4) | 0);
      for (var lb = 0; lb < lobes; lb++) {
        var lAng = rng() * Math.PI * 2;
        var lDist = lb === 0 ? 0 : baseR * (0.25 + rng() * 0.6);
        var lx0 = ox0 + Math.cos(lAng) * lDist;
        var ly0 = oy0 + Math.sin(lAng) * lDist;
        var lr = baseR * (lb === 0 ? 0.92 : 0.35 + rng() * 0.5);
        stampRadial(oilMask, size, lx0, ly0, lr, lb === 0 ? 0.92 : 0.58, 'smooth');
      }
    }

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    // Yellow safety stripe position (parallel to horizontal joint, 4" wide = ~22px)
    var stripeY = 64;
    var stripeHalfW = 11;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var sr = (y / slabSize) | 0;
      var ly = y - sr * slabSize;
      var distH = Math.min(ly, slabSize - ly);
      var distStripe = Math.abs(y - stripeY);
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var sc = (x / slabSize) | 0;
        var lx = x - sc * slabSize;
        var distV = Math.min(lx, slabSize - lx);

        var m = fbmBase[idx];
        var g = fbmGrit[idx];
        var w = fbmWear[idx];
        var br = broomFbm[idx];
        var st = slabTone[sr * 2 + sc];

        // Chipped/irregular edge along expansion joints
        var edgeJitter = (w - 0.5) * 4.5;
        var jV = distV + edgeJitter * 0.45;
        var jH = distH + edgeJitter * 0.45;
        var jointCore = Math.max(smoothstep(4.2, 2.2, jV), smoothstep(4.2, 2.2, jH));
        var jointBevel = Math.max(smoothstep(8.5, 3.6, jV), smoothstep(8.5, 3.6, jH)) * (1 - jointCore);
        var jointGrime = Math.max(smoothstep(26, 4, distV), smoothstep(26, 4, distH));

        // Base dark concrete floor (#4e554b)
        var lum = 82 + st + (m - 0.5) * 24 + (g - 0.5) * 18 + (br - 0.5) * 7;
        lum -= jointGrime * 12;
        lum += jointBevel * 8; // exposed lighter chipped concrete lip

        var cr = lum * 0.96;
        var cg = lum * 1.03;
        var cb = lum * 0.93;

        // Tar-filled expansion joint core
        if (jointCore > 0) {
          cr = lerp(cr, 28, jointCore);
          cg = lerp(cg, 31, jointCore);
          cb = lerp(cb, 27, jointCore);
        }

        // Worn hazard yellow safety line (chipped & faded through traffic wear)
        var hVal = 0.5 + (m - 0.5) * 0.12 + (g - 0.5) * 0.045 + (br - 0.5) * 0.02 - jointCore * 0.48 - jointBevel * 0.14;
        var rVal = 0.84 + (g - 0.5) * 0.12 - jointCore * 0.28 + jointBevel * 0.08;

        if (distStripe < stripeHalfW + 3) {
          var inStripe = smoothstep(stripeHalfW + 1.5, stripeHalfW - 1.2, distStripe);
          // Skip cleanly across the vertical expansion joint
          var notJoint = 1 - smoothstep(10, 3, distV);
          // Heavy patchy traffic wear
          var paintKeep = smoothstep(0.36, 0.62, w * 0.72 + m * 0.28) * inStripe * notJoint;
          // Secondary intermittent fade along X
          var xFade = 0.55 + 0.45 * Math.sin((x / size) * Math.PI * 4 + 0.7);
          paintKeep *= smoothstep(0.28, 0.65, xFade + (g - 0.5) * 0.35);
          if (paintKeep > 0.02) {
            var yShade = 0.86 + (m - 0.5) * 0.24;
            cr = lerp(cr, 206 * yShade, paintKeep);
            cg = lerp(cg, 162 * yShade, paintKeep);
            cb = lerp(cb, 38 * yShade, paintKeep);
            hVal += paintKeep * 0.035;
            rVal = lerp(rVal, 0.56 + (g - 0.5) * 0.1, paintKeep);
          }
        }

        // Oil & hydraulic stain puddles (dark oily sheen, glossy low roughness)
        var om = clamp01(oilMask[idx]) * (0.65 + 0.55 * w);
        if (om > 0.08) {
          var ok = smoothstep(0.08, 0.68, om);
          var oCore = smoothstep(0.30, 0.82, om);
          var sheen = Math.sin(m * 18) * 5 * oCore;
          cr = lerp(cr, 24 + sheen, ok * 0.88);
          cg = lerp(cg, 25 - sheen * 0.4, ok * 0.88);
          cb = lerp(cb, 23 + sheen * 0.8, ok * 0.88);
          rVal = lerp(rVal, 0.20, oCore * 0.92);
          hVal = lerp(hVal, 0.5, oCore * 0.55);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = hVal;
        rough[idx] = clamp01(rVal);
      }
    }
    actx.putImageData(img, 0, 0);

    // Subtle hairline slab cracks near corners
    for (var c = 0; c < 5; c++) {
      addHairlineCrack(
        actx, height, rough, size, rng,
        (c % 2) * slabSize + (rng() - 0.5) * 40, ((c >> 1) % 2) * slabSize + (rng() - 0.5) * 40,
        12 + ((rng() * 12) | 0), 8 + rng() * 6,
        rng() * Math.PI * 2, 1.3, 0.28, 'rgba(26,29,25,0.68)', true
      );
    }

    // Military truck tyre tracks (2 crossing periodic dual-wheel paths)
    function drawTyreTrack(baseOffset, freq, amp, phase, vertical, opacity) {
      var steps = 256;
      var wheelOffsets = [-11, 11]; // dual tyre spacing
      var treadStep = 8;
      var s, k;
      for (k = 0; k < wheelOffsets.length; k++) {
        var wo = wheelOffsets[k];
        for (s = 0; s < steps; s++) {
          var t0 = s / steps;
          var t1 = (s + 1) / steps;
          var p0 = t0 * size;
          var p1 = t1 * size;
          var q0 = baseOffset + wo + Math.sin(t0 * Math.PI * 2 * freq + phase) * amp;
          var q1 = baseOffset + wo + Math.sin(t1 * Math.PI * 2 * freq + phase) * amp;
          var x0 = vertical ? q0 : p0;
          var y0 = vertical ? p0 : q0;
          var x1 = vertical ? q1 : p1;
          var y1 = vertical ? p1 : q1;
          var ang = Math.atan2(y1 - y0, x1 - x0);
          var wx = ((x0 % size) + size) % size;
          var wy = ((y0 % size) + size) % size;
          var fade = 0.45 + 0.55 * fbmWear[(((wy | 0) & 1023) * size) + ((wx | 0) & 1023)];
          var a = opacity * fade;

          wrapDraw(actx, size, wx - 16, wy - 16, wx + 16, wy + 16, function (g) {
            g.save();
            g.translate(wx, wy);
            g.rotate(ang);
            // Soft rubber smudge band
            g.fillStyle = 'rgba(26,29,25,' + (a * 0.45).toFixed(3) + ')';
            g.fillRect(-3, -6.5, 7, 13);
            // Angled heavy truck lug treads
            if (s % 2 === 0) {
              g.fillStyle = 'rgba(20,22,19,' + (a * 0.78).toFixed(3) + ')';
              g.beginPath();
              g.moveTo(-2, -6);
              g.lineTo(2, -1);
              g.lineTo(0, -1);
              g.lineTo(-4, -6);
              g.closePath();
              g.fill();
              g.beginPath();
              g.moveTo(-2, 6);
              g.lineTo(2, 1);
              g.lineTo(0, 1);
              g.lineTo(-4, 6);
              g.closePath();
              g.fill();
            }
            g.restore();
          });

          if (s % treadStep === 0) {
            stampSegment(null, rough, size, wx, wy, wx + Math.cos(ang) * 14, wy + Math.sin(ang) * 14, 7, 0, 0.62, 0.25);
          }
        }
      }
    }

    drawTyreTrack(275, 1, 34, 0.4, false, 0.34);
    drawTyreTrack(740, 1, 28, 2.2, false, 0.28);
    drawTyreTrack(310, 1, 42, 1.1, true, 0.24);

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.2),
      roughness: floatToGrayCanvas(rough, size),
      normalScale: 1.0,
      metalness: 0.05
    });
  }

  // =========================================================================
  // 3. DARK CONCRETE (tile = 192, 1024x1024)
  // Heavy weathered bunker/roof/pillar concrete with seams, ponding & spalling
  // =========================================================================
  function createDarkConcrete(THREE) {
    var size = 1024;
    var tile = 192;
    var rng = makeRng(0x3c4d5e6f);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);

    var fbmBig = makePeriodicFbm(size, [[3, 3, 0.45], [6, 6, 0.25], [12, 12, 0.16], [24, 24, 0.09], [48, 48, 0.05]], 307);
    var fbmCoarse = makePeriodicFbm(size, [[48, 48, 0.4], [96, 96, 0.35], [192, 192, 0.25]], 313);
    var fbmPond = makePeriodicFbm(size, [[2, 2, 0.5], [5, 5, 0.3], [11, 11, 0.2]], 317);
    var streak = makePeriodicFbm(size, [[18, 3, 0.6], [36, 6, 0.4]], 331);

    // 3x2 heavy brutalist precast panels (64" x 96")
    var cols = 3;
    var rows = 2;
    var pw = size / cols;
    var ph = size / rows;
    var blockShade = [];
    for (var i = 0; i < cols * rows; i++) blockShade.push((rng() - 0.5) * 12);

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var pr = Math.min(rows - 1, (y / ph) | 0);
      var ly = y - pr * ph;
      var distH = Math.min(ly, ph - ly);
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var pc = Math.min(cols - 1, (x / pw) | 0);
        var lx = x - pc * pw;
        var distV = Math.min(lx, pw - lx);

        var b = fbmBig[idx];
        var c = fbmCoarse[idx];
        var pnd = fbmPond[idx];
        var str = streak[idx];

        var seam = Math.max(smoothstep(4.8, 0.0, distV), smoothstep(4.8, 0.0, distH));
        var edgeWear = Math.max(smoothstep(10, 4.5, distV), smoothstep(10, 4.5, distH)) * (1 - seam);
        var damp = smoothstep(0.56, 0.80, pnd);
        var moss = smoothstep(0.65, 0.85, pnd * 0.7 + (1 - b) * 0.3) * Math.max(smoothstep(44, 4, distV), smoothstep(44, 4, distH));
        var efflor = smoothstep(0.68, 0.88, str) * Math.exp(-ly / 95);

        // Dark bunker olive-charcoal concrete around #555d4e
        var lum = 88 + blockShade[pr * cols + pc] + (b - 0.5) * 26 + (c - 0.5) * 20;
        lum -= damp * 22;
        lum -= seam * 38;
        lum += edgeWear * 7;
        lum += efflor * 18;

        var cr = lum * 0.94 - moss * 14 + efflor * 4;
        var cg = lum * 1.03 + moss * 4 + efflor * 3;
        var cb = lum * 0.87 - moss * 12 + efflor * 2;

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = 0.5 + (b - 0.5) * 0.13 + (c - 0.5) * 0.05 - seam * 0.44;
        rough[idx] = clamp01(0.84 + (c - 0.5) * 0.12 + seam * 0.1 - damp * 0.28 + moss * 0.12);
      }
    }
    actx.putImageData(img, 0, 0);

    // Pitted spalling craters & aggregate pocks
    for (var sp = 0; sp < 140; sp++) {
      var sx = rng() * size;
      var sy = rng() * size;
      var sr = 1.6 + rng() * 3.8;
      stampRadial(height, size, sx, sy, sr + 1, -0.26, 'cone');
      wrapDraw(actx, size, sx - sr - 1, sy - sr - 1, sx + sr + 1, sy + sr + 1, function (g) {
        g.fillStyle = 'rgba(34,38,31,0.58)';
        g.beginPath();
        g.arc(sx, sy, sr, 0, Math.PI * 2);
        g.fill();
      });
    }

    // Structural stress cracks
    for (var crk = 0; crk < 6; crk++) {
      addHairlineCrack(
        actx, height, rough, size, rng,
        rng() * size, rng() * size,
        14 + ((rng() * 14) | 0), 8 + rng() * 6,
        rng() * Math.PI * 2, 1.3 + rng() * 0.8, 0.30, 'rgba(26,30,24,0.72)', true
      );
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.3),
      roughness: floatToGrayCanvas(rough, size),
      normalScale: 1.0,
      metalness: 0.05
    });
  }

  // =========================================================================
  // 4. DUCT STEEL (tile = 192, 1024x1024)
  // Galvanised spangle, riveted flanges every 96 units, rust at seams
  // =========================================================================
  function createDuctSteel(THREE) {
    var size = 1024;
    var tile = 192; // 2 flange sections of 96 units each!
    var rng = makeRng(0x4d5e6f70);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);
    var metal = new Float32Array(n);
    var extraNx = new Float32Array(n);
    var extraNy = new Float32Array(n);

    // Multi-scale Voronoi galvanised zinc spangle
    var vorBig = makePeriodicVoronoi(size, 44, 44, 0.86, 401, true);
    var vorSmall = makePeriodicVoronoi(size, 88, 88, 0.85, 419, false);
    var fbmRust = makePeriodicFbm(size, [[8, 8, 0.35], [24, 24, 0.3], [64, 64, 0.22], [128, 128, 0.13]], 431);
    var fbmDrip = makePeriodicFbm(size, [[32, 4, 0.55], [64, 8, 0.45]], 439);
    var fbmBrush = makePeriodicFbm(size, [[16, 128, 0.6], [32, 256, 0.4]], 443);

    var bay = size / 2; // 512px = 96 world units!
    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var ly = y % bay;
      var distY = Math.min(ly, bay - ly);
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var lx = x % bay;
        var distX = Math.min(lx, bay - lx);

        // Galvanised crystal spangle (primary + fine sub-crystals)
        var sp1 = vorBig.val[idx];
        var sp2 = vorSmall.val[idx];
        var spangle = sp1 * 0.72 + sp2 * 0.28;
        var spEdge = smoothstep(0.0, 0.08, vorBig.edge[idx]);
        var rn = fbmRust[idx];
        var dr = fbmDrip[idx];
        var br = fbmBrush[idx];

        // Subtle stamped X cross-break fold across each 96"x96" duct bay
        var uBay = lx / bay - 0.5;
        var vBay = ly / bay - 0.5;
        var crossBreak = 0.055 * (1 - Math.abs(Math.abs(uBay) - Math.abs(vBay)) * 2);

        // Primary vertical standing flange every 96 units (distX) + cross-lock seam every 96 units (distY)
        var flangeX = smoothstep(14.5, 11.5, distX);
        var flangeXGroove = smoothstep(2.4, 0.4, distX);
        var flangeXStep = smoothstep(16.5, 13.5, distX) * (1 - flangeX);

        var flangeY = smoothstep(11.0, 8.2, distY);
        var flangeYGroove = smoothstep(2.0, 0.4, distY);

        var onFlange = Math.max(flangeX, flangeY);
        var seamCrevice = Math.max(flangeXGroove, flangeYGroove);

        // Rust concentrated along the 96-unit seams & flanges + dripping downward
        var nearX = Math.exp(-distX / 24);
        var nearY = Math.exp(-distY / 20);
        var belowY = Math.exp(-ly / 55) * smoothstep(0.46, 0.78, dr);
        var seamProx = Math.max(nearX, nearY * 0.95, belowY * 0.72);
        var rustField = seamProx * (0.45 + 0.95 * rn) + smoothstep(0.79, 0.92, rn) * 0.35;
        var rustMask = smoothstep(0.48, 0.74, rustField);
        var deepRust = smoothstep(0.68, 0.90, rustField);

        // Bright cool galvanized steel base so it reads clearly even in dark scenes without envMap
        var zincLum = 138 + (spangle - 0.5) * 44 + (br - 0.5) * 10 - (1 - spEdge) * 6;
        zincLum += onFlange * 8 - flangeXStep * 16 - seamCrevice * 68;
        // Slight grime near flange edges
        var grime = Math.max(Math.exp(-distX / 34), Math.exp(-distY / 28)) * 0.35 * (0.4 + 0.6 * rn);
        zincLum -= grime * 30;

        var cr = zincLum * 0.97;
        var cg = zincLum * 1.01;
        var cb = zincLum * 1.00;

        // Layer warm iron-oxide rust at seams
        if (rustMask > 0.01) {
          var rr = lerp(156, 86, deepRust) + (rn - 0.5) * 28;
          var rg = lerp(84, 38, deepRust) + (rn - 0.5) * 16;
          var rb = lerp(40, 20, deepRust) + (rn - 0.5) * 10;
          cr = lerp(cr, rr, rustMask);
          cg = lerp(cg, rg, rustMask);
          cb = lerp(cb, rb, rustMask);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        // Height: flat galvanized sheet + X cross-break + raised flange lip + sharp center seam + crusty rust
        height[idx] = 0.45 + crossBreak + flangeX * 0.34 + flangeY * 0.26 - seamCrevice * 0.52 + rustMask * (rn - 0.35) * 0.14;

        // Micro-crystal facet normal tilt on unrusted zinc (makes spangle shimmer under lights!)
        var crystalMask = (1 - rustMask) * (1 - seamCrevice);
        extraNx[idx] = (vorBig.tiltX[idx] * 0.11 + vorSmall.tiltX[idx] * 0.05) * crystalMask;
        extraNy[idx] = (vorBig.tiltY[idx] * 0.11 + vorSmall.tiltY[idx] * 0.05) * crystalMask;

        // PBR Roughness & Metalness
        var zincRough = 0.30 + (1 - spangle) * 0.17 + grime * 0.26;
        rough[idx] = clamp01(lerp(zincRough, 0.87 + (rn - 0.5) * 0.12, rustMask) + seamCrevice * 0.25);
        metal[idx] = clamp01(lerp(0.62 - grime * 0.22, 0.10, rustMask) * (1 - seamCrevice * 0.7));
      }
    }
    actx.putImageData(img, 0, 0);

    // Domed rivets every 6" (32px) along both sides of every 96-unit flange!
    var rivetSpacing = 32;
    function addRivet(rx, ry, rRad) {
      stampRadial(height, size, rx, ry, rRad, 0.42, 'dome');
      stampRadial(rough, size, rx, ry, rRad * 0.8, -0.10, 'smooth');
      var hasRustHalo = rng() < 0.55;
      wrapDraw(actx, size, rx - rRad * 2.5, ry - rRad * 2.5, rx + rRad * 2.5, ry + rRad * 3.5, function (g) {
        if (hasRustHalo) {
          var rg = g.createRadialGradient(rx, ry + 1.5, rRad * 0.5, rx, ry + 2.5, rRad * 2.2);
          rg.addColorStop(0, 'rgba(116,54,24,0.52)');
          rg.addColorStop(1, 'rgba(116,54,24,0)');
          g.fillStyle = rg;
          g.beginPath();
          g.arc(rx, ry + 2, rRad * 2.2, 0, Math.PI * 2);
          g.fill();
        }
        // Dark rivet seating ring
        g.fillStyle = 'rgba(34,37,35,0.72)';
        g.beginPath();
        g.arc(rx, ry, rRad + 0.9, 0, Math.PI * 2);
        g.fill();
        // Metallic dome head
        var dg = g.createRadialGradient(rx - rRad * 0.3, ry - rRad * 0.35, 0.6, rx, ry, rRad);
        dg.addColorStop(0, '#cfd8d5');
        dg.addColorStop(0.65, '#9aa4a1');
        dg.addColorStop(1, '#5d6562');
        g.fillStyle = dg;
        g.beginPath();
        g.arc(rx, ry, rRad, 0, Math.PI * 2);
        g.fill();
      });
    }

    // Vertical flanges at x = 0 and x = 512 (every 96 world units)
    for (var fx = 0; fx < size; fx += bay) {
      for (var ry = 16; ry < size; ry += rivetSpacing) {
        if ((ry % bay) < 18 || (bay - (ry % bay)) < 18) continue;
        addRivet(fx + 8.5, ry, 4.0);
        addRivet(fx - 8.5, ry, 4.0);
      }
    }
    // Horizontal cross-flanges at y = 0 and y = 512 (every 96 world units)
    for (var fy = 0; fy < size; fy += bay) {
      for (var rx = 16; rx < size; rx += rivetSpacing) {
        if ((rx % bay) < 18 || (bay - (rx % bay)) < 18) continue;
        addRivet(rx, fy + 6.5, 3.6);
        addRivet(rx, fy - 6.5, 3.6);
      }
    }
    // Corner flange gusset rivets
    for (var cyi = 0; cyi < size; cyi += bay) {
      for (var cxi = 0; cxi < size; cxi += bay) {
        addRivet(cxi + 8, cyi + 8, 4.2);
        addRivet(cxi - 8, cyi + 8, 4.2);
        addRivet(cxi + 8, cyi - 8, 4.2);
        addRivet(cxi - 8, cyi - 8, 4.2);
      }
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.9, extraNx, extraNy),
      roughness: floatToGrayCanvas(rough, size),
      metalnessCanvas: floatToGrayCanvas(metal, size),
      normalScale: 1.0
    });
  }

  // =========================================================================
  // 5. SHEET STEEL (tile = 96, 512x512)
  // Heavy-gauge brushed/galvanised steel panels with lap seams, ribs & bolts
  // =========================================================================
  function createSheetSteel(THREE) {
    var size = 512;
    var tile = 96;
    var rng = makeRng(0x5e6f7081);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);
    var metal = new Float32Array(n);
    var extraNx = new Float32Array(n);
    var extraNy = new Float32Array(n);

    var vorSp = makePeriodicVoronoi(size, 28, 28, 0.85, 503, false);
    var fbmBrush = makePeriodicFbm(size, [[12, 96, 0.55], [24, 192, 0.45]], 509);
    var fbmGrime = makePeriodicFbm(size, [[4, 4, 0.4], [12, 12, 0.35], [32, 32, 0.25]], 521);
    var fbmStreak = makePeriodicFbm(size, [[20, 2, 0.6], [40, 4, 0.4]], 523);

    var panelW = size / 2; // 256px = 48" panel width
    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var distTop = Math.min(y, size - y);
      var distMid = Math.abs(y - size * 0.5);
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var lx = x % panelW;
        var distLap = Math.min(lx, panelW - lx);

        var sp = vorSp.val[idx];
        var br = fbmBrush[idx];
        var gr = fbmGrime[idx];
        var st = fbmStreak[idx];

        // Overlapping vertical lap seam every 48" + subtle embossed horizontal stiffener bead
        var lapEdge = smoothstep(3.2, 0.0, distLap);
        var lapOver = smoothstep(14.0, 2.5, lx) * (1 - smoothstep(2.5, 0.0, lx)) * 0.16;
        var topWeld = smoothstep(5.5, 1.0, distTop);
        var rib = Math.exp(-Math.pow((distMid - 12) / 4.0, 2)) * 0.14 + Math.exp(-Math.pow((distMid + 12) / 4.0, 2)) * 0.14;
        // Shallow vertical pressed bead in center of each panel
        var centerDist = Math.abs(lx - panelW * 0.5);
        var vBead = Math.exp(-Math.pow(centerDist / 7.5, 2)) * 0.12;

        // Rust at panel overlaps & bottom condensation edge
        var seamProx = Math.max(Math.exp(-distLap / 14), Math.exp(-distTop / 16));
        var rustMask = smoothstep(0.56, 0.80, seamProx * (0.45 + 0.9 * gr));
        var streakDark = smoothstep(0.52, 0.84, st) * 0.28;

        // Cool weathered rolled steel around #838c88
        var lum = 132 + (sp - 0.5) * 18 + (br - 0.5) * 18 + (gr - 0.5) * 16;
        lum -= streakDark * 26 + lapEdge * 44 + topWeld * 32;
        lum += (rib + vBead + lapOver * 0.5) * 18;

        var cr = lum * 0.96;
        var cg = lum * 1.01;
        var cb = lum * 0.99;

        if (rustMask > 0.01) {
          cr = lerp(cr, 132 + (gr - 0.5) * 28, rustMask);
          cg = lerp(cg, 64 + (gr - 0.5) * 18, rustMask);
          cb = lerp(cb, 30 + (gr - 0.5) * 12, rustMask);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = 0.45 + lapOver + rib + vBead - lapEdge * 0.30 - topWeld * 0.24 + (br - 0.5) * 0.04 + rustMask * (gr - 0.3) * 0.1;
        extraNx[idx] = vorSp.tiltX[idx] * 0.045 * (1 - rustMask);
        extraNy[idx] = vorSp.tiltY[idx] * 0.045 * (1 - rustMask);

        rough[idx] = clamp01(lerp(0.37 + (gr - 0.5) * 0.14 + streakDark * 0.22, 0.88, rustMask));
        metal[idx] = clamp01(lerp(0.58 - streakDark * 0.18, 0.12, rustMask));
      }
    }
    actx.putImageData(img, 0, 0);

    // Subtle fine bare-metal scratches
    for (var sc = 0; sc < 26; sc++) {
      var sx0 = rng() * size;
      var sy0 = rng() * size;
      var sang = (rng() - 0.5) * 1.2 + (rng() < 0.5 ? 0 : Math.PI * 0.5);
      var slen = 18 + rng() * 55;
      var sx1 = sx0 + Math.cos(sang) * slen;
      var sy1 = sy0 + Math.sin(sang) * slen;
      wrapDraw(actx, size, Math.min(sx0, sx1) - 2, Math.min(sy0, sy1) - 2, Math.max(sx0, sx1) + 2, Math.max(sy0, sy1) + 2, function (g) {
        g.strokeStyle = 'rgba(186,196,192,0.32)';
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(sx0, sy0);
        g.lineTo(sx1, sy1);
        g.stroke();
      });
      stampSegment(height, rough, size, sx0, sy0, sx1, sy1, 0.9, -0.05, 0.26, 0.45);
    }

    // Industrial rivets/bolts along lap seams every 6" (32px)
    for (var bx = 0; bx < size; bx += panelW) {
      for (var by = 16; by < size; by += 32) {
        var rbx = bx + 9;
        stampRadial(height, size, rbx, by, 3.6, 0.36, 'dome');
        wrapDraw(actx, size, rbx - 6, by - 6, rbx + 6, by + 10, function (g) {
          g.fillStyle = 'rgba(38,42,39,0.75)';
          g.beginPath();
          g.arc(rbx, by, 4.1, 0, Math.PI * 2);
          g.fill();
          var bg = g.createRadialGradient(rbx - 1, by - 1, 0.5, rbx, by, 3.3);
          bg.addColorStop(0, '#c7d0cd');
          bg.addColorStop(1, '#5d6562');
          g.fillStyle = bg;
          g.beginPath();
          g.arc(rbx, by, 3.3, 0, Math.PI * 2);
          g.fill();
        });
      }
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.7, extraNx, extraNy),
      roughness: floatToGrayCanvas(rough, size),
      metalnessCanvas: floatToGrayCanvas(metal, size),
      normalScale: 1.0
    });
  }

  // =========================================================================
  // 6. CONTAINER (tile = 192, 1024x1024)
  // Vertical corrugation in the normal map, chipped olive paint, rust
  // =========================================================================
  function createContainer(THREE) {
    var size = 1024;
    var tile = 192;
    var rng = makeRng(0x6f708192);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);
    var metal = new Float32Array(n);

    var fbmPaint = makePeriodicFbm(size, [[4, 4, 0.4], [12, 12, 0.3], [32, 32, 0.18], [64, 64, 0.12]], 601);
    var fbmChip = makePeriodicFbm(size, [[16, 16, 0.30], [40, 40, 0.34], [96, 96, 0.24], [192, 192, 0.12]], 613);
    var fbmStreak = makePeriodicFbm(size, [[36, 3, 0.55], [72, 6, 0.45]], 619);
    var fbmFlake = makePeriodicFbm(size, [[28, 28, 0.55], [80, 80, 0.45]], 631);

    // 24 vertical trapezoidal ISO corrugations across 192" (= 8" pitch)
    var ribs = 24;
    var ribProf = new Float32Array(size);
    var ribCrest = new Float32Array(size);
    var ribTrough = new Float32Array(size);
    var x, y;

    for (x = 0; x < size; x++) {
      var phase = ((x * ribs) / size) % 1;
      // Symmetric trapezoidal ISO profile: crest [0..0.28], down-slope [0.28..0.46], trough [0.46..0.82], up-slope [0.82..1.0]
      var h;
      if (phase < 0.28) {
        h = 1.0;
      } else if (phase < 0.46) {
        h = 1.0 - smoothstep(0.28, 0.46, phase);
      } else if (phase < 0.82) {
        h = 0.0;
      } else {
        h = smoothstep(0.82, 1.0, phase);
      }
      ribProf[x] = h;
      // Exposed ridge shoulders get the heaviest paint chipping
      var shoulder = Math.exp(-Math.pow((phase - 0.28) / 0.07, 2)) + Math.exp(-Math.pow((phase - 0.82) / 0.07, 2)) + Math.exp(-Math.pow((phase - 0.14) / 0.18, 2)) * 0.45;
      ribCrest[x] = clamp01(shoulder);
      ribTrough[x] = 1.0 - h;
    }

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;

    for (y = 0; y < size; y++) {
      var row = y * size;
      // Subtle horizontal panel weld seam every 96" (512px)
      var ly = y % 512;
      var distWeld = Math.min(ly, 512 - ly);
      var weldSeam = smoothstep(3.2, 0.0, distWeld);
      var nearWeld = Math.exp(-distWeld / 26);

      for (x = 0; x < size; x++) {
        var idx = row + x;
        var hRib = ribProf[x];
        var crest = ribCrest[x];
        var trough = ribTrough[x];

        var pN = fbmPaint[idx];
        var cN = fbmChip[idx];
        var sN = fbmStreak[idx];
        var flk = fbmFlake[idx];

        // Multi-scale chipped paint & rust mask (heavier on exposed corrugation crests & horizontal welds)
        var wearScore = cN * 0.56 + flk * 0.28 + crest * 0.24 + nearWeld * 0.22 + smoothstep(0.62, 0.88, pN) * 0.18;
        var chipMask = smoothstep(0.69, 0.75, wearScore);
        var primerRing = smoothstep(0.65, 0.70, wearScore) * (1 - chipMask);
        var bareMetal = smoothstep(0.84, 0.91, wearScore + (cN - 0.5) * 0.12) * crest;
        var rustTone = smoothstep(0.71, 0.87, wearScore);

        // Grime & vertical rainwater runoff in corrugated troughs
        var troughAO = 1.0 - trough * 0.13;
        var grime = smoothstep(0.54, 0.84, sN) * (0.22 + 0.78 * trough);

        // Military olive drab paint (#647442 base, readable under night lighting)
        var shade = (0.90 + (pN - 0.5) * 0.28) * troughAO * (1 - grime * 0.24);
        var cr = 104 * shade;
        var cg = 120 * shade;
        var cb = 69 * shade;

        // Subtle weld darkening
        cr -= weldSeam * 28;
        cg -= weldSeam * 28;
        cb -= weldSeam * 22;

        // Pale zinc-chromate primer rim right at chipped paint edge
        if (primerRing > 0.01) {
          cr = lerp(cr, 138, primerRing * 0.7);
          cg = lerp(cg, 136, primerRing * 0.7);
          cb = lerp(cb, 112, primerRing * 0.7);
        }

        // Rusty steel inside chipped areas
        if (chipMask > 0.01) {
          var rr = lerp(152, 82, rustTone) + (cN - 0.5) * 30;
          var rg = lerp(74, 34, rustTone) + (cN - 0.5) * 18;
          var rb = lerp(34, 18, rustTone) + (cN - 0.5) * 10;
          cr = lerp(cr, rr, chipMask);
          cg = lerp(cg, rg, chipMask);
          cb = lerp(cb, rb, chipMask);
        }

        // Occasional bright bare scratched steel glint on crest chips
        if (bareMetal > 0.02) {
          cr = lerp(cr, 150, bareMetal * 0.75);
          cg = lerp(cg, 156, bareMetal * 0.75);
          cb = lerp(cb, 152, bareMetal * 0.75);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        // Strong crisp vertical corrugation height + subtle paint-chip step + weld bead
        height[idx] = hRib * 0.76 - chipMask * 0.055 + chipMask * (cN - 0.45) * 0.06 + weldSeam * 0.09 + (pN - 0.5) * 0.025;

        var rVal = 0.67 + (pN - 0.5) * 0.14 + grime * 0.14;
        rVal = lerp(rVal, 0.89 + (cN - 0.5) * 0.1, chipMask);
        rVal = lerp(rVal, 0.36, bareMetal);
        rough[idx] = clamp01(rVal);

        var mVal = 0.07;
        mVal = lerp(mVal, 0.12, chipMask);
        mVal = lerp(mVal, 0.60, bareMetal);
        metal[idx] = clamp01(mVal);
      }
    }
    actx.putImageData(img, 0, 0);

    // Rust drip trails & scraping scratches down the vertical corrugation ribs
    for (var dr = 0; dr < 38; dr++) {
      var dx = rng() * size;
      var dy = rng() * size;
      var dLen = 40 + rng() * 145;
      var dW = 2.5 + rng() * 6.0;
      wrapDraw(actx, size, dx - dW, dy, dx + dW, dy + dLen, function (g) {
        var gr = g.createLinearGradient(dx, dy, dx, dy + dLen);
        gr.addColorStop(0, 'rgba(116,48,20,0.48)');
        gr.addColorStop(0.4, 'rgba(130,60,26,0.24)');
        gr.addColorStop(1, 'rgba(110,50,22,0)');
        g.fillStyle = gr;
        g.fillRect(dx - dW * 0.5, dy, dW, dLen);
      });
    }

    // Horizontal forklift/handling scrapes across crests
    for (var sc = 0; sc < 14; sc++) {
      var sx0 = rng() * size;
      var sy0 = rng() * size;
      var slen = 35 + rng() * 90;
      var sang = (rng() - 0.5) * 0.25;
      var sx1 = sx0 + Math.cos(sang) * slen;
      var sy1 = sy0 + Math.sin(sang) * slen;
      wrapDraw(actx, size, Math.min(sx0, sx1) - 3, Math.min(sy0, sy1) - 3, Math.max(sx0, sx1) + 3, Math.max(sy0, sy1) + 3, function (g) {
        g.strokeStyle = 'rgba(146,152,145,0.42)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(sx0, sy0);
        g.lineTo(sx1, sy1);
        g.stroke();
      });
      stampSegment(height, rough, size, sx0, sy0, sx1, sy1, 1.4, -0.04, 0.36, 0.6);
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.8),
      roughness: floatToGrayCanvas(rough, size),
      metalnessCanvas: floatToGrayCanvas(metal, size),
      normalScale: 1.0
    });
  }

  // =========================================================================
  // 7. BARRACK WALL (tile = 192, 1024x1024)
  // Painted running-bond military CMU cinderblock masonry with chips & grime
  // =========================================================================
  function createBarrackWall(THREE) {
    var size = 1024;
    var tile = 192;
    var rng = makeRng(0x708192a3);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);

    var fbmWall = makePeriodicFbm(size, [[4, 4, 0.4], [12, 12, 0.28], [32, 32, 0.2], [64, 64, 0.12]], 701);
    var fbmPore = makePeriodicFbm(size, [[64, 64, 0.5], [128, 128, 0.5]], 709);
    var fbmChip = makePeriodicFbm(size, [[10, 10, 0.4], [28, 28, 0.35], [72, 72, 0.25]], 719);
    var fbmStreak = makePeriodicFbm(size, [[24, 3, 0.6], [48, 6, 0.4]], 727);

    // 12 blocks wide (16") x 24 courses tall (8")
    var cols = 12;
    var rows = 24;
    var bw = size / cols; // 85.333
    var bh = size / rows; // 42.667
    var blockShade = new Float32Array(cols * rows);
    var blockElev = new Float32Array(cols * rows);
    for (var i = 0; i < cols * rows; i++) {
      blockShade[i] = (rng() - 0.5) * 14;
      blockElev[i] = (rng() - 0.5) * 0.06;
    }

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var fy = y / bh;
      var rIdx = Math.min(rows - 1, fy | 0);
      var ly = (fy - rIdx) * bh;
      var distH = Math.min(ly, bh - ly);
      var shift = (rIdx & 1) ? bw * 0.5 : 0;

      for (x = 0; x < size; x++) {
        var idx = row + x;
        var sx = (x + shift) % size;
        var fx = sx / bw;
        var cIdx = Math.min(cols - 1, fx | 0);
        var lx = (fx - cIdx) * bw;
        var distV = Math.min(lx, bw - lx);

        var bid = rIdx * cols + cIdx;
        var wn = fbmWall[idx];
        var pn = fbmPore[idx];
        var cn = fbmChip[idx];
        var sn = fbmStreak[idx];

        // Recessed mortar joint (~3.6px wide) + slight block chamfer
        var mortarH = smoothstep(2.4, 0.4, distH);
        var mortarV = smoothstep(2.4, 0.4, distV);
        var mortar = Math.max(mortarH, mortarV);
        var bevel = Math.max(smoothstep(4.6, 2.0, distH), smoothstep(4.6, 2.0, distV)) * (1 - mortar);

        // Chipped institutional paint exposing raw darker grey cinderblock
        var chipMask = smoothstep(0.71, 0.78, cn + bevel * 0.08) * (1 - mortar);
        var dampStreak = smoothstep(0.56, 0.84, sn) * 0.25;

        // Military institutional weathered olive-grey paint (#7f8776)
        var lum = 128 + blockShade[bid] + (wn - 0.5) * 24 + (pn - 0.5) * 14 - dampStreak * 26;
        var cr = lum * 0.98;
        var cg = lum * 1.03;
        var cb = lum * 0.91;

        // Exposed raw grey concrete block where paint flaked
        if (chipMask > 0.01) {
          var rawL = 96 + (pn - 0.5) * 26 + (wn - 0.5) * 16;
          cr = lerp(cr, rawL * 0.99, chipMask);
          cg = lerp(cg, rawL * 1.00, chipMask);
          cb = lerp(cb, rawL * 0.97, chipMask);
        }

        // Mortar joint darkening + grime
        if (mortar > 0.01) {
          var mL = 72 + (pn - 0.5) * 14 - dampStreak * 18;
          cr = lerp(cr, mL * 0.96, mortar);
          cg = lerp(cg, mL * 0.99, mortar);
          cb = lerp(cb, mL * 0.92, mortar);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = 0.52 + blockElev[bid] + (pn - 0.5) * 0.042 + (wn - 0.5) * 0.04 - mortar * 0.38 - bevel * 0.07 - chipMask * 0.055;
        rough[idx] = clamp01(0.79 + (pn - 0.5) * 0.10 + chipMask * 0.14 + mortar * 0.15 - dampStreak * 0.14);
      }
    }
    actx.putImageData(img, 0, 0);

    // Subtle stair-step cracks following mortar lines
    for (var k = 0; k < 3; k++) {
      var cr0 = (rng() * rows) | 0;
      var cc0 = (rng() * cols) | 0;
      var steps = 5 + ((rng() * 5) | 0);
      for (var st = 0; st < steps; st++) {
        var rCur = (cr0 + st) % rows;
        var shCur = (rCur & 1) ? bw * 0.5 : 0;
        var yTop = rCur * bh;
        var yBot = yTop + bh;
        var xVert = (((cc0 + (st >> 1)) % cols) * bw - shCur + size) % size;
        var xNext = xVert + bw * 0.5;
        // Vertical head-joint crack
        stampSegment(height, rough, size, xVert, yTop, xVert, yBot, 1.4, -0.25, 0.96, 0.8);
        wrapDraw(actx, size, xVert - 3, yTop - 3, xVert + 3, yBot + 3, function (g) {
          g.strokeStyle = 'rgba(34,38,32,0.72)';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(xVert, yTop);
          g.lineTo(xVert, yBot);
          g.stroke();
        });
        // Horizontal bed-joint step
        stampSegment(height, rough, size, xVert, yBot, xNext, yBot, 1.3, -0.22, 0.96, 0.8);
        wrapDraw(actx, size, Math.min(xVert, xNext) - 3, yBot - 3, Math.max(xVert, xNext) + 3, yBot + 3, function (g) {
          g.strokeStyle = 'rgba(34,38,32,0.68)';
          g.lineWidth = 1.4;
          g.beginPath();
          g.moveTo(xVert, yBot);
          g.lineTo(xNext, yBot);
          g.stroke();
        });
      }
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.4),
      roughness: floatToGrayCanvas(rough, size),
      normalScale: 1.0,
      metalness: 0.03
    });
  }

  // =========================================================================
  // 8. SANDBAG (tile = 64, 512x512)
  // Stitched woven burlap sandbags stacked in staggered rows
  // =========================================================================
  function createSandbag(THREE) {
    var size = 512;
    var tile = 64; // 4 bags wide (16" each) x 10 courses tall (6.4" each)
    var rng = makeRng(0x8192a3b4);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);

    var fbmDirt = makePeriodicFbm(size, [[4, 4, 0.45], [12, 12, 0.3], [32, 32, 0.25]], 809);
    var fbmYarn = makePeriodicFbm(size, [[64, 64, 0.5], [128, 128, 0.5]], 811);

    var cols = 4;
    var rows = 10;
    var bw = size / cols; // 128
    var bh = size / rows; // 51.2
    var numBags = cols * rows;

    // Seeded per-bag variation (hue/value, bulge fullness, end-pinch, sag)
    var bagTone = new Float32Array(numBags);
    var bagWarm = new Float32Array(numBags);
    var bagFull = new Float32Array(numBags);
    var bagJitterX = new Float32Array(numBags);
    var bagSag = new Float32Array(numBags);
    for (var i = 0; i < numBags; i++) {
      bagTone[i] = (rng() - 0.5) * 28;
      bagWarm[i] = (rng() - 0.5) * 14;
      bagFull[i] = 0.85 + rng() * 0.26;
      bagJitterX[i] = (rng() - 0.5) * 10;
      bagSag[i] = (rng() - 0.5) * 3.2;
    }

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    var weaveFreq = (118 * Math.PI * 2) / size; // exact integer cycles per tile

    // Compute per-pixel organic pillow height, burlap weave & crevice AO
    for (y = 0; y < size; y++) {
      var row = y * size;
      var fy = y / bh;
      var rIdx = wrapInt(Math.floor(fy), rows);
      var rowShift = (rIdx & 1) ? bw * 0.5 : 0;

      for (x = 0; x < size; x++) {
        var idx = row + x;
        var sx0 = (x + rowShift) % size;
        var cIdx = wrapInt(Math.floor(sx0 / bw), cols);

        // Evaluate current bag + immediate neighbors for smooth organic pillow
        var bestH = 0;
        var bestId = rIdx * cols + cIdx;
        var bestU = 0.5;
        var bestV = 0.5;

        for (var dr = -1; dr <= 1; dr++) {
          var nr = wrapInt(rIdx + dr, rows);
          var nShift = (nr & 1) ? bw * 0.5 : 0;
          var bagCenterY = (nr + 0.5) * bh;
          var dyWrap = y - bagCenterY;
          if (dyWrap > size * 0.5) dyWrap -= size;
          else if (dyWrap < -size * 0.5) dyWrap += size;
          if (Math.abs(dyWrap) > bh * 0.62) continue;

          var baseC = wrapInt(Math.floor(((x + nShift) % size) / bw), cols);
          for (var dc = -1; dc <= 1; dc++) {
            var nc = wrapInt(baseC + dc, cols);
            var nid = nr * cols + nc;
            var bagCenterX = (((nc + 0.5) * bw - nShift + bagJitterX[nid]) % size + size) % size;
            var dxWrap = x - bagCenterX;
            if (dxWrap > size * 0.5) dxWrap -= size;
            else if (dxWrap < -size * 0.5) dxWrap += size;
            if (Math.abs(dxWrap) > bw * 0.56) continue;

            // Organic slight droop along bag length
            var u = dxWrap / (bw * 0.495); // [-1..1]
            var droop = bagSag[nid] * (1 - u * u);
            var v = (dyWrap - droop) / (bh * 0.515); // [-1..1]

            var au = Math.abs(u);
            var av = Math.abs(v);
            if (au >= 1 || av >= 1) continue;

            // Fast rounded stuffed pillow profile (avoids expensive Math.pow in inner loop)
            var pu = 1 - au * au * Math.sqrt(au);
            var pv = 1 - av * av;
            var pillow = Math.sqrt(Math.max(0, pu * pv)) * bagFull[nid];

            // Subtle cloth compression folds radiating from pinched ends
            var endProx = smoothstep(0.45, 0.95, au);
            var fold = Math.sin(v * 9.5 + u * 3.0 + nid) * 0.025 * endProx * pillow;
            var hCand = pillow + fold;

            if (hCand > bestH) {
              bestH = hCand;
              bestId = nid;
              bestU = u;
              bestV = v;
            }
          }
        }

        // Woven jute / burlap crosshatch textile fiber pattern (warp + weft, exact tile period)
        var yarn = fbmYarn[idx];
        var dirt = fbmDirt[idx];
        var warp = Math.sin(x * weaveFreq + bestV * 4.5 + yarn * 1.2);
        var weft = Math.sin(y * weaveFreq + bestU * 4.0 - yarn * 1.2);
        var weave = (warp * 0.5 + weft * 0.5) * 0.5 + 0.5;
        var weaveCross = Math.max(warp, weft);

        // Stitched hem band near left/right bag ends & subtle lengthwise seam
        var nearHem = Math.exp(-Math.pow((Math.abs(bestU) - 0.78) / 0.045, 2));
        var hemIndent = nearHem * 0.08 * smoothstep(0.1, 0.4, bestH);

        // Deep ambient occlusion in crevices between bags
        var ao = smoothstep(0.0, 0.42, bestH);
        var shade = (0.34 + 0.66 * ao) * (0.90 + 0.18 * weave) * (0.86 + 0.24 * (1 - dirt * 0.6));

        // Natural military burlap khaki/tan (#a39266 base)
        var tone = bagTone[bestId];
        var warm = bagWarm[bestId];
        var cr = (164 + tone + warm) * shade;
        var cg = (146 + tone) * shade;
        var cb = (102 + tone - warm * 0.7) * shade;

        // Slightly darker dirt in crevices & woven pores
        var mud = smoothstep(0.56, 0.85, dirt) * (1 - ao * 0.45);
        cr = lerp(cr, 72, mud * 0.55);
        cg = lerp(cg, 64, mud * 0.55);
        cb = lerp(cb, 46, mud * 0.55);

        // Hem seam crease shadow
        cr -= hemIndent * 120;
        cg -= hemIndent * 110;
        cb -= hemIndent * 85;

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = bestH * 0.78 + weaveCross * 0.011 * ao - hemIndent;
        rough[idx] = clamp01(0.88 + (1 - weave) * 0.08 + (1 - ao) * 0.06);
      }
    }
    actx.putImageData(img, 0, 0);

    // Explicit stitched hems & whip-stitching along every sandbag end and top gusset
    for (var sr = 0; sr < rows; sr++) {
      var rShift = (sr & 1) ? bw * 0.5 : 0;
      var cy = (sr + 0.5) * bh;
      for (var sc = 0; sc < cols; sc++) {
        var bid = sr * cols + sc;
        var cx = (((sc + 0.5) * bw - rShift + bagJitterX[bid]) % size + size) % size;
        // Left and right sewn end seams of each sandbag
        for (var side = -1; side <= 1; side += 2) {
          var sx = cx + side * bw * 0.385;
          var stitchCount = 7;
          for (var st = 0; st < stitchCount; st++) {
            var t = (st + 0.5) / stitchCount;
            var sy = cy + (t - 0.5) * bh * 0.68;
            var dxS = side * 3.4;
            var dyS = 2.0;
            // Stitch thread bump in heightfield + pinhole indent
            stampRadial(height, size, sx - dxS * 0.5, sy - 0.5, 1.3, -0.06, 'cone');
            stampSegment(height, null, size, sx - dxS * 0.5, sy - dyS * 0.4, sx + dxS * 0.5, sy + dyS * 0.4, 1.1, 0.075, 0, 0);

            wrapDraw(actx, size, sx - 6, sy - 5, sx + 6, sy + 5, function (g) {
              // Dark needle eyelet
              g.fillStyle = 'rgba(42,35,24,0.82)';
              g.beginPath();
              g.arc(sx - dxS * 0.45, sy - dyS * 0.35, 1.1, 0, Math.PI * 2);
              g.fill();
              // Pale hemp twine whip-stitch
              g.strokeStyle = 'rgba(202,188,148,0.82)';
              g.lineWidth = 1.45;
              g.lineCap = 'round';
              g.beginPath();
              g.moveTo(sx - dxS * 0.45, sy - dyS * 0.35);
              g.lineTo(sx + dxS * 0.45, sy + dyS * 0.35);
              g.stroke();
            });
          }
        }
        // Subtle horizontal top-lip running stitch along center seam
        var runCount = 10;
        for (var rs = 0; rs < runCount; rs++) {
          var rx0 = cx - bw * 0.32 + rs * (bw * 0.068);
          var rx1 = rx0 + 4.8;
          var ry0 = cy - bh * 0.27 + bagSag[bid] * 0.4;
          stampSegment(height, null, size, rx0, ry0, rx1, ry0, 0.9, 0.04, 0, 0);
          wrapDraw(actx, size, rx0 - 2, ry0 - 3, rx1 + 2, ry0 + 3, function (g) {
            g.strokeStyle = 'rgba(54,46,31,0.45)';
            g.lineWidth = 1.8;
            g.beginPath();
            g.moveTo(rx0, ry0 + 0.6);
            g.lineTo(rx1, ry0 + 0.6);
            g.stroke();
            g.strokeStyle = 'rgba(194,178,138,0.68)';
            g.lineWidth = 1.15;
            g.beginPath();
            g.moveTo(rx0, ry0);
            g.lineTo(rx1, ry0);
            g.stroke();
          });
        }
      }
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.2),
      roughness: floatToGrayCanvas(rough, size),
      normalScale: 1.0,
      metalness: 0.0
    });
  }

  // =========================================================================
  // 9. BENCH WHITE (tile = 96, 512x512)
  // Institutional epoxy/enamel lab bench with panel seams, chemical rings & scuffs
  // =========================================================================
  function createBenchWhite(THREE) {
    var size = 512;
    var tile = 96;
    var rng = makeRng(0x92a3b4c5);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);

    var fbmCoat = makePeriodicFbm(size, [[4, 4, 0.4], [12, 12, 0.3], [32, 32, 0.2], [64, 64, 0.1]], 907);
    var fbmStipple = makePeriodicFbm(size, [[64, 64, 0.45], [128, 128, 0.55]], 911);

    var panel = size / 2; // 256px = 48" lab bench panel
    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      var ly = y % panel;
      var distH = Math.min(ly, panel - ly);
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var lx = x % panel;
        var distV = Math.min(lx, panel - lx);

        var c = fbmCoat[idx];
        var st = fbmStipple[idx];

        var seam = Math.max(smoothstep(2.4, 0.3, distV), smoothstep(2.4, 0.3, distH));
        var bevel = Math.max(smoothstep(5.0, 2.0, distV), smoothstep(5.0, 2.0, distH)) * (1 - seam);
        var edgeGrime = Math.max(Math.exp(-distV / 16), Math.exp(-distH / 16)) * (0.3 + 0.7 * c);

        // Cool institutional pale-mint/off-white lab enamel (#c5cfcb)
        var lum = 202 + (c - 0.5) * 16 + (st - 0.5) * 5 - edgeGrime * 18;
        var cr = lum * 0.96;
        var cg = lum * 1.01;
        var cb = lum * 0.99;

        if (seam > 0.01) {
          cr = lerp(cr, 78, seam);
          cg = lerp(cg, 86, seam);
          cb = lerp(cb, 84, seam);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = 0.5 + (st - 0.5) * 0.032 - seam * 0.28 - bevel * 0.05;
        rough[idx] = clamp01(0.36 + (c - 0.5) * 0.12 + edgeGrime * 0.18 + seam * 0.42);
      }
    }
    actx.putImageData(img, 0, 0);

    // Chemical beaker/flask ring stains & faint lab smudges
    var rings = [
      [112, 130, 26, 'rgba(138,118,76,0.22)'],
      [370, 150, 32, 'rgba(84,132,118,0.18)'],
      [165, 360, 22, 'rgba(128,108,82,0.20)'],
      [390, 385, 28, 'rgba(96,118,110,0.18)'],
      [290, 220, 18, 'rgba(148,112,68,0.22)']
    ];
    for (var ri = 0; ri < rings.length; ri++) {
      var rx = rings[ri][0] + (rng() - 0.5) * 24;
      var ry = rings[ri][1] + (rng() - 0.5) * 24;
      var rr = rings[ri][2];
      var col = rings[ri][3];
      wrapDraw(actx, size, rx - rr - 6, ry - rr - 6, rx + rr + 6, ry + rr + 6, function (g) {
        g.strokeStyle = col;
        g.lineWidth = 3.2;
        g.beginPath();
        g.arc(rx, ry, rr, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = col.replace(/0\.\d+\)$/, '0.07)');
        g.beginPath();
        g.arc(rx, ry, rr, 0, Math.PI * 2);
        g.fill();
      });
      stampRadial(rough, size, rx, ry, rr + 3, 0.20, 'smooth');
    }

    // Fine scalpel/equipment scratches & tiny edge primer chips
    for (var sc = 0; sc < 34; sc++) {
      var x0 = rng() * size;
      var y0 = rng() * size;
      var ang = rng() * Math.PI * 2;
      var len = 10 + rng() * 38;
      var x1 = x0 + Math.cos(ang) * len;
      var y1 = y0 + Math.sin(ang) * len;
      wrapDraw(actx, size, Math.min(x0, x1) - 2, Math.min(y0, y1) - 2, Math.max(x0, x1) + 2, Math.max(y0, y1) + 2, function (g) {
        g.strokeStyle = 'rgba(104,114,112,0.34)';
        g.lineWidth = 0.85;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      });
      stampSegment(height, rough, size, x0, y0, x1, y1, 0.8, -0.04, 0.68, 0.45);
    }

    for (var ch = 0; ch < 12; ch++) {
      var onV = ch % 2 === 0;
      var cx = onV ? ((ch % 4 === 0 ? 0 : panel) + (rng() - 0.5) * 6) : rng() * size;
      var cy = onV ? rng() * size : ((ch % 4 === 1 ? 0 : panel) + (rng() - 0.5) * 6);
      var crd = 1.6 + rng() * 2.8;
      stampRadial(height, size, cx, cy, crd, -0.08, 'cone');
      stampRadial(rough, size, cx, cy, crd, 0.35, 'smooth');
      wrapDraw(actx, size, cx - crd - 1, cy - crd - 1, cx + crd + 1, cy + crd + 1, function (g) {
        g.fillStyle = 'rgba(84,92,90,0.75)';
        g.beginPath();
        g.arc(cx, cy, crd, 0, Math.PI * 2);
        g.fill();
      });
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.2),
      roughness: floatToGrayCanvas(rough, size),
      normalScale: 0.85,
      metalness: 0.10
    });
  }

  // =========================================================================
  // 10. PIPE PAINT (tile = 64, 512x512)
  // Painted industrial pipe enamel with coupling collar, weld bead, drips & chips
  // =========================================================================
  function createPipePaint(THREE) {
    var size = 512;
    var tile = 64; // coupling collar every 64 world units
    var rng = makeRng(0xa3b4c5d6);
    var n = size * size;
    var height = new Float32Array(n);
    var rough = new Float32Array(n);
    var metal = new Float32Array(n);

    var fbmEnamel = makePeriodicFbm(size, [[4, 4, 0.4], [12, 12, 0.3], [32, 32, 0.2], [64, 64, 0.1]], 1009);
    var fbmBrush = makePeriodicFbm(size, [[48, 8, 0.6], [96, 16, 0.4]], 1013);
    var fbmChip = makePeriodicFbm(size, [[16, 16, 0.35], [40, 40, 0.35], [96, 96, 0.3]], 1019);

    var albedo = makeCanvas(size);
    var actx = albedo.getContext('2d');
    var img = actx.createImageData(size, size);
    var d = img.data;
    var x, y;

    for (y = 0; y < size; y++) {
      var row = y * size;
      for (x = 0; x < size; x++) {
        var idx = row + x;
        var distCollar = Math.min(x, size - x);
        var e = fbmEnamel[idx];
        var br = fbmBrush[idx];
        var cn = fbmChip[idx];

        // Raised pipe coupling collar + center joint groove every 64"
        var collar = smoothstep(18, 14, distCollar);
        var collarLip = smoothstep(20, 16, distCollar) * (1 - collar);
        var centerGroove = smoothstep(2.2, 0.4, distCollar);
        // Subtle weld bead ridge near collar edges
        var weldBead = Math.exp(-Math.pow((distCollar - 15.5) / 2.2, 2)) * (0.65 + 0.7 * cn);
        var nearCollar = Math.exp(-distCollar / 22);

        // Chipped paint & rust near collar & scattered specks
        var wear = cn * 0.68 + nearCollar * 0.28 + smoothstep(0.68, 0.90, e) * 0.12;
        var chip = smoothstep(0.75, 0.82, wear);
        var bare = smoothstep(0.87, 0.93, wear);
        var grime = nearCollar * (0.35 + 0.65 * e);

        // Industrial slate blue-grey alkyd pipe enamel (#748c97)
        var shade = (0.88 + (e - 0.5) * 0.24 + (br - 0.5) * 0.08) * (1 - grime * 0.28);
        var cr = 114 * shade + collar * 8 - collarLip * 16 - centerGroove * 52;
        var cg = 139 * shade + collar * 8 - collarLip * 18 - centerGroove * 56;
        var cb = 150 * shade + collar * 8 - collarLip * 18 - centerGroove * 58;

        // Subtle industrial hazard/identification ring band near collar (offset 30..42px)
        var idBand = smoothstep(7.5, 5.5, Math.abs(distCollar - 36)) * (1 - smoothstep(0.55, 0.78, cn));
        if (idBand > 0.02) {
          cr = lerp(cr, 186 * shade, idBand * 0.45);
          cg = lerp(cg, 174 * shade, idBand * 0.45);
          cb = lerp(cb, 128 * shade, idBand * 0.45);
        }

        // Red-oxide primer / rust inside chips
        if (chip > 0.01) {
          cr = lerp(cr, 126 + (cn - 0.5) * 24, chip);
          cg = lerp(cg, 56 + (cn - 0.5) * 14, chip);
          cb = lerp(cb, 32 + (cn - 0.5) * 10, chip);
        }
        if (bare > 0.01) {
          cr = lerp(cr, 154, bare * 0.7);
          cg = lerp(cg, 160, bare * 0.7);
          cb = lerp(cb, 162, bare * 0.7);
        }

        var o4 = idx << 2;
        d[o4] = clampByte(cr);
        d[o4 + 1] = clampByte(cg);
        d[o4 + 2] = clampByte(cb);
        d[o4 + 3] = 255;

        height[idx] = 0.46 + collar * 0.30 + weldBead * 0.14 - centerGroove * 0.42 - chip * 0.04 + (br - 0.5) * 0.03;
        var rVal = 0.42 + (e - 0.5) * 0.14 + grime * 0.16;
        rVal = lerp(rVal, 0.86, chip);
        rVal = lerp(rVal, 0.34, bare);
        rough[idx] = clamp01(rVal + centerGroove * 0.3);

        var mVal = 0.26 - grime * 0.10;
        mVal = lerp(mVal, 0.12, chip);
        mVal = lerp(mVal, 0.58, bare);
        metal[idx] = clamp01(mVal);
      }
    }
    actx.putImageData(img, 0, 0);

    // Flange coupling bolt bosses along x = 0 collar
    for (var by = 24; by < size; by += 64) {
      stampRadial(height, size, 8.5, by, 4.4, 0.34, 'dome');
      stampRadial(height, size, size - 8.5, by, 4.4, 0.34, 'dome');
      for (var side = -1; side <= 1; side += 2) {
        var bx = side > 0 ? 8.5 : size - 8.5;
        wrapDraw(actx, size, bx - 6, by - 6, bx + 6, by + 6, function (g) {
          g.fillStyle = 'rgba(34,42,46,0.68)';
          g.beginPath();
          g.arc(bx, by, 4.8, 0, Math.PI * 2);
          g.fill();
          var bg = g.createRadialGradient(bx - 1, by - 1, 0.6, bx, by, 4.0);
          bg.addColorStop(0, '#96aeb8');
          bg.addColorStop(1, '#4c5f68');
          g.fillStyle = bg;
          g.beginPath();
          g.arc(bx, by, 4.0, 0, Math.PI * 2);
          g.fill();
        });
      }
    }

    // Oil & condensation drip stains running down from pipe joint
    for (var dr = 0; dr < 18; dr++) {
      var dx = (rng() < 0.55 ? (rng() - 0.5) * 28 : rng() * size);
      var dy = rng() * size;
      var dLen = 28 + rng() * 96;
      var dW = 2.0 + rng() * 4.5;
      wrapDraw(actx, size, dx - dW, dy, dx + dW, dy + dLen, function (g) {
        var gr = g.createLinearGradient(dx, dy, dx, dy + dLen);
        gr.addColorStop(0, 'rgba(36,42,42,0.44)');
        gr.addColorStop(0.5, 'rgba(48,44,36,0.20)');
        gr.addColorStop(1, 'rgba(48,44,36,0)');
        g.fillStyle = gr;
        g.fillRect(dx - dW * 0.5, dy, dW, dLen);
      });
      stampSegment(null, rough, size, dx, dy, dx, dy + dLen * 0.6, dW, 0, 0.26, 0.45);
    }

    return buildMaterial(THREE, {
      tile: tile,
      albedo: albedo,
      normal: heightToNormalCanvas(height, size, 2.6),
      roughness: floatToGrayCanvas(rough, size),
      metalnessCanvas: floatToGrayCanvas(metal, size),
      normalScale: 1.0
    });
  }

  // =========================================================================
  // worldUv(geometry, tile, matrix?)
  // Rewrites indexed or non-indexed box geometry UVs from world position
  // projected by dominant vertex normal so tiles stay uniform on every box.
  // =========================================================================
  function makeWorldUv(THREE) {
    return function worldUv(geometry, tile, matrix) {
      if (!geometry || !geometry.attributes || !geometry.attributes.position) {
        return geometry;
      }
      var t = (tile && typeof tile === 'object' && tile.userData && tile.userData.tile)
        ? tile.userData.tile
        : tile;
      var invTile = 1 / ((typeof t === 'number' && t > 0) ? t : 192);

      var pos = geometry.attributes.position;
      if (!geometry.attributes.normal) {
        geometry.computeVertexNormals();
      }
      var norm = geometry.attributes.normal;
      var count = pos.count;
      var uv = geometry.attributes.uv;
      if (!uv || uv.count !== count) {
        uv = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
        geometry.setAttribute('uv', uv);
      }

      var vPos = matrix ? new THREE.Vector3() : null;
      var vNorm = matrix ? new THREE.Vector3() : null;
      var nMat = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;

      for (var i = 0; i < count; i++) {
        var px = pos.getX(i);
        var py = pos.getY(i);
        var pz = pos.getZ(i);
        var nx = norm ? norm.getX(i) : 0;
        var ny = norm ? norm.getY(i) : 1;
        var nz = norm ? norm.getZ(i) : 0;

        if (matrix) {
          vPos.set(px, py, pz).applyMatrix4(matrix);
          px = vPos.x;
          py = vPos.y;
          pz = vPos.z;
          vNorm.set(nx, ny, nz).applyMatrix3(nMat);
          nx = vNorm.x;
          ny = vNorm.y;
          nz = vNorm.z;
        }

        var ax = Math.abs(nx);
        var ay = Math.abs(ny);
        var az = Math.abs(nz);
        var u, v;

        if (ay >= ax && ay >= az) {
          u = px * invTile;
          v = (ny >= 0 ? -pz : pz) * invTile;
        } else if (ax >= az) {
          u = (nx >= 0 ? -pz : pz) * invTile;
          v = py * invTile;
        } else {
          u = (nz >= 0 ? px : -px) * invTile;
          v = py * invTile;
        }
        uv.setXY(i, u, v);
      }
      uv.needsUpdate = true;
      return geometry;
    };
  }

  function BaseAssets(THREE) {
    if (!THREE) {
      throw new Error('BaseAssets requires THREE');
    }
    if (CACHE && CACHE.has(THREE)) {
      return CACHE.get(THREE);
    }
    if (!CACHE && FALLBACK_THREE === THREE && FALLBACK_RESULT) {
      return FALLBACK_RESULT;
    }

    var result = {
      surfaces: {
        concrete: createConcrete(THREE),
        floor: createFloor(THREE),
        darkConcrete: createDarkConcrete(THREE),
        ductSteel: createDuctSteel(THREE),
        sheetSteel: createSheetSteel(THREE),
        container: createContainer(THREE),
        barrackWall: createBarrackWall(THREE),
        sandbag: createSandbag(THREE),
        benchWhite: createBenchWhite(THREE),
        pipePaint: createPipePaint(THREE)
      },
      worldUv: makeWorldUv(THREE)
    };

    if (CACHE) {
      CACHE.set(THREE, result);
    } else {
      FALLBACK_THREE = THREE;
      FALLBACK_RESULT = result;
    }
    return result;
  }

  root.BaseSurfaces = BaseAssets;
})(typeof window !== 'undefined' ? window : globalThis);
