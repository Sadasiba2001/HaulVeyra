export const ACCUMULATION_VERTEX_SHADER = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform vec2 u_viewport;
uniform float u_radius;
uniform float u_progress;
in vec2 a_corner;
in vec4 a_segment;
in vec4 a_start_color;
in vec4 a_end_color;
in vec4 a_previous_start_color;
in vec4 a_previous_end_color;
in float a_priority;
out vec2 v_position;
flat out vec2 v_start;
flat out vec2 v_end;
flat out vec4 v_start_color;
flat out vec4 v_end_color;
flat out float v_priority;

vec2 toPixels(vec2 position) {
  vec4 clip = u_matrix * vec4(position, 0.0, 1.0);
  return (clip.xy / clip.w * 0.5 + 0.5) * u_viewport;
}

void main() {
  v_start = toPixels(a_segment.xy);
  v_end = toPixels(a_segment.zw);
  v_start_color = mix(a_previous_start_color, a_start_color, u_progress);
  v_end_color = mix(a_previous_end_color, a_end_color, u_progress);
  v_priority = a_priority;
  vec2 lowest = min(v_start, v_end) - u_radius;
  vec2 highest = max(v_start, v_end) + u_radius;
  v_position = mix(lowest, highest, a_corner);
  gl_Position = a_priority > 0.0
    ? vec4(v_position / u_viewport * 2.0 - 1.0, 0.0, 1.0)
    : vec4(2.0, 2.0, 2.0, 1.0);
}`

export const ACCUMULATION_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform float u_radius;
in vec2 v_position;
flat in vec2 v_start;
flat in vec2 v_end;
flat in vec4 v_start_color;
flat in vec4 v_end_color;
flat in float v_priority;
layout(location = 0) out vec4 o_color;
layout(location = 1) out vec4 o_weight;

void main() {
  vec2 line = v_end - v_start;
  float along = clamp(dot(v_position - v_start, line) / max(dot(line, line), 0.0001), 0.0, 1.0);
  float distance = length(v_position - v_start - line * along) / u_radius;
  if (distance >= 1.0) discard;
  vec4 color = mix(v_start_color, v_end_color, along);
  float falloff = (1.0 - distance * distance) * (1.0 - distance * distance);
  float coverage = falloff * color.a;
  float weight = coverage * falloff * v_priority;
  o_color = vec4(color.rgb * weight, coverage);
  o_weight = vec4(weight, 0.0, 0.0, 0.0);
}`

export const COMPOSITE_VERTEX_SHADER = `#version 300 es
in vec2 a_corner;
out vec2 v_texture_position;

void main() {
  v_texture_position = a_corner;
  gl_Position = vec4(a_corner * 2.0 - 1.0, 0.0, 1.0);
}`

export const COMPOSITE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_colors;
uniform sampler2D u_weights;
uniform float u_opacity;
in vec2 v_texture_position;
out vec4 o_color;

void main() {
  vec4 sum = texture(u_colors, v_texture_position);
  float weight = texture(u_weights, v_texture_position).r;
  if (weight <= 0.0) discard;
  float opacity = sum.a * u_opacity;
  o_color = vec4(sum.rgb / weight * opacity, opacity);
}`
