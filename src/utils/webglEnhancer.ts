import type { EnhanceConfig } from './proEditorEngine';

interface WebGLEnhancerPipeline {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  texture: WebGLTexture;
  positionBuffer: WebGLBuffer;
  uvBuffer: WebGLBuffer;
  uniforms: {
    uImage: WebGLUniformLocation | null;
    uTexelSize: WebGLUniformLocation | null;
    uSharpness: WebGLUniformLocation | null;
    uDenoise: WebGLUniformLocation | null;
    uHdrBoost: WebGLUniformLocation | null;
    uVibrance: WebGLUniformLocation | null;
    uEdgeRestore: WebGLUniformLocation | null;
  };
  maxTextureSize: number;
}

const VERTEX_SHADER_SRC = `
  attribute vec2 aPosition;
  attribute vec2 aTexCoord;
  varying vec2 vTexCoord;
  void main() {
    vTexCoord = aTexCoord;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

// Multi-pass single-draw WebGL shader:
// 1. Bilateral edge-preserving noise & grain reduction
// 2. Dual-radius unsharp-mask & directional edge clarity restoration
// 3. Filmic HDR contrast curve + skin-safe perceptual color vibrance
const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  uniform sampler2D uImage;
  uniform vec2 uTexelSize;
  uniform float uSharpness;
  uniform float uDenoise;
  uniform float uHdrBoost;
  uniform float uVibrance;
  uniform float uEdgeRestore;
  varying vec2 vTexCoord;

  float getLuma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  void main() {
    vec4 centerSample = texture2D(uImage, vTexCoord);
    vec3 center = centerSample.rgb;
    vec2 dx = vec2(uTexelSize.x, 0.0);
    vec2 dy = vec2(0.0, uTexelSize.y);

    // 1. 4-cardinal + 4-diagonal neighborhood samples
    vec3 n  = texture2D(uImage, vTexCoord - dy).rgb;
    vec3 s  = texture2D(uImage, vTexCoord + dy).rgb;
    vec3 w  = texture2D(uImage, vTexCoord - dx).rgb;
    vec3 e  = texture2D(uImage, vTexCoord + dx).rgb;

    vec3 nw = texture2D(uImage, vTexCoord - dx - dy).rgb;
    vec3 ne = texture2D(uImage, vTexCoord + dx - dy).rgb;
    vec3 sw = texture2D(uImage, vTexCoord - dx + dy).rgb;
    vec3 se = texture2D(uImage, vTexCoord + dx + dy).rgb;

    // Wide 2px radius samples for macro edge clarity restoration
    vec3 n2 = texture2D(uImage, vTexCoord - dy * 2.2).rgb;
    vec3 s2 = texture2D(uImage, vTexCoord + dy * 2.2).rgb;
    vec3 w2 = texture2D(uImage, vTexCoord - dx * 2.2).rgb;
    vec3 e2 = texture2D(uImage, vTexCoord + dx * 2.2).rgb;

    // 2. Edge-preserving bilateral denoise (suppresses compression & ISO grain, preserves sharp contours)
    vec3 baseColor = center;
    if (uDenoise > 0.01) {
      float sigma = mix(0.24, 0.055, uDenoise);
      float invSigmaSq = 1.0 / (sigma * sigma + 0.0001);

      vec3 accum = center;
      float wSum = 1.0;

      float wn  = exp(-dot(n  - center, n  - center) * invSigmaSq) * 0.85;
      float ws  = exp(-dot(s  - center, s  - center) * invSigmaSq) * 0.85;
      float ww  = exp(-dot(w  - center, w  - center) * invSigmaSq) * 0.85;
      float we  = exp(-dot(e  - center, e  - center) * invSigmaSq) * 0.85;
      float wnw = exp(-dot(nw - center, nw - center) * invSigmaSq) * 0.55;
      float wne = exp(-dot(ne - center, ne - center) * invSigmaSq) * 0.55;
      float wsw = exp(-dot(sw - center, sw - center) * invSigmaSq) * 0.55;
      float wse = exp(-dot(se - center, se - center) * invSigmaSq) * 0.55;

      accum += n * wn + s * ws + w * ww + e * we + nw * wnw + ne * wne + sw * wsw + se * wse;
      wSum += wn + ws + ww + we + wnw + wne + wsw + wse;
      vec3 denoised = accum / wSum;
      baseColor = mix(center, denoised, clamp(uDenoise * 0.92, 0.0, 0.92));
    }

    // 3. Multi-pass Unsharp Mask + Edge Clarity Restoration
    vec3 fineBlur = (n + s + w + e) * 0.16 + (nw + ne + sw + se) * 0.09;
    vec3 wideBlur = (n2 + s2 + w2 + e2 + fineBlur) * 0.2;

    vec3 fineDetail = baseColor - fineBlur;
    vec3 macroDetail = baseColor - wideBlur;

    // Adaptive halo clamping prevents ringing on high-contrast text/edges
    float edgeMag = length(abs(e - w) + abs(n - s));
    float detailGain = uSharpness * 1.45;
    float clarityGain = uEdgeRestore * 0.78 * (1.0 - smoothstep(0.35, 0.95, edgeMag) * 0.45);

    vec3 detailDelta = clamp(
      fineDetail * detailGain + macroDetail * clarityGain,
      vec3(-0.34),
      vec3(0.34)
    );
    vec3 sharpened = clamp(baseColor + detailDelta, 0.0, 1.0);

    // 4. Dynamic HDR Contrast (shadow recovery + gentle highlight crispness + S-curve)
    if (uHdrBoost > 0.01) {
      float lum = getLuma(sharpened);
      float shadowLift = pow(1.0 - lum, 2.2) * (0.14 * uHdrBoost);
      vec3 lifted = clamp(sharpened + vec3(shadowLift), 0.0, 1.0);
      vec3 sCurve = lifted * lifted * (3.0 - 2.0 * lifted);
      sharpened = mix(lifted, sCurve, clamp(uHdrBoost * 0.42, 0.0, 0.48));
    }

    // 5. Selective Perceptual Color Vibrance (boosts muted colors more than saturated skin tones)
    if (uVibrance > 0.01) {
      float lum = getLuma(sharpened);
      float maxC = max(sharpened.r, max(sharpened.g, sharpened.b));
      float minC = min(sharpened.r, min(sharpened.g, sharpened.b));
      float sat = maxC - minC;
      float vibAmt = uVibrance * 0.65 * (1.0 - clamp(sat * 1.15, 0.0, 0.85));
      sharpened = clamp(mix(vec3(lum), sharpened, 1.0 + vibAmt), 0.0, 1.0);
    }

    gl_FragColor = vec4(sharpened, centerSample.a);
  }
`;

let cachedPipeline: WebGLEnhancerPipeline | null = null;
let webglUnavailable = false;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function getOrCreatePipeline(): WebGLEnhancerPipeline | null {
  if (webglUnavailable) return null;
  if (cachedPipeline && !cachedPipeline.gl.isContextLost()) {
    return cachedPipeline;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
    });
    if (!gl) {
      webglUnavailable = true;
      return null;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      webglUnavailable = true;
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      webglUnavailable = true;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      webglUnavailable = true;
      return null;
    }

    const positionBuffer = gl.createBuffer();
    const uvBuffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!positionBuffer || !uvBuffer || !texture) {
      if (positionBuffer) gl.deleteBuffer(positionBuffer);
      if (uvBuffer) gl.deleteBuffer(uvBuffer);
      if (texture) gl.deleteTexture(texture);
      gl.deleteProgram(program);
      webglUnavailable = true;
      return null;
    }

    gl.useProgram(program);

    const aPosition = gl.getAttribLocation(program, 'aPosition');
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    const aTexCoord = gl.getAttribLocation(program, 'aTexCoord');
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(aTexCoord);
    gl.vertexAttribPointer(aTexCoord, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;

    cachedPipeline = {
      canvas,
      gl,
      program,
      texture,
      positionBuffer,
      uvBuffer,
      uniforms: {
        uImage: gl.getUniformLocation(program, 'uImage'),
        uTexelSize: gl.getUniformLocation(program, 'uTexelSize'),
        uSharpness: gl.getUniformLocation(program, 'uSharpness'),
        uDenoise: gl.getUniformLocation(program, 'uDenoise'),
        uHdrBoost: gl.getUniformLocation(program, 'uHdrBoost'),
        uVibrance: gl.getUniformLocation(program, 'uVibrance'),
        uEdgeRestore: gl.getUniformLocation(program, 'uEdgeRestore'),
      },
      maxTextureSize,
    };

    return cachedPipeline;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

/**
 * Hardware-accelerated WebGL fragment shader pass that enhances the target 2D canvas
 * in-place with bilateral denoise, multi-pass unsharp mask, edge clarity restoration,
 * HDR dynamic contrast, and color vibrance. Returns false if fallback is needed.
 */
export function applyProWebGLEnhancement(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: EnhanceConfig
): boolean {
  if (!config.enabled || width < 4 || height < 4) return true;

  const pipeline = getOrCreatePipeline();
  if (!pipeline) return false;
  if (width > pipeline.maxTextureSize || height > pipeline.maxTextureSize) {
    return false;
  }

  const { gl, canvas, program, texture, uniforms } = pipeline;

  try {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);

    gl.uniform1i(uniforms.uImage, 0);
    gl.uniform2f(uniforms.uTexelSize, 1 / width, 1 / height);
    gl.uniform1f(uniforms.uSharpness, Math.max(0, Math.min(1, config.sharpness / 100)));
    gl.uniform1f(uniforms.uDenoise, Math.max(0, Math.min(1, (config.denoise ?? 35) / 100)));
    gl.uniform1f(
      uniforms.uHdrBoost,
      Math.max(0, Math.min(1, ((config.hdrBoost ?? config.clarity) || 0) / 100))
    );
    gl.uniform1f(uniforms.uVibrance, Math.max(0, Math.min(1, (config.vibrance ?? 38) / 100)));
    gl.uniform1f(
      uniforms.uEdgeRestore,
      Math.max(0, Math.min(1, ((config.edgeRestore ?? config.clarity) || 0) / 100))
    );

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(canvas, 0, 0, width, height);
    ctx.restore();
    return true;
  } catch {
    return false;
  }
}

export function disposeWebGLEnhancer(): void {
  if (!cachedPipeline) return;
  try {
    const { gl, program, texture, positionBuffer, uvBuffer, canvas } = cachedPipeline;
    gl.deleteTexture(texture);
    gl.deleteBuffer(positionBuffer);
    gl.deleteBuffer(uvBuffer);
    gl.deleteProgram(program);
    canvas.width = 1;
    canvas.height = 1;
  } catch {
    // ignore cleanup errors
  } finally {
    cachedPipeline = null;
  }
}
