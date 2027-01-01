#version 300 es
in vec4 vertex;
out mediump vec2 texture_pos;
void main() {
    gl_Position = vec4(vertex.xy,0.,1.);
    texture_pos = vertex.zw;
}
