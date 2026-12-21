function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('The shader could not be created')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return shader
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram {
  const program = gl.createProgram()
  const shaders = [
    compileShader(gl, gl.VERTEX_SHADER, vertexSource),
    compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource),
  ]
  shaders.forEach((shader) => gl.attachShader(program, shader))
  gl.linkProgram(program)
  shaders.forEach((shader) => gl.deleteShader(shader))

  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'The program could not be linked')
  }
  return program
}

export interface VertexAttribute {
  name: string
  size: number
  type: 'float' | 'color'
  stride?: number
  offset?: number
  isInstanced?: boolean
}

export function bindAttribute(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  buffer: WebGLBuffer | null,
  { name, size, type, stride = 0, offset = 0, isInstanced = true }: VertexAttribute,
) {
  const location = gl.getAttribLocation(program, name)
  if (location < 0) return
  const isColor = type === 'color'
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(location)
  gl.vertexAttribPointer(
    location,
    size,
    isColor ? gl.UNSIGNED_BYTE : gl.FLOAT,
    isColor,
    stride,
    offset,
  )
  gl.vertexAttribDivisor(location, isInstanced ? 1 : 0)
}

export interface WeightedTarget {
  framebuffer: WebGLFramebuffer | null
  textures: WebGLTexture[]
  width: number
  height: number
}

export function canRenderToHalfFloat(gl: WebGL2RenderingContext): boolean {
  return Boolean(
    gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'),
  )
}

export function createWeightedTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
): WeightedTarget {
  const framebuffer = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  const attachments = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]

  const textures = attachments.map((attachment) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, texture, 0)
    return texture
  })

  gl.drawBuffers(attachments)
  return { framebuffer, textures, width, height }
}

export function deleteWeightedTarget(gl: WebGL2RenderingContext, target: WeightedTarget) {
  gl.deleteFramebuffer(target.framebuffer)
  target.textures.forEach((texture) => gl.deleteTexture(texture))
}
