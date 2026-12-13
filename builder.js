window._B = (() => {
  const BASE = 'https://raw.githubusercontent.com/Arshal-uix/aptly-posters/figma-import/';
  const fontCache = {}, imgCache = {}, svgCache = {};
  const isML = s => /[ഀ-ൿ]/.test(s);
  function fontFor(fam, w, it, ml) {
    if (ml) fam = 'Baloo Chettan 2';
    if (fam === 'Manrope') return { family: fam, style: w >= 700 ? 'Bold' : w >= 600 ? 'SemiBold' : w >= 500 ? 'Medium' : 'Regular' };
    if (fam === 'Baloo Chettan 2') return { family: fam, style: w >= 800 ? 'ExtraBold' : w >= 700 ? 'Bold' : w >= 600 ? 'SemiBold' : w >= 500 ? 'Medium' : 'Regular' };
    if (fam === 'Instrument Serif') return { family: fam, style: it ? 'Italic' : 'Regular' };
    if (fam === 'Archivo Black') return { family: fam, style: 'Regular' };
    return { family: 'Manrope', style: 'Medium' };
  }
  async function lf(f) { const k = f.family + '|' + f.style; if (!fontCache[k]) fontCache[k] = figma.loadFontAsync(f); return fontCache[k]; }
  async function img(key) { if (!imgCache[key]) imgCache[key] = figma.createImageAsync(BASE + 'a/' + encodeURIComponent(key)).then(i => i.hash); return imgCache[key]; }
  async function svgText(key) { if (!svgCache[key]) svgCache[key] = fetch(BASE + 'a/' + encodeURIComponent(key)).then(r => r.text()); return svgCache[key]; }
  const rgb = c => ({ r: c.r, g: c.g, b: c.b });
  function linT(ang) {
    const t = ang * Math.PI / 180, dx = Math.sin(t), dy = -Math.cos(t);
    const S = { x: .5 - dx / 2, y: .5 - dy / 2 }, v = { x: dx, y: dy }, L2 = dx * dx + dy * dy, n = { x: -v.y, y: v.x };
    return [[v.x / L2, v.y / L2, -(S.x * v.x + S.y * v.y) / L2], [n.x / L2, n.y / L2, .5 - (S.x * n.x + S.y * n.y) / L2]];
  }
  function radT(f) {
    let rx = f.rx, ry = f.ry; if (f.closest) { rx = Math.min(f.cx, 1 - f.cx) || .5; ry = Math.min(f.cy, 1 - f.cy) || .5; }
    return [[1 / (2 * rx), 0, .5 - f.cx / (2 * rx)], [0, 1 / (2 * ry), .5 - f.cy / (2 * ry)]];
  }
  const stops = s => s.map(x => ({ position: Math.min(1, Math.max(0, x.p)), color: { ...rgb(x.c), a: x.c.a } }));
  function paints(fills) {
    const out = [];
    for (const f of fills || []) {
      if (f.k === 'solid') out.push({ type: 'SOLID', color: rgb(f.c), opacity: f.c.a });
      else if (f.k === 'lin') out.push({ type: 'GRADIENT_LINEAR', gradientTransform: linT(f.ang), gradientStops: stops(f.stops) });
      else if (f.k === 'rad') out.push({ type: 'GRADIENT_RADIAL', gradientTransform: radT(f), gradientStops: stops(f.stops) });
    }
    return out;
  }
  function imgFilters(filt) {
    if (!filt) return undefined; const g = filt.match(/grayscale\(([\d.]+)\)/), b = filt.match(/brightness\(([\d.]+)\)/);
    return { saturation: g ? -parseFloat(g[1]) : 0, exposure: b ? (parseFloat(b[1]) - 1) : 0 };
  }
  function place(node, n, parent) {
    parent.appendChild(node);
    if (n.rot) {
      const th = -n.rot * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), cx = n.x + n.w / 2, cy = n.y + n.h / 2;
      node.relativeTransform = [[c, s, cx - (c * n.w / 2 + s * n.h / 2)], [-s, c, cy - (-s * n.w / 2 + c * n.h / 2)]];
    } else { node.x = n.x; node.y = n.y; }
    if (n.op != null && n.op < 1) node.opacity = n.op;
  }
  async function build(n, parent) {
    if (n.t === 'text') return text(n, parent);
    if (n.t === 'svg') { try { const s = figma.createNodeFromSvg(n.svg); s.resize(Math.max(n.w, .01), Math.max(n.h, .01)); s.name = 'Icon'; place(s, n, parent); } catch (e) { } return; }
    if (n.t === 'img') {
      if (/\.svg$/i.test(n.src)) { const s = figma.createNodeFromSvg(await svgText(n.src)); s.resize(n.w, n.h); s.name = /logo/i.test(n.src) ? 'Aptly Care logo' : n.src; place(s, n, parent); return; }
      const r = figma.createRectangle(); r.resize(Math.max(n.w, .01), Math.max(n.h, .01)); r.name = 'Image';
      r.fills = [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: await img(n.src) }];
      if (n.rad) [r.topLeftRadius, r.topRightRadius, r.bottomRightRadius, r.bottomLeftRadius] = n.rad;
      place(r, n, parent); return;
    }
    // box
    const imgs = (n.fills || []).filter(f => f.k === 'img');
    const needFrame = (n.kids && n.kids.length) || imgs.length || n.clip || n.rot;
    const node = needFrame ? figma.createFrame() : figma.createRectangle();
    node.resize(Math.max(n.w, .01), Math.max(n.h, .01));
    node.name = imgs.length ? 'Photo' : (n.kids && n.kids.some(k => k.t === 'text') ? 'Card' : 'Shape');
    node.fills = paints((n.fills || []).filter(f => f.k !== 'img' && true).filter((f, i, a) => true));
    if (needFrame) node.clipsContent = !!(n.clip || imgs.length);
    if (n.rad) [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius] = n.rad;
    if (n.stroke) { node.strokes = [{ type: 'SOLID', color: rgb(n.stroke.c), opacity: n.stroke.c.a }]; node.strokeWeight = n.stroke.w; node.strokeAlign = 'INSIDE'; if (n.stroke.dash) node.dashPattern = [7, 5]; }
    const fx = [];
    for (const s of n.sh || []) fx.push({ type: s.inset ? 'INNER_SHADOW' : 'DROP_SHADOW', color: { ...rgb(s.c), a: s.c.a }, offset: { x: s.x, y: s.y }, radius: s.blur, spread: s.spread, visible: true, blendMode: 'NORMAL' });
    if (n.bf) fx.push({ type: 'BACKGROUND_BLUR', radius: n.bf, visible: true });
    if (fx.length) node.effects = fx;
    place(node, n, parent);
    // image layers sit under gradient fills: insert image rects first, then overlay gradients as a separate rect if needed
    const order = n.fills || [];
    const hasGradAfterImg = imgs.length && order.findIndex(f => f.k === 'img') < order.length - 1;
    if (imgs.length) {
      const below = order.slice(0, order.findIndex(f => f.k === 'img')); node.fills = paints(below);
      for (const f of imgs) {
        const r = figma.createRectangle(); r.name = 'Photo image'; const g = f.geo || { x: 0, y: 0, w: n.w, h: n.h };
        r.resize(Math.max(g.w, .01), Math.max(g.h, .01)); r.x = g.x; r.y = g.y;
        const p = { type: 'IMAGE', scaleMode: 'FILL', imageHash: await img(f.src) }; const fl = imgFilters(n.filt); if (fl) p.filters = fl;
        r.fills = [p]; node.appendChild(r);
      }
      if (hasGradAfterImg) { const o = figma.createRectangle(); o.name = 'Overlay'; o.resize(n.w, n.h); o.fills = paints(order.slice(order.findIndex(f => f.k === 'img') + 1)); node.appendChild(o); }
    }
    for (const k of n.kids || []) await build(k, node);
  }
  async function text(n, parent) {
    const t = figma.createText(); const chars = n.chars;
    // segments: split each run by Malayalam / non-Malayalam
    const segs = [];
    for (const [a, b, st] of n.runs) {
      let i = a; while (i < b) { const ml = isML(chars[i]) || (chars[i] === ' ' && segs.length && segs[segs.length - 1].ml && i > a); let j = i + 1; while (j < b && (isML(chars[j]) || (chars[j] === ' ' || chars[j] === '\n' ? ml : false)) === ml) j++; segs.push({ a: i, b: j, st, ml }); i = j; }
    }
    const f0 = fontFor(n.runs[0][2].fam, n.runs[0][2].w, n.runs[0][2].it, isML(chars));
    await lf(f0); t.fontName = f0; t.characters = chars;
    for (const s of segs) {
      const f = fontFor(s.st.fam, s.st.w, s.st.it, s.ml); await lf(f);
      t.setRangeFontName(s.a, s.b, f); t.setRangeFontSize(s.a, s.b, Math.max(1, s.st.size));
      if (s.st.c) t.setRangeFills(s.a, s.b, [{ type: 'SOLID', color: rgb(s.st.c), opacity: s.st.c.a }]);
      if (s.st.ls) t.setRangeLetterSpacing(s.a, s.b, { unit: 'PIXELS', value: s.st.ls });
    }
    if (n.lh) t.lineHeight = { unit: 'PIXELS', value: n.lh };
    t.textAlignHorizontal = n.align === 'center' ? 'CENTER' : (n.align === 'right' || n.align === 'end') ? 'RIGHT' : 'LEFT';
    if (n.auto) t.textAutoResize = 'WIDTH_AND_HEIGHT'; else { t.resize(Math.max(n.w, 1), Math.max(n.h, 1)); t.textAutoResize = 'HEIGHT'; }
    t.name = chars.replace(/\n/g, ' ').slice(0, 40);
    place(t, n, parent);
  }
  async function poster(entry, section, x, y) {
    const tree = await fetch(BASE + 'p/' + entry.f).then(r => r.json());
    const f = figma.createFrame(); f.name = entry.n; f.resize(1080, 1350); f.clipsContent = true;
    f.fills = paints(tree.fills).length ? paints(tree.fills) : [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
    section.appendChild(f); f.x = x; f.y = y;
    for (const k of tree.kids) await build(k, f);
    return f.id;
  }
  return { poster, BASE };
})();
'ok'
