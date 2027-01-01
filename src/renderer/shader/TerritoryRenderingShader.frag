#version 300 es

precision highp int;
flat in highp uint texture_pos;
uniform lowp sampler2D palette_data;
layout(location=0) out lowp vec4 outColor;
layout(location=1) out highp uint outOwner;

void main() {
    outColor = texelFetch(palette_data, ivec2(texture_pos & 255u, texture_pos >> 8u), 0);
    outOwner = texture_pos & 65535u;
}
