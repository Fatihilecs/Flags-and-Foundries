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
precision highp int;
uniform highp sampler2D terrain;
uniform highp sampler2D territory;
uniform highp sampler2D noiseMap;
uniform vec4 camera;
uniform vec2 span;
uniform int mode;
uniform int borderStyle;
uniform float seconds;
uniform vec2 oceanStyle;
in vec2 uv;
in vec3 sphere;
in vec3 smoothNormal;
in vec3 position;
in vec2 altitude;
out vec4 outColor;

void main() {
    // The selection pass uses exactly the same displaced triangles and depth.
    vec3 face = normalize(cross(dFdy(position), dFdx(position)));
    if (sphere.z < 0.) discard;
    if (mode == 2) {
        ivec2 tile = ivec2(uv * vec2(textureSize(territory,0)));
        outColor = vec4(tile.x & 255, tile.x >> 8, tile.y & 255, tile.y >> 8) / 255.;
        return;
    }
    vec4 owner = texture(territory, uv);
    if (mode == 1) {
        outColor = owner;
        return;
    }
    vec2 dims = vec2(textureSize(terrain,0));
    vec2 angle = (uv - .5) * span;
    vec2 st = uv * dims / 256.;
    vec2 detail = texture(noiseMap, st).rg;
    vec2 fine = texture(noiseMap, st * 3.7).rg;
    vec3 tile = textureLod(terrain, uv, 0.).rgb;
    float sea = smoothstep(.08, .23, tile.b - tile.r);
    float mountains = smoothstep(.22,.8,altitude.y);
    float height = altitude.x + mountains * (.24 * (detail.g - .5) + .14 * (fine.g - .5));
    vec3 grass = mix(vec3(.26,.36,.23), vec3(.68,.65,.42), clamp(.18 + detail.r * .65 + fine.r*.28,0.,1.));
    float snowLine = .42;
    if (span.x > 6.) {
        // Stylized climate bands: dry subtropics and cooler high latitudes.
        float latitude = abs(angle.y);
        float dry = (1. - smoothstep(.045,.25,abs(latitude-.40 + .09*(detail.r-.5)))) * smoothstep(.1,.38,abs(angle.x+1.5));
        grass = mix(grass, vec3(.79,.64,.43) + (detail.g-.5)*.16, dry*.84);
        grass = mix(grass, vec3(.17,.34,.22), .62*(1.-smoothstep(.02,.29,latitude)));
        snowLine = mix(1.02,.36,smoothstep(.24,1.04,latitude));
    }
    vec3 stone = mix(vec3(.32,.31,.28),vec3(.65,.58,.47),detail.g);
    vec3 land = mix(grass, stone, smoothstep(.16,.53,altitude.y));
    land = mix(land, vec3(.93,.94,.91),smoothstep(snowLine,snowLine+.29,height));
    land *= .84 + .23 * fine.g + .10 * detail.g;
    vec3 sun = normalize(vec3(-.57,-.74,.82));
    vec3 n = normalize(sphere);
    float day = max(0.,dot(n,sun));
    vec3 slope = normalize(mix(smoothNormal, face.z < 0. ? -face : face, .10 + .12 * mountains));
    float shade = clamp(dot(slope,sun) - dot(n,sun),-.78,.66);
    float rock = (detail.g - .5) * .36 + (fine.g - .5) * .24;
    float grain = texture(noiseMap, st*13.).g - .5;
    float hillshade = 1. + shade * .79 + rock * (.14 + mountains) + grain*(.08 + .14*mountains);

    // Bathymetric bands, shallow turquoise shelves and moving sun glitter.
    vec2 grid = abs(fract(angle * 1.9098593 + .5) - .5);
    float lines = 1. - smoothstep(0., 1.3, min(grid.x * cos(angle.y), grid.y) * camera.x * .5236);
    float wave = texture(noiseMap, st * vec2(2.,6.) + vec2(.009,-.012)*seconds).g;
    vec3 waveNormal = normalize(n+oceanStyle.x*vec3(.16*(wave-.5),.18*(fine.g-.5),0.));
    float alignment = max(0.,dot(waveNormal,normalize(sun+vec3(0.,0.,1.))));
    float gleam = oceanStyle.y*pow(alignment,37.);

    vec3 low = textureLod(terrain, uv, 3.7).rgb;
    float shelf = smoothstep(.20,.43,low.g);
    vec3 water = mix(vec3(.038,.15,.246),vec3(.075,.35,.47),shelf);
    water += vec3(.04,.16,.14)*smoothstep(.40,.66,low.g);
    water += (detail.r - .5) * vec3(.03,.046,.044);
    water += vec3(.08,.16,.18) * (.30 * lines + gleam * (.32 + mix(.5,wave,oceanStyle.x) * .85));
    water += vec3(.76,.66,.48)*oceanStyle.y*pow(alignment,480.);
    water += oceanStyle.x*(wave - .5) * vec3(.04,.07,.09);
    vec2 margin = min(uv, 1.-uv);
    if (span.x < 6.) water = mix(vec3(.065,.192,.29),water,smoothstep(0.,.06,min(margin.x,margin.y)));
    vec3 base = mix(land,water,sea);

    vec2 pixel = min(fwidth(uv), 5. / dims);
    if (borderStyle == 0) {
        owner = texelFetch(territory,clamp(ivec2(uv*dims),ivec2(0),ivec2(dims)-1),0);
    } else if (borderStyle == 2 || camera.x * span.x < dims.x * 1.3) {
        vec2 d = pixel * (borderStyle == 2 ? .44 : .31);
        vec4 sum = texture(territory, uv+d) + texture(territory, uv-d)
                 + texture(territory, uv+vec2(d.x,-d.y)) + texture(territory, uv-vec2(d.x,-d.y));
        owner = mix(owner, sum*.25, .64);
    }
    // Preserve border contrast, even across the snow line.
    float ink = smoothstep(.92, .99, owner.a);
    vec3 surface = mix(base,owner.rgb,owner.a * mix(.88,1.,ink));
    surface *= mix(hillshade, 1., max(sea,ink));
    surface *= .76 + .33 * day;
    float rim = pow(1. - clamp(n.z,0.,1.), 3.);
    surface = mix(surface, vec3(.38,.74,.96), rim * .55);
    outColor = vec4(surface,1.);
}
