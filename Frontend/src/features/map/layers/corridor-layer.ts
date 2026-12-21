import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapInstance } from 'maplibre-gl'
import { COLOR_BYTES_PER_PIECE } from '../utils/corridor-colors'
import type { CorridorMesh } from '../utils/corridor-mesh'
import {
  ACCUMULATION_FRAGMENT_SHADER,
  ACCUMULATION_VERTEX_SHADER,
  COMPOSITE_FRAGMENT_SHADER,
  COMPOSITE_VERTEX_SHADER,
} from './corridor-shaders'
import {
  bindAttribute,
  createProgram,
  createWeightedTarget,
  deleteWeightedTarget,
  type WeightedTarget,
} from './webgl'

const RESOLUTION_SCALE = 0.5
const RADIUS_PX = 34
const OPACITY = 0.62
const TRANSITION_MS = 180
const EARTH_CIRCUMFERENCE_MILES = 24_901
const TILE_SIZE = 512
const LARGEST_COARSE_PIECE_PX = 8

interface CorridorDetail {
  pieceMiles: number
  mesh: CorridorMesh
  colors: Uint8Array
  priorities: Float32Array
}

interface DetailBuffers {
  detail: CorridorDetail
  segments: WebGLBuffer
  colors: WebGLBuffer
  previousColors: WebGLBuffer
  priorities: WebGLBuffer
}

interface GlResources {
  accumulation: WebGLProgram
  composite: WebGLProgram
  corners: WebGLBuffer
  target: WeightedTarget | null
  buffers: DetailBuffers[]
}

function mixColors(from: Uint8Array, to: Uint8Array, progress: number): Uint8Array {
  if (progress >= 1 || from.length !== to.length) return to
  return to.map((value, index) => {
    const previous = from[index] ?? value
    return previous + (value - previous) * progress
  })
}

export class CorridorLayer implements CustomLayerInterface {
  readonly id = 'weather-corridor'
  readonly type = 'custom'
  readonly renderingMode = '2d'

  private map: MapInstance | null = null
  private gl: WebGL2RenderingContext | null = null
  private resources: GlResources | null = null
  private details: CorridorDetail[] = []
  private previousColors: Uint8Array[] = []
  private isVisible = false
  private transitionStart = -Infinity

  setMeshes(meshes: CorridorMesh[], pieceMiles: number[]) {
    this.details = meshes.map((mesh, index) => ({
      mesh,
      pieceMiles: pieceMiles[index] ?? 1,
      colors: new Uint8Array(mesh.pieces.length * COLOR_BYTES_PER_PIECE),
      priorities: new Float32Array(mesh.pieces.length),
    }))
    this.previousColors = this.details.map(({ colors }) => colors)
    this.transitionStart = -Infinity
    this.uploadDetails()
    this.map?.triggerRepaint()
  }

  setColors(colors: Uint8Array[], isAnimated: boolean) {
    const progress = this.getProgress()
    this.previousColors = this.details.map(({ colors: current }, index) =>
      mixColors(this.previousColors[index] ?? current, current, progress),
    )
    this.details = this.details.map((detail, index) => ({
      ...detail,
      colors: colors[index] ?? detail.colors,
    }))
    this.transitionStart = isAnimated ? performance.now() : -Infinity
    this.uploadColors()
    this.map?.triggerRepaint()
  }

  setPriorities(priorities: Float32Array[]) {
    this.details = this.details.map((detail, index) => ({
      ...detail,
      priorities: priorities[index] ?? detail.priorities,
    }))
    const gl = this.gl
    this.resources?.buffers.forEach((buffers, index) => {
      const values = this.details[index]?.priorities
      if (gl && values) this.upload(gl, buffers.priorities, values)
    })
    this.map?.triggerRepaint()
  }

  setVisible(isVisible: boolean) {
    this.isVisible = isVisible
    this.map?.triggerRepaint()
  }

  onAdd(map: MapInstance, gl: WebGL2RenderingContext) {
    this.map = map
    this.gl = gl

    const corners = gl.createBuffer()
    this.upload(gl, corners, Float32Array.of(0, 0, 1, 0, 0, 1, 1, 1))
    this.resources = {
      accumulation: createProgram(gl, ACCUMULATION_VERTEX_SHADER, ACCUMULATION_FRAGMENT_SHADER),
      composite: createProgram(gl, COMPOSITE_VERTEX_SHADER, COMPOSITE_FRAGMENT_SHADER),
      corners,
      target: null,
      buffers: [],
    }
    this.uploadDetails()
  }

  onRemove(_: MapInstance, gl: WebGL2RenderingContext) {
    const { resources } = this
    if (resources) {
      this.deleteBuffers(gl, resources)
      if (resources.target) deleteWeightedTarget(gl, resources.target)
      gl.deleteBuffer(resources.corners)
      gl.deleteProgram(resources.accumulation)
      gl.deleteProgram(resources.composite)
    }
    this.resources = null
    this.gl = null
    this.map = null
  }

  prerender(gl: WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput) {
    const { map, resources } = this
    const buffers = this.getActiveBuffers()
    if (!map || !resources || !buffers) return

    const { accumulation, corners } = resources
    const target = this.prepareTarget(gl, resources)
    const pixelScale = target.width / map.getContainer().clientWidth
    const progress = this.getProgress()

    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.viewport(0, 0, target.width, target.height)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.STENCIL_TEST)
    gl.disable(gl.SCISSOR_TEST)
    gl.disable(gl.CULL_FACE)
    gl.colorMask(true, true, true, true)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX)

    gl.useProgram(accumulation)
    const matrix = this.createOriginMatrix(
      defaultProjectionData.mainMatrix,
      buffers.detail.mesh.origin,
    )
    gl.uniformMatrix4fv(gl.getUniformLocation(accumulation, 'u_matrix'), false, matrix)
    gl.uniform2f(gl.getUniformLocation(accumulation, 'u_viewport'), target.width, target.height)
    gl.uniform1f(gl.getUniformLocation(accumulation, 'u_radius'), RADIUS_PX * pixelScale)
    gl.uniform1f(gl.getUniformLocation(accumulation, 'u_progress'), progress)

    const color = { size: 4, type: 'color', stride: COLOR_BYTES_PER_PIECE } as const
    const attributes = [
      [corners, { name: 'a_corner', size: 2, type: 'float', isInstanced: false }],
      [buffers.segments, { name: 'a_segment', size: 4, type: 'float' }],
      [buffers.priorities, { name: 'a_priority', size: 1, type: 'float' }],
      [buffers.colors, { ...color, name: 'a_start_color' }],
      [buffers.colors, { ...color, name: 'a_end_color', offset: 4 }],
      [buffers.previousColors, { ...color, name: 'a_previous_start_color' }],
      [buffers.previousColors, { ...color, name: 'a_previous_end_color', offset: 4 }],
    ] as const
    attributes.forEach(([buffer, attribute]) => bindAttribute(gl, accumulation, buffer, attribute))
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, buffers.detail.mesh.pieces.length)

    this.releaseAttributes(gl, accumulation, [...new Set(attributes.map(([, { name }]) => name))])
    gl.blendEquation(gl.FUNC_ADD)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    if (progress < 1) map.triggerRepaint()
  }

  render(gl: WebGL2RenderingContext) {
    const { resources } = this
    if (!resources?.target || !this.getActiveBuffers()) return

    const { composite, corners, target } = resources
    gl.useProgram(composite)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.STENCIL_TEST)
    target.textures.forEach((texture, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
    })
    gl.uniform1i(gl.getUniformLocation(composite, 'u_colors'), 0)
    gl.uniform1i(gl.getUniformLocation(composite, 'u_weights'), 1)
    gl.uniform1f(gl.getUniformLocation(composite, 'u_opacity'), OPACITY)
    gl.bindVertexArray(null)
    bindAttribute(gl, composite, corners, {
      name: 'a_corner',
      size: 2,
      type: 'float',
      isInstanced: false,
    })
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    this.releaseAttributes(gl, composite, ['a_corner'])
  }

  private getProgress(): number {
    return Math.min(1, (performance.now() - this.transitionStart) / TRANSITION_MS)
  }

  private getActiveBuffers(): DetailBuffers | undefined {
    if (!this.isVisible || !this.map || !this.resources) return undefined
    const pixelsPerMile = (TILE_SIZE * 2 ** this.map.getZoom()) / EARTH_CIRCUMFERENCE_MILES
    const { buffers } = this.resources
    return (
      buffers.find(({ detail }) => detail.pieceMiles * pixelsPerMile <= LARGEST_COARSE_PIECE_PX) ??
      buffers.at(-1)
    )
  }

  private createOriginMatrix(matrix: ArrayLike<number>, [x, y]: [number, number]): Float32Array {
    const result = Float32Array.from(matrix)
    for (let row = 0; row < 4; row++) {
      result[12 + row] =
        (matrix[row] ?? 0) * x + (matrix[4 + row] ?? 0) * y + (matrix[12 + row] ?? 0)
    }
    return result
  }

  private prepareTarget(gl: WebGL2RenderingContext, resources: GlResources): WeightedTarget {
    const width = Math.max(1, Math.round(gl.drawingBufferWidth * RESOLUTION_SCALE))
    const height = Math.max(1, Math.round(gl.drawingBufferHeight * RESOLUTION_SCALE))
    const { target } = resources
    if (target?.width === width && target.height === height) return target

    if (target) deleteWeightedTarget(gl, target)
    resources.target = createWeightedTarget(gl, width, height)
    return resources.target
  }

  private upload(gl: WebGL2RenderingContext, buffer: WebGLBuffer, data: ArrayBufferView) {
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
  }

  private uploadDetails() {
    const gl = this.gl
    if (!gl || !this.resources) return

    this.deleteBuffers(gl, this.resources)
    this.resources.buffers = this.details.map((detail) => {
      const buffers = {
        detail,
        segments: gl.createBuffer(),
        colors: gl.createBuffer(),
        previousColors: gl.createBuffer(),
        priorities: gl.createBuffer(),
      }
      this.upload(gl, buffers.segments, detail.mesh.coordinates)
      this.upload(gl, buffers.priorities, detail.priorities)
      return buffers
    })
    this.uploadColors()
  }

  private uploadColors() {
    const gl = this.gl
    if (!gl) return
    this.resources?.buffers.forEach((buffers, index) => {
      const colors = this.details[index]?.colors
      if (!colors) return
      this.upload(gl, buffers.colors, colors)
      this.upload(gl, buffers.previousColors, this.previousColors[index] ?? colors)
    })
  }

  private deleteBuffers(gl: WebGL2RenderingContext, resources: GlResources) {
    resources.buffers.forEach(({ segments, colors, previousColors, priorities }) =>
      [segments, colors, previousColors, priorities].forEach((buffer) => gl.deleteBuffer(buffer)),
    )
    resources.buffers = []
  }

  private releaseAttributes(gl: WebGL2RenderingContext, program: WebGLProgram, names: string[]) {
    names.forEach((name) => {
      const location = gl.getAttribLocation(program, name)
      if (location < 0) return
      gl.vertexAttribDivisor(location, 0)
      gl.disableVertexAttribArray(location)
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
  }
}
