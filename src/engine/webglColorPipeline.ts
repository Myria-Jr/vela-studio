import { ColorGradeParams, FxType } from '../types/editor';

export interface ActiveFxState {
  type: FxType;
  intensity: number;
}

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform float u_time;
uniform float u_exposure;
uniform float u_contrast;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_temperature;
uniform float u_tint;
uniform float u_saturation;
uniform float u_vignette;
uniform float u_grain;
uniform int u_lutMode;
uniform float u_lutIntensity;

// FX uniforms
uniform float u_halation;
uniform float u_chromatic;
uniform float u_scanlines;
uniform float u_flare;

in vec2 v_uv;
out vec4 outColor;

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 applyLut(vec3 c, int mode) {
  if (mode == 1) { // apple-noir
    vec3 dark = vec3(dot(c, vec3(0.26, 0.62, 0.12)));
    c = mix(dark, c, 0.68);
    c = pow(max(c, 0.0), vec3(1.12, 1.06, 0.96));
    c.b += 0.035 * (1.0 - c.r);
    return clamp(c, 0.0, 1.0);
  }
  if (mode == 2) { // teal-orange
    float luma = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 shadowsCol = vec3(0.04, 0.24, 0.29);
    vec3 highsCol = vec3(1.0, 0.58, 0.22);
    vec3 graded = mix(c, mix(shadowsCol, highsCol, smoothstep(0.15, 0.85, luma)), 0.38);
    return clamp((graded - 0.5) * 1.14 + 0.5, 0.0, 1.0);
  }
  if (mode == 3) { // kodak-2383
    c.r = pow(c.r, 0.94);
    c.g = pow(c.g, 1.0);
    c.b = pow(c.b, 1.08);
    c += vec3(0.025, 0.015, -0.01) * (1.0 - c);
    return clamp((c - 0.5) * 1.16 + 0.5, 0.0, 1.0);
  }
  if (mode == 4) { // cyberpunk-neon
    c.r = pow(c.r, 0.92) + 0.04 * (1.0 - c.g);
    c.g *= 0.94;
    c.b = pow(c.b, 0.86) + 0.07;
    return clamp((c - 0.5) * 1.2 + 0.5, 0.0, 1.0);
  }
  if (mode == 5) { // fuji-eterna
    c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114))), 0.16);
    c = (c - 0.5) * 0.92 + 0.52;
    c.g += 0.015;
    return clamp(c, 0.0, 1.0);
  }
  if (mode == 6) { // silver-mono
    float g = dot(c, vec3(0.25, 0.62, 0.13));
    g = clamp((g - 0.5) * 1.28 + 0.5, 0.0, 1.0);
    return vec3(g);
  }
  if (mode == 7) { // golden-hour
    c.r = min(1.0, c.r * 1.1 + 0.03);
    c.g = min(1.0, c.g * 1.03);
    c.b = c.b * 0.86;
    return clamp(c, 0.0, 1.0);
  }
  return c;
}

void main() {
  vec2 uv = v_uv;
  vec4 base = texture(u_tex, uv);
  vec3 col = base.rgb;

  // Chromatic aberration
  if (u_chromatic > 0.001) {
    vec2 dir = (uv - 0.5) * u_chromatic * 0.022;
    col.r = texture(u_tex, clamp(uv + dir, 0.001, 0.999)).r;
    col.b = texture(u_tex, clamp(uv - dir, 0.001, 0.999)).b;
  }

  // Halation glow
  if (u_halation > 0.001) {
    vec3 blur = (
      texture(u_tex, clamp(uv + vec2(0.008, 0.0), 0.0, 1.0)).rgb +
      texture(u_tex, clamp(uv - vec2(0.008, 0.0), 0.0, 1.0)).rgb +
      texture(u_tex, clamp(uv + vec2(0.0, 0.008), 0.0, 1.0)).rgb +
      texture(u_tex, clamp(uv - vec2(0.0, 0.008), 0.0, 1.0)).rgb
    ) * 0.25;
    float bright = smoothstep(0.55, 1.0, dot(blur, vec3(0.33)));
    col += blur * bright * u_halation * vec3(1.0, 0.62, 0.42);
  }

  // Exposure
  col *= pow(2.0, u_exposure * 1.4);

  // Temperature & Tint
  col.r += u_temperature * 0.14;
  col.b -= u_temperature * 0.14;
  col.g -= u_tint * 0.10;
  col.r += u_tint * 0.04;
  col.b += u_tint * 0.04;

  // Shadows & Highlights
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float shadowMask = 1.0 - smoothstep(0.0, 0.55, luma);
  float highMask = smoothstep(0.45, 1.0, luma);
  col += shadowMask * u_shadows * 0.25;
  col += highMask * u_highlights * 0.25;

  // Contrast
  float cFactor = 1.0 + u_contrast * 0.85;
  col = (col - 0.5) * cFactor + 0.5;

  // Saturation
  float gray = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(gray), col, max(0.0, 1.0 + u_saturation));
  col = clamp(col, 0.0, 1.0);

  // Analytical LUT
  if (u_lutMode > 0 && u_lutIntensity > 0.001) {
    vec3 lutCol = applyLut(col, u_lutMode);
    col = mix(col, lutCol, u_lutIntensity);
  }

  // Anamorphic Flare
  if (u_flare > 0.001) {
    float band = exp(-abs(uv.y - 0.46) * 28.0);
    float streak = exp(-abs(uv.x - 0.5) * 2.4) * band;
    col += vec3(0.22, 0.72, 1.0) * streak * u_flare * 0.75;
  }

  // CRT Scanlines
  if (u_scanlines > 0.001) {
    float scan = sin(uv.y * 420.0) * 0.5 + 0.5;
    col *= 1.0 - (1.0 - scan) * 0.28 * u_scanlines;
  }

  // Vignette
  if (u_vignette > 0.001) {
    float dist = distance(uv, vec2(0.5));
    float vig = smoothstep(0.32, 0.92, dist);
    col *= 1.0 - vig * u_vignette * 0.78;
  }

  // Film Grain
  if (u_grain > 0.001) {
    float n = (rand(uv * 320.0 + fract(u_time) * 97.0) - 0.5) * u_grain * 0.18;
    col += n;
  }

  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`;

const LUT_MODE_MAP: Record<string, number> = {
  none: 0,
  'apple-noir': 1,
  'teal-orange': 2,
  'kodak-2383': 3,
  'cyberpunk-neon': 4,
  'fuji-eterna': 5,
  'silver-mono': 6,
  'golden-hour': 7,
};

export class WebGLColorPipeline {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private ready = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.init();
  }

  private init() {
    const gl = this.canvas.getContext('webgl2', {
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return;
    this.gl = gl;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('WebGL2 link error:', gl.getProgramInfoLog(prog));
      return;
    }
    this.program = prog;
    gl.useProgram(prog);

    // Fullscreen quad
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.texture = tex;

    const uNames = [
      'u_tex',
      'u_time',
      'u_exposure',
      'u_contrast',
      'u_highlights',
      'u_shadows',
      'u_temperature',
      'u_tint',
      'u_saturation',
      'u_vignette',
      'u_grain',
      'u_lutMode',
      'u_lutIntensity',
      'u_halation',
      'u_chromatic',
      'u_scanlines',
      'u_flare',
    ];
    for (const name of uNames) {
      this.uniforms[name] = gl.getUniformLocation(prog, name);
    }

    this.ready = true;
  }

  private compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  public process(
    sourceCanvas: HTMLCanvasElement,
    grade: ColorGradeParams,
    fxList: ActiveFxState[],
    timeSec: number
  ): HTMLCanvasElement {
    if (!this.ready || !this.gl || !this.program || !this.texture) {
      return sourceCanvas;
    }
    const gl = this.gl;
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

    const fxVal = (t: FxType) => fxList.find((f) => f.type === t)?.intensity ?? 0;

    gl.uniform1i(this.uniforms.u_tex, 0);
    gl.uniform1f(this.uniforms.u_time, timeSec);
    gl.uniform1f(this.uniforms.u_exposure, grade.exposure / 100);
    gl.uniform1f(this.uniforms.u_contrast, grade.contrast / 100);
    gl.uniform1f(this.uniforms.u_highlights, grade.highlights / 100);
    gl.uniform1f(this.uniforms.u_shadows, grade.shadows / 100);
    gl.uniform1f(this.uniforms.u_temperature, grade.temperature / 100);
    gl.uniform1f(this.uniforms.u_tint, grade.tint / 100);
    gl.uniform1f(this.uniforms.u_saturation, grade.saturation / 100);
    gl.uniform1f(this.uniforms.u_vignette, grade.vignette / 100);
    const totalGrain = Math.min(1, grade.grain / 100 + fxVal('film-grain') * 0.7);
    gl.uniform1f(this.uniforms.u_grain, totalGrain);
    gl.uniform1i(this.uniforms.u_lutMode, LUT_MODE_MAP[grade.lutId] ?? 0);
    gl.uniform1f(this.uniforms.u_lutIntensity, grade.lutIntensity);

    gl.uniform1f(this.uniforms.u_halation, fxVal('halation-glow'));
    gl.uniform1f(this.uniforms.u_chromatic, fxVal('chromatic-aberration'));
    gl.uniform1f(this.uniforms.u_scanlines, fxVal('crt-scanlines'));
    gl.uniform1f(this.uniforms.u_flare, fxVal('anamorphic-flare'));

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return this.canvas;
  }
}

let singletonPipeline: WebGLColorPipeline | null = null;
export function getWebGLColorPipeline(): WebGLColorPipeline {
  if (!singletonPipeline) {
    singletonPipeline = new WebGLColorPipeline();
  }
  return singletonPipeline;
}
