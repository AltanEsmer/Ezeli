// A point cloud and a ray-cast sphere share one perspective camera and a transparent canvas.
const vertex = `
precision mediump float;
attribute vec3 aVertex;
uniform vec3 uCamera;
uniform vec2 uView;
uniform float uPoints;
varying vec2 vPlane;
varying float vGlow;
void main() {
  vPlane = aVertex.xy * vec2(uView.x, 1.);
  vec3 point = aVertex - uCamera;
  float z = max(.25, point.z);
  vec2 projected = 1.5 * point.xy / (z * vec2(uView.x, 1.));
  vGlow = smoothstep(.5, 6., point.z) * (.44 + .55 * fract(aVertex.z * 7.1));
  gl_PointSize = uView.y * clamp(18. / z, 1.6, 3.6);
  gl_Position = vec4(uPoints > .5 ? projected : aVertex.xy, 0., 1.);
}
`

const fragment = `
precision mediump float;
uniform vec3 uCamera;
uniform vec3 uTarget;
uniform vec2 uView;
uniform float uPoints;
varying vec2 vPlane;
varying float vGlow;
void main() {
  if (uPoints > .5) {
    float glow = vGlow * (1. - smoothstep(.05, .5, length(gl_PointCoord - .5)));
    gl_FragColor = vec4(.66, .78, 1., glow);
    return;
  }
  vec3 ray = normalize(vec3(vPlane, 1.5));
  vec3 planet = vec3(-2.5 * min(uView.x, 1.), -.46, 14.) - uCamera;
  float forward = dot(planet, ray);
  float radius = 2.45;
  float miss = length(planet - forward * ray);
  vec3 sun = normalize(vec3(.52, .68, -.61));
  if (forward > 0. && miss < radius) {
    vec3 surface = ray * (forward - sqrt(radius * radius - miss * miss)) - planet;
    vec3 n = surface / radius;
    float latitude = n.y + .14 * n.x;
    float wave = sin(latitude * 29. + sin(n.x * 8. + n.z * 4.) * 1.1);
    float bands = .5 + .32 * wave + .12 * sin(latitude * 15. + n.x * 4.);
    float light = max(0., dot(n, sun));
    float rim = pow(1. - max(0., dot(n, -ray)), 3.) * light;
    vec3 color = mix(vec3(.045, .077, .16), vec3(.24, .38, .64), bands);
    gl_FragColor = vec4(color * (.25 + .92 * light) + rim * vec3(.23, .42, .78), 1.);
    return;
  }
  float halo = forward > 0. ? .55 * exp(-12. * max(0., miss - radius)) : 0.;
  vec3 star = uTarget - uCamera;
  vec2 offset = abs(vPlane - 1.5 * star.xy / star.z);
  float size = .29 / star.z;
  vec2 starRay = offset / size;
  float core = exp(-1.6 * dot(starRay, starRay));
  float bloom = exp(-.72 * length(starRay)) * .39;
  float flare = exp(-min(starRay.x, starRay.y) * 17. - max(starRay.x, starRay.y)) * .46;
  gl_FragColor = vec4(mix(vec3(.34, .58, 1.), vec3(.88, .94, 1.), core), clamp(core + bloom + flare + halo, 0., 1.));
}
`

export function createFlight(canvas: HTMLCanvasElement, destination: number) {
  const gl = canvas.getContext('webgl', { antialias: false, depth: false })
  if (!gl) return
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const dispose = () => {
    gl.useProgram(null)
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  if (!program || !buffer) return dispose()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return dispose()
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return dispose()
  gl.useProgram(program)
  const view = gl.getUniformLocation(program, 'uView')
  const camera = gl.getUniformLocation(program, 'uCamera')
  const target = gl.getUniformLocation(program, 'uTarget')
  const pass = gl.getUniformLocation(program, 'uPoints')
  const position = gl.getAttribLocation(program, 'aVertex')
  const count = 620
  const points = [-1, -1, 0, 3, -1, 0, -1, 3, 0]
  let seed = 41
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < count; i++) {
    const depth = 4 + 66 * random() ** 1.5
    points.push((random() - .5) * depth * 2.8, (random() - .5) * depth * 1.5, depth)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0)
  gl.enable(gl.BLEND)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const draw = (progress: number) => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const ratio = Math.min(devicePixelRatio, 1.35, Math.sqrt(900_000 / (width * height)))
    const pixelWidth = Math.max(1, Math.round(width * ratio))
    const pixelHeight = Math.max(1, Math.round(height * ratio))
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    const aspect = width / height
    const side = Math.min(aspect, 1)
    const x = (destination % 2 ? -2.8 : 2.8) * side
    const y = destination < 2 ? .72 : -.62
    const t = Math.min(1, progress / .79)
    const travel = t * t * (3 - 2 * t)
    gl.uniform3f(target, x, y, 34)
    gl.uniform3f(camera, x * travel + Math.sin(t * Math.PI) * 2.1 * side, y * travel, 28 * travel)
    gl.uniform2f(view, aspect, ratio)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform1f(pass, 1)
    gl.drawArrays(gl.POINTS, 3, count)
    gl.uniform1f(pass, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return { draw, dispose }
}
