#version 300 es
/*
The contents of this file are subject to the Common Public Attribution
License Version 1.0 (the "License"). You may not use this file except in
compliance with the License. You may obtain a copy of the License at
https://opensource.org/license/CPAL-1.0 or in LICENSE.md.
The License is based on the Mozilla Public License Version 1.1 but Sections
14 and 15 have been added to cover use of software over a computer network
and provide for limited attribution for the Original Developer. In addition,
Exhibit A has been modified to be consistent with Exhibit B.
Software distributed under the License is distributed on an "AS IS" basis,
WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License
for the specific language governing rights and limitations under the License.
The Original Code is the original Flags & Foundries community edition
software and additions by Fatihilecs. Pre-existing WarFront.io code and
other third-party portions retain their own licenses.
The Initial Developer and Original Developer is Fatihilecs.
Portions created by Fatihilecs are Copyright (c) 2027 Fatihilecs.
All Rights Reserved.
*/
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
