#version 300 es
precision highp float;
uniform vec2 viewport;
uniform float radius;
uniform vec4 oceanBase;
out vec4 outColor;

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

vec3 sky(vec2 pixel, float edge) {
    vec2 cell = floor(pixel / 28.);
    vec2 star = (fract(pixel / 28.) - .12 - .76 * vec2(hash(cell), hash(cell + 37.))) * 28.;
    float sparkle = max(0., 1. - length(star)) * pow(hash(cell + 73.), 4.);
    return vec3(.016, .034, .068) + vec3(.02, .045, .08) * (pixel.y / viewport.y)
        + vec3(.55, .78, 1.) * sparkle
        + vec3(.06, .38, .65) * (.52 * exp(-edge * .044) + .48 * exp(-edge * .35));
}

void main() {
    vec2 p = (gl_FragCoord.xy - .5 * viewport) / radius;
    float edge = (length(p) - 1.) * radius;
    vec3 ocean = oceanBase.rgb + vec3(.13,.56,.78) * exp(-abs(edge) * .16);
    if (edge <= -1.) { outColor = vec4(ocean,1.); return; }
    outColor = vec4(mix(ocean, sky(gl_FragCoord.xy, max(0.,edge)), smoothstep(-1.,1.,edge)), 1.);
}
