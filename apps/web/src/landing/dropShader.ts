import type { DropPose } from "./dropMotion";

/**
 * Draws the drop as a signed distance field, so one surface can be a droplet, stretch away from
 * the pool, and pinch into the logo's three bars without ever switching shapes.
 */
const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uRatio;
uniform vec2 uPos;
uniform float uUnit;
uniform float uRadius;
uniform vec3 uModes;
uniform float uSplit;
uniform float uStick;
uniform float uPool;
uniform float uLight;

float box(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float join(float a, float b, float k) {
  k = max(k, 0.001);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// The three bars of the logo, from its 64 by 64 drawing.
vec3 bars(vec2 p) {
  vec2 q = (p - uPos) / uUnit;
  return vec3(
    box(q - vec2(-11.5, 0.0), vec2(7.5, 19.0), 2.5),
    box(q - vec2(1.5, 0.0), vec2(3.0, 19.0), 1.5),
    box(q - vec2(13.0, 3.0), vec2(6.0, 16.0), 2.5)
  ) * uUnit;
}

float surface(vec2 p) {
  vec2 q = p - uPos;
  float len = length(q);
  float a = atan(q.x, -q.y);
  float bend = uModes.x * cos(2.0 * a) + uModes.y * cos(3.0 * a) + uModes.z * cos(4.0 * a);
  float d = len - uRadius * uUnit * (1.0 + bend * smoothstep(0.0, uRadius * uUnit * 0.8, len));
  vec3 b = bars(p);
  float k = uStick * uUnit;
  d = mix(d, join(join(b.x, b.y, k), b.z, k), uSplit);
  return join(d, uPool - p.y, 74.0 * uUnit * (1.0 - uSplit));
}

// Tall strips of warm light, like the hall behind the page.
float hall(vec2 r) {
  float x = r.x + r.y * 0.42;
  float s = smoothstep(0.11, 0.0, abs(x + 0.62)) * 0.9;
  s += smoothstep(0.05, 0.0, abs(x + 0.36)) * 0.55;
  s += smoothstep(0.16, 0.0, abs(x - 0.7)) * 0.5;
  return s * smoothstep(0.95, 0.1, r.y);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio - uSize * 0.5;
  float d = surface(p);
  vec3 b = bars(p);
  float size = uRadius * uUnit;

  vec3 gold = vec3(0.94, 0.81, 0.63);
  float halo = exp(-max(d, 0.0) / (size * 0.75)) * 0.17 * (1.0 - uSplit * 0.6);
  halo += exp(-max(b.y, 0.0) / (uUnit * 8.0)) * uLight * 0.42;
  vec3 glow = gold * halo * vec3(1.0, 0.86, 0.66);

  float inside = smoothstep(0.6, -0.6, d);
  if (inside <= 0.0) {
    gl_FragColor = vec4(glow, 0.0);
    return;
  }

  vec2 g = vec2(
    surface(p + vec2(1.0, 0.0)) - surface(p - vec2(1.0, 0.0)),
    surface(p + vec2(0.0, 1.0)) - surface(p - vec2(0.0, 1.0))
  ) * 0.5;
  float depth = mix(size * 0.92, uUnit * 5.0, uSplit);
  float edge = clamp(1.0 + d / depth, 0.0, 1.0);
  float z = sqrt(max(1.0 - edge * edge, 0.0));
  vec3 n = normalize(vec3(g * edge, z + 0.02));
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);

  // Amber glass: dark in the middle, lit from the far side at the bottom, bright at the rim.
  float rim = pow(1.0 - z, 2.4);
  float through = pow(clamp(dot(n.xy, normalize(vec2(0.35, 0.9))), 0.0, 1.0), 1.6);
  vec3 glass = mix(vec3(0.13, 0.082, 0.04), vec3(0.46, 0.29, 0.13), edge * 0.75);
  glass += vec3(0.95, 0.62, 0.3) * through * 0.62;
  glass += gold * hall(r.xy) * 0.72;
  glass += gold * rim * 0.75;
  glass += vec3(1.0, 0.96, 0.88) * pow(max(dot(n, normalize(vec3(-0.42, -0.62, 0.66))), 0.0), 90.0);

  vec2 q = (p - uPos) / uUnit;
  float up = clamp((q.y + 19.0) / 38.0, 0.0, 1.0);
  vec3 lit = up < 0.55
    ? mix(vec3(0.98, 0.94, 0.875), vec3(0.94, 0.81, 0.63), up / 0.55)
    : mix(vec3(0.94, 0.81, 0.63), vec3(0.79, 0.59, 0.39), (up - 0.55) / 0.45);
  vec3 left = mix(vec3(0.192, 0.212, 0.227), vec3(0.333, 0.376, 0.4), clamp((q.x + 19.0) / 15.0, 0.0, 1.0));
  vec3 right = mix(vec3(0.93, 0.85, 0.737), vec3(0.65, 0.588, 0.5), clamp((q.x - 7.0) / 12.0, 0.0, 1.0));
  vec3 w = exp(-max(b, 0.0) / (uUnit * 0.9));
  vec3 flat3 = (left * w.x + lit * w.y + right * w.z) / max(w.x + w.y + w.z, 0.001);

  vec3 colour = mix(glass, flat3, smoothstep(0.62, 1.0, uSplit));
  gl_FragColor = vec4(colour * inside + glow * (1.0 - inside), inside);
}`;

const VERTEX = `attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

export interface DropPainter {
  draw: (pose: DropPose, unit: number) => void;
  dispose: () => void;
}

/** Returns null when the browser has no WebGL, and the loader shows the still logo instead. */
export function createDropPainter(canvas: HTMLCanvasElement): DropPainter | null {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const slot = {
    size: u("uSize"), ratio: u("uRatio"), pos: u("uPos"), unit: u("uUnit"), radius: u("uRadius"),
    modes: u("uModes"), split: u("uSplit"), stick: u("uStick"), pool: u("uPool"), light: u("uLight"),
  };

  return {
    draw(pose, unit) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(slot.size, width, height);
      gl.uniform1f(slot.ratio, ratio);
      gl.uniform2f(slot.pos, pose.x, pose.y);
      gl.uniform1f(slot.unit, unit);
      gl.uniform1f(slot.radius, pose.radius);
      gl.uniform3f(slot.modes, ...pose.modes);
      gl.uniform1f(slot.split, pose.split);
      gl.uniform1f(slot.stick, pose.stick);
      gl.uniform1f(slot.pool, pose.pool);
      gl.uniform1f(slot.light, pose.light);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteProgram(program);
    },
  };
}
