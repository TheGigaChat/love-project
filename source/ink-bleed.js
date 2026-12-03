/*! Adapted from Codrops Seam Transitions, demo 01 (ink.js, glsl.js, Strip.js).
 * Copyright (c) 2009 - 2026 Codrops. MIT, see /licenses/codrops-seam-transitions.txt.
 */
import { gsap } from 'gsap';

const inkPixelsPerSecond = 220;

const vertexSource = `#version 300 es
uniform vec2 uSize;
out vec2 vPx;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vPx = vec2(p.x, 1.0 - p.y) * uSize;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragmentSource = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uEdge;
uniform float uTravel;
uniform vec3 uIntro;
uniform vec3 uChapter;
in vec2 vPx;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v / 0.97;
}

// Premultiplied alpha. Paint the difference from the CSS backgrounds, with
// an opaque overlap at the original edge to cover subpixel rounding.
vec4 paint(float d, float ink) {
  float page = step(d, 0.0);
  float alpha = abs(ink - page);
  if (abs(d) < 1.5) return vec4(mix(uChapter, uIntro, ink), 1.0);
  return vec4(mix(uIntro, uChapter, page) * alpha, alpha);
}

void main() {
  float d = vPx.y - uEdge;
  vec2 p = vec2(vPx.x, d);
  float scale = clamp(uSize.x * 0.46, 155.0, 300.0);
  vec2 q = (p + uTravel * vec2(0.08, 0.47)) / scale + vec2(1.9, 0.65);
  vec2 warp = vec2(fbm(q), fbm(q + vec2(5.2, 1.3)));
  float lobes = fbm(q * 1.2 + 2.2 * warp);
  float fray = fbm((p + uTravel * vec2(0.03, 0.12)) / 24.0 + 3.0 * warp);
  float runs = pow(fbm(vec2(p.x / 20.0, (p.y - uTravel * 0.16) / 120.0)), 3.0);
  float shape = (lobes - 0.49) * 4.2 + (fray - 0.5) * 0.48 + runs * 0.95;

  float below = uSize.y - uEdge;
  float reach = shape > 0.0 ? below * tanh(shape * 0.98)
                           : uEdge * tanh(shape * 0.76);

  // Local breaks in the same field leave isolated drops and holes on both sides.
  float grain = noise((p + uTravel * vec2(-0.06, 0.18)) / 7.0 + 4.0 * warp);
  float flecks = smoothstep(0.66, 0.9, grain) - smoothstep(0.66, 0.9, 1.0 - grain);
  float s = d - reach + flecks * 12.0;
  float feather = mix(0.65, 1.85, fray) + 2.5;
  float ink = 1.0 - smoothstep(-feather, feather, s);
  vec4 base = paint(d, ink);

  vec3 wine = vec3(0.42, 0.14, 0.24);
  float rim = (1.0 - smoothstep(0.3, 4.5, abs(s + 1.3))) * (0.32 + 0.68 * fray);
  float room = smoothstep(0.0, 8.0, vPx.y) * smoothstep(0.0, 8.0, uSize.y - vPx.y);
  outColor = (vec4(wine * rim, rim) + base * (1.0 - rim)) * room;
}`;

function createProgram(gl) {
  const program = gl.createProgram();
  if (!program) return null;

  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }

  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

export function setUpInkBleed(previousScreen, chapter, foreground, opening) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl) return;

  let program = createProgram(gl);
  if (!program) return;

  let above = 0;
  let below = 0;
  let width = 0;
  let uniforms;
  const startedAt = performance.now();
  let visible = false;
  let frame = 0;
  let lastDraw = -Infinity;

  canvas.className = 'ink-bleed';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  chapter.prepend(canvas);

  function bindProgram() {
    const names = ['uSize', 'uEdge', 'uTravel', 'uIntro', 'uChapter'];
    uniforms = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));
    gl.useProgram(program);
    gl.uniform3fv(uniforms.uIntro, gsap.utils.splitColor(getComputedStyle(previousScreen).backgroundColor).slice(0, 3).map((channel) => channel / 255));
    gl.uniform3fv(uniforms.uChapter, gsap.utils.splitColor(getComputedStyle(chapter).backgroundColor).slice(0, 3).map((channel) => channel / 255));
  }

  function measure() {
    // Keep the strip in the space between the outgoing text and the next screen's content.
    const box = chapter.getBoundingClientRect();
    const padding = parseFloat(getComputedStyle(opening).paddingTop);
    above = Math.max(0, Math.min(172, Math.floor(box.top - foreground.getBoundingClientRect().bottom - 12)));
    const contentTop = opening.getBoundingClientRect().top + padding;
    below = Math.max(0, Math.floor(contentTop - box.top - 12));
    width = box.width;
  }

  function resize() {
    if (!program) return;
    const height = above + below;
    const ratio = Math.min(window.devicePixelRatio, 1.25);
    canvas.style.top = `${-above}px`;
    canvas.style.height = `${height}px`;
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uniforms.uSize, width, height);
    gl.uniform1f(uniforms.uEdge, above);
  }

  function draw(time) {
    frame = requestAnimationFrame(draw);
    if (time - lastDraw < 15) return;
    lastDraw = time;
    // Keep advancing through the noise field so the shape never jumps back to a start frame.
    gl.uniform1f(uniforms.uTravel, (time - startedAt) * inkPixelsPerSecond / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function syncDrawing() {
    canvas.hidden = !program || !width || above < 8 || below < 8;
    if (canvas.hidden || !visible || document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      frame = requestAnimationFrame(draw);
    }
  }

  function updateGeometry() {
    measure();
    resize();
    syncDrawing();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncDrawing();
  });
  const geometry = new ResizeObserver(updateGeometry);

  const onContextLost = (event) => {
    event.preventDefault();
    program = null;
    syncDrawing();
  };
  const onContextRestored = () => {
    program = createProgram(gl);
    if (!program) return;
    bindProgram();
    updateGeometry();
  };

  bindProgram();
  updateGeometry();
  intersection.observe(canvas);
  for (const element of new Set([previousScreen, foreground, chapter, opening])) geometry.observe(element);
  window.addEventListener('resize', updateGeometry);
  document.addEventListener('visibilitychange', syncDrawing);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  return () => {
    cancelAnimationFrame(frame);
    intersection.disconnect();
    geometry.disconnect();
    window.removeEventListener('resize', updateGeometry);
    document.removeEventListener('visibilitychange', syncDrawing);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    if (program) gl.deleteProgram(program);
    canvas.remove();
  };
}
