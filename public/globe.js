import { popularPlaces } from './geo.js';
const rad = Math.PI / 180;
let data;
async function geometry() {
  return (data ??= fetch('/globe-land.json')
    .then((r) => r.json())
    .catch((e) => {
      data = null;
      throw e;
    }));
}
function atlas(shapes, focus = '') {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 768;
  const c = canvas.getContext('2d');
  c.fillStyle = '#c7accc';
  c.fillRect(0, 0, 1536, 768);
  const hit = document.createElement('canvas');
  hit.width = 1536;
  hit.height = 768;
  const hc = hit.getContext('2d', { willReadFrequently: true });
  const bump = document.createElement('canvas');
  bump.width = 1536;
  bump.height = 768;
  const bc = bump.getContext('2d');
  bc.fillStyle = '#555';
  bc.fillRect(0, 0, 1536, 768);
  const paint = ['#e8b29f', '#edbfa6', '#ddb4a6', '#e6b8b1', '#e8c4af', '#deb1a7'];
  shapes.forEach(([code, polys], i) => {
    const path = new Path2D();
    for (const poly of polys) {
      poly.forEach(([x, y], n) =>
        path[n ? 'lineTo' : 'moveTo'](((x + 180) / 360) * 1536, ((90 - y) / 180) * 768),
      );
      path.closePath();
    }
    c.fillStyle = code === focus ? '#f28c66' : paint[i % paint.length];
    c.fill(path);
    c.strokeStyle = '#bc948f';
    c.lineWidth = 0.8;
    c.stroke(path);
    hc.fillStyle = 'rgb(' + (i + 1) + ',0,0)';
    hc.fill(path);
    bc.fillStyle = '#ccc';
    bc.fill(path);
  });
  return {
    canvas,
    bump,
    code(lon, lat) {
      let i = hc.getImageData(
        Math.floor((((lon + 540) % 360) / 360) * 1536),
        Math.min(767, Math.floor(((90 - lat) / 180) * 768)),
        1,
        1,
      ).data[0];
      return shapes[i - 1]?.[0];
    },
  };
}
export async function mountGlobe(
  host,
  {
    places = popularPlaces,
    selected = [],
    focus = null,
    onCity = () => {},
    onCountry = () => {},
  } = {},
) {
  let dead = false,
    lat = focus?.lat ?? 18,
    lon = focus?.lon ?? -12,
    zoom = 1,
    frame = 0,
    target = null,
    drag = null,
    idle = true,
    touched = false,
    renderer,
    scene,
    camera,
    world,
    pins = [],
    earth,
    texture,
    bumpTexture,
    flat = false,
    display,
    shapes,
    atlasData;
  host.innerHTML =
    '<canvas tabindex="0" role="img" aria-label="Globo interativo. Use as setas para girar e os controles para aproximar. A busca também permite escolher os destinos."></canvas><img class="worldFlight" src="/img/clay-plane.png" alt="" width="92" height="92"><div class="globeControls"><button type="button" aria-label="Aproximar">+</button><button type="button" aria-label="Afastar">−</button><button type="button" aria-label="Alternar globo e mapa plano">◉</button></div>';
  const canvas = host.querySelector('canvas'),
    controls = host.querySelectorAll('button'),
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const artHost = document.createElement('div');
  artHost.className = 'globeRender';
  host.prepend(artHost);
  const destroy = () => {
    dead = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    resize.disconnect();
    renderer?.dispose();
    scene?.traverse((o) => {
      o.geometry?.dispose();
      if (o.material && !Array.isArray(o.material)) o.material.dispose();
    });
    texture?.dispose();
    bumpTexture?.dispose();
  };
  const resize = new ResizeObserver(() => schedule()),
    observer = new IntersectionObserver(([e]) => {
      idle = !e.isIntersecting;
      if (!idle) schedule();
    });
  resize.observe(host);
  observer.observe(host);
  let T, glcanvas;
  const setFlat = (v) => {
    flat = v || !renderer;
    canvas.hidden = !flat;
    artHost.hidden = flat;
    canvas.tabIndex = flat ? 0 : -1;
    if (glcanvas) glcanvas.tabIndex = flat ? -1 : 0;
    schedule();
  };
  function schedule() {
    if (!dead && !frame) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    if (dead || !atlasData) return;
    if (target) {
      const d = ((target.lon - lon + 540) % 360) - 180;
      lon += d * (reduce ? 1 : 0.18);
      lat += (target.lat - lat) * (reduce ? 1 : 0.18);
      if (Math.abs(d) + Math.abs(target.lat - lat) < 0.2 || reduce) {
        lon = target.lon;
        lat = target.lat;
        target = null;
      } else schedule();
    }
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    if (flat) {
      const c = canvas.getContext('2d');
      canvas.width = w * 1.5;
      canvas.height = h * 1.5;
      c.scale(1.5, 1.5);
      let scale = Math.min(w / 360, h / 180) * zoom;
      const sw = 360 * scale,
        sh = 180 * scale;
      const x = w / 2 - (lon + 180) * scale,
        y = h / 2 - (90 - lat) * scale;
      c.clearRect(0, 0, w, h);
      for (const d of [-sw, 0, sw]) c.drawImage(atlasData.canvas, x + d, y, sw, sh);
      for (const p of places) {
        const px = w / 2 + (((p.lon - lon + 540) % 360) - 180) * scale,
          py = h / 2 - (p.lat - lat) * scale;
        c.fillStyle = selected.some((s) => s.id === p.id) ? '#f07241' : '#480048';
        c.beginPath();
        c.arc(px, py, 4.5, 0, 7);
        c.fill();
      }
      return;
    }
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.copy(vector(lat, lon)).multiplyScalar((w / h < 1.05 ? 3.6 : 3.22) / zoom);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function vector(la, lo) {
    return new T.Vector3(
      Math.cos(la * rad) * Math.cos(lo * rad),
      Math.sin(la * rad),
      -Math.cos(la * rad) * Math.sin(lo * rad),
    );
  }
  function setFocus(p) {
    if (!p) return;
    target = { lat: Math.max(-82, Math.min(82, p.lat)), lon: p.lon };
    if (p.type === 'country') zoom = 1.12;
    paint(p.code);
    schedule();
  }
  function paint(code) {
    if (!shapes) return;
    atlasData = atlas(shapes, code);
    if (texture) {
      texture.image = atlasData.canvas;
      texture.needsUpdate = true;
    }
  }
  function click(e) {
    const box = host.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top;
    let la, lo;
    if (flat) {
      const sc = Math.min(box.width / 360, box.height / 180) * zoom;
      lo = ((lon + (x - box.width / 2) / sc + 540) % 360) - 180;
      la = lat - (y - box.height / 2) / sc;
      const near = places.find(
        (p) => Math.hypot((((p.lon - lo + 540) % 360) - 180) * sc, (p.lat - la) * sc) < 12,
      );
      if (near) {
        onCity(near);
        return;
      }
    } else {
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2((x / box.width) * 2 - 1, 1 - (y / box.height) * 2), camera);
      const hit = ray.intersectObjects([earth, ...pins], false)[0];
      if (!hit) return;
      if (hit.object.userData.place) {
        onCity(hit.object.userData.place);
        return;
      }
      const n = hit.point.normalize();
      la = Math.asin(n.y) / rad;
      lo = Math.atan2(-n.z, n.x) / rad;
    }
    if (la >= -90 && la <= 90) {
      const code = atlasData.code(lo, la);
      if (code && code !== '-99') {
        paint(code);
        onCountry(code);
      }
    }
  }
  function attach(c) {
    c.onpointerdown = (e) => {
      if (e.button !== 0) return;
      drag = [e.clientX, e.clientY, lon, lat];
      touched = false;
      target = null;
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag[0],
        dy = e.clientY - drag[1];
      if (Math.hypot(dx, dy) > 4) touched = true;
      lon = drag[2] - (dx * 0.38) / zoom;
      lat = Math.max(-82, Math.min(82, drag[3] + (dy * 0.36) / zoom));
      schedule();
    };
    c.onpointerup = (e) => {
      if (drag && !touched) click(e);
      drag = null;
    };
    c.onpointercancel = () => (drag = null);
    c.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-'].includes(e.key)) return;
      e.preventDefault();
      target = null;
      lon += e.key === 'ArrowRight' ? 12 : e.key === 'ArrowLeft' ? -12 : 0;
      lat = Math.max(
        -82,
        Math.min(82, lat + (e.key === 'ArrowUp' ? 10 : e.key === 'ArrowDown' ? -10 : 0)),
      );
      if (e.key === '+') controls[0].click();
      if (e.key === '-') controls[1].click();
      schedule();
    };
  }
  function markers() {
    if (!T || !world) return;
    for (const m of pins) {
      world.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    pins = [];
    for (const p of places.slice(0, 45)) {
      const s = selected.some((x) => x.id === p.id),
        m = new T.Mesh(
          new T.SphereGeometry(s ? 0.033 : 0.022, 10, 8),
          new T.MeshStandardMaterial({ color: s ? 0xf07241 : 0x621c4c, roughness: 0.55 }),
        );
      m.position.copy(vector(p.lat, p.lon)).multiplyScalar(1.02);
      m.userData.place = p;
      world.add(m);
      pins.push(m);
    }
  }
  controls[0].onclick = () => {
    zoom = Math.min(1.5, zoom + 0.12);
    schedule();
  };
  controls[1].onclick = () => {
    zoom = Math.max(0.78, zoom - 0.12);
    schedule();
  };
  controls[2].onclick = () => setFlat(!flat);
  shapes = await geometry();
  if (!host.isConnected) {
    destroy();
    return { destroy, focus: () => {}, update: () => {} };
  }
  paint(focus?.code);
  try {
    T = await import('./three.module.js');
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
    glcanvas = renderer.domElement;
    glcanvas.setAttribute('aria-label', 'Globo tridimensional interativo');
    glcanvas.setAttribute('role', 'img');
    artHost.append(glcanvas);
    scene = new T.Scene();
    world = new T.Group();
    scene.add(world);
    camera = new T.PerspectiveCamera(44, 1, 0.1, 12);
    texture = new T.CanvasTexture(atlasData.canvas);
    texture.colorSpace = T.SRGBColorSpace;
    bumpTexture = new T.CanvasTexture(atlasData.bump);
    earth = new T.Mesh(
      new T.SphereGeometry(1, 72, 48),
      new T.MeshStandardMaterial({
        map: texture,
        bumpMap: bumpTexture,
        bumpScale: 0.022,
        roughness: 0.8,
      }),
    );
    world.add(earth);
    scene.add(new T.HemisphereLight(0xfff5ec, 0x79537b, 2.35));
    const light = new T.DirectionalLight(0xfff1db, 2.4);
    light.position.set(2, 4, 3);
    scene.add(light);
    const mat = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.78 }),
      ball = (r) => new T.SphereGeometry(r, 12, 8),
      box = (x, y, z) => new T.BoxGeometry(x, y, z),
      cone = (a, b, h, n = 6) => new T.CylinderGeometry(a, b, h, n),
      part = (g, geo, c, x, y, z) => {
        const m = new T.Mesh(geo, mat(c));
        m.position.set(x, y, z);
        g.add(m);
        return m;
      };
    function base(la, lo) {
      const g = new T.Group();
      const normal = vector(la, lo);
      g.position.copy(normal).multiplyScalar(1.002);
      g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), normal);
      world.add(g);
      return g;
    }
    for (const [la, lo] of [
      [46, 9],
      [31, 81],
      [-32, -70],
      [35, -5],
      [63, 8],
      [37, -118],
      [8, 38],
    ]) {
      const g = base(la, lo);
      for (let i = 0; i < 3; i++) {
        let h = 0.11 + i * 0.024;
        part(g, cone(0, 0.067, h), i % 2 ? 0xba7991 : 0xb88694, (i - 1) * 0.063, h / 2, 0);
        part(g, cone(0, 0.026, h * 0.38), 0xffe7d8, (i - 1) * 0.063, h * 0.82, 0);
      }
    }
    for (const [la, lo] of [
      [1, 22],
      [-8, -55],
      [54, 25],
      [46, -88],
      [61, 85],
      [-2, 115],
      [-20, 45],
      [39, -7],
    ]) {
      const g = base(la, lo);
      for (let i = 0; i < 3; i++) {
        let x = (i - 1) * 0.044;
        part(g, cone(0.008, 0.009, 0.06), 0x975f59, x, 0.03, 0);
        let m = part(g, ball(0.035), i % 2 ? 0xaf8c97 : 0xd5a194, x, 0.075, (i % 2) * 0.022);
        m.scale.y = 1.45;
      }
    }
    for (const [la, lo, kind] of [
      [48.86, 2.29, 'tower'],
      [41.89, 12.49, 'arena'],
      [-34.6, -58.38, 'obelisk'],
      [30.0, 31.2, 'pyramid'],
      [51.5, -0.12, 'city'],
      [40.7, -74, 'city'],
      [19, 73, 'dome'],
      [-22.95, -43.2, 'statue'],
      [35.7, 139.7, 'city'],
    ]) {
      const g = base(la, lo);
      if (kind === 'tower') {
        for (const x of [-1, 1])
          for (const z of [-1, 1]) {
            const m = part(g, cone(0.008, 0.017, 0.13, 6), 0x8d5169, x * 0.033, 0.064, z * 0.033);
            m.rotation.z = x * 0.26;
            m.rotation.x = -z * 0.26;
          }
        part(g, box(0.085, 0.012, 0.085), 0xc78685, 0, 0.105, 0);
        part(g, cone(0.002, 0.025, 0.12), 0x8d5169, 0, 0.165, 0);
      }
      if (kind === 'pyramid') {
        for (let i = 0; i < 2; i++)
          part(
            g,
            cone(0, 0.095 - i * 0.025, 0.15 - i * 0.035, 4),
            0xe09665,
            i * 0.1,
            0.071 - i * 0.018,
            0,
          );
      }
      if (kind === 'obelisk') {
        part(g, cone(0.013, 0.033, 0.2, 4), 0xffdfc4, 0, 0.1, 0);
        part(g, cone(0, 0.017, 0.032, 4), 0xdba37d, 0, 0.215, 0);
      }
      if (kind === 'arena') {
        const m = part(g, cone(0.09, 0.095, 0.068, 20), 0xd79079, 0, 0.034, 0);
        m.scale.z = 0.72;
        for (let i = 0; i < 12; i++) {
          let a = (i * Math.PI) / 6;
          part(
            g,
            box(0.015, 0.042, 0.015),
            0x90606a,
            Math.cos(a) * 0.091,
            0.03,
            Math.sin(a) * 0.067,
          );
        }
      }
      if (kind === 'city' || kind === 'dome') {
        for (let i = 0; i < 3; i++) {
          let h = 0.06 + i * 0.024;
          part(g, box(0.052, h, 0.055), i % 2 ? 0xe19d8b : 0xf1c2a0, (i - 1) * 0.052, h / 2, 0);
          part(g, cone(0, 0.044, 0.045, 4), 0x985373, (i - 1) * 0.052, h + 0.02, 0);
        }
        if (kind === 'dome') part(g, ball(0.046), 0xdfa894, 0, 0.12, 0);
      }
      if (kind === 'statue') {
        part(g, cone(0.017, 0.038, 0.13), 0xc9a2b4, 0, 0.065, 0);
        part(g, box(0.13, 0.022, 0.022), 0xc9a2b4, 0, 0.124, 0);
        part(g, ball(0.018), 0xc9a2b4, 0, 0.15, 0);
      }
    }
    for (const [la, lo] of [
      [10, -35],
      [-12, 13],
      [55, -27],
      [-20, 83],
    ]) {
      const g = base(la, lo);
      for (let i = 0; i < 3; i++) {
        const m = part(
          g,
          ball(0.035 + (i % 2) * 0.012),
          0xffeee8,
          (i - 1) * 0.041,
          0.105 + (i % 2) * 0.013,
          0,
        );
        m.scale.z = 0.75;
      }
    }
    markers();
    attach(glcanvas);
    glcanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      setFlat(true);
    });
    setFlat(false);
  } catch {
    setFlat(true);
  }
  attach(canvas);
  idle = false;
  schedule();
  return {
    destroy,
    focus: setFocus,
    update(ps, ss) {
      places = ps;
      selected = ss;
      markers();
      schedule();
    },
  };
}
