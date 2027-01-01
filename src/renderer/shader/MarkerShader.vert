#version 300 es
in vec3 position;
in vec3 color;
in vec2 badge;
uniform vec2 viewport;
out lowp vec3 tint;
out mediump vec2 delta;
flat out mediump vec3 shape;
void main() {
    // Explicit quads avoid device-dependent point-size limits at high DPI.
    delta = vec2(gl_VertexID & 1, gl_VertexID >> 1) - .5;
    vec2 size = vec2(position.z, badge.x == 0. ? position.z : badge.x);
    gl_Position = vec4(position.xy + delta * size * vec2(2.,-2.) / viewport, 0., 1.);
    tint = color;
    shape = vec3(position.z,badge);
}
